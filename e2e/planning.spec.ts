import { expect, test, type Page } from "@playwright/test";

const FIXED_NOW = new Date("2026-12-06T07:00:00+07:00");

const COLD_START_TIMEOUT = 20_000;

export async function clearLocalAlur(page: Page) {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("button", { name: "Buat alur" }).first(),
  ).toBeVisible({ timeout: COLD_START_TIMEOUT });
  await page.evaluate(() => {
    window.localStorage.clear();
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("button", { name: "Buat alur" }).first(),
  ).toBeVisible({ timeout: COLD_START_TIMEOUT });
}

test.describe("Planning localStorage harness", () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(FIXED_NOW);
  });

  test("runs in localStorage-only mode without Convex or console errors", async ({
    page,
  }) => {
    const errors: string[] = [];
    const convexRequests: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    page.on("request", (req) => {
      if (req.url().includes("convex.cloud")) convexRequests.push(req.url());
    });

    await clearLocalAlur(page);
    await page.getByRole("button", { name: "Buat alur" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.locator("select").nth(0).selectOption("planning");
    await dialog.getByLabel("Nama alur").fill("Uji Lokal");
    await dialog
      .getByLabel("Tanggal target (wajib)", { exact: true })
      .fill("2027-06-15");
    await dialog.getByRole("button", { name: "Buat alur" }).click();

    await expect(page.getByRole("heading", { name: "Uji Lokal" })).toBeVisible();
    await expect(page.getByText("Disimpan di perangkat ini")).toBeVisible();

    const stored = await page.evaluate(() =>
      window.localStorage.getItem("alurflow:data"),
    );
    expect(stored).toContain("Uji Lokal");
    expect(convexRequests).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("wedding template picks relative date with quick chips, warning, and <2w refusal", async ({
    page,
  }) => {
    await clearLocalAlur(page);
    await page.getByRole("button", { name: "Buat alur" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.locator("select").nth(0).selectOption("planning");
    await dialog.locator("select").nth(1).selectOption("wedding");

    // Quick-pick chips for 27 Mar 2027 and 22 Mei 2027 exist
    const chipMar = dialog.getByRole("button", { name: "27 Mar 2027" });
    const chipMay = dialog.getByRole("button", { name: "22 Mei 2027" });
    await expect(chipMar).toBeVisible();
    await expect(chipMay).toBeVisible();

    // Date < 2 weeks away is refused
    const dateInput = dialog.getByLabel("Tanggal pernikahan", { exact: true });
    await dateInput.fill("2026-12-10");
    await expect(dialog.getByText(/minimal 2 minggu/i)).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: /Buat/ }),
    ).toBeDisabled();

    // Quick-pick 27 Mar 2027 shows too-few-weeks warning (< 20 weeks from 2026-12-06)
    await chipMar.click();
    await expect(dateInput).toHaveValue("2027-03-27");
    await expect(dialog.getByText(/Terlalu sedikit minggu/i)).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: /Buat/ }),
    ).toBeEnabled();

    // Custom date > 28 weeks away shows full schedule OK and creates plan with 0 overdue tasks
    await dateInput.fill("2027-10-16");
    await expect(dialog.getByText(/Cukup untuk jadwal template penuh/i)).toBeVisible();
    await dialog.getByRole("button", { name: /Buat/ }).click();

    await expect(
      page.getByRole("heading", { name: "Menuju Pernikahan" }),
    ).toBeVisible();
    await expect(page.locator(".planning-target-btn")).toContainText(
      "16 Okt 2027",
    );
    // Must not start with overdue tasks
    await expect(page.getByText(/Terlambat/)).toHaveCount(0);
  });

  test("scenario preview lists every changed milestone & task with deltas and warns about hand-edited milestone dates", async ({
    page,
  }) => {
    await clearLocalAlur(page);
    await page.getByRole("button", { name: "Buat alur" }).first().click();
    const createDialog = page.getByRole("dialog");
    await createDialog.locator("select").nth(0).selectOption("planning");
    await createDialog.locator("select").nth(1).selectOption("wedding");
    await createDialog.getByRole("button", { name: "22 Mei 2027" }).click();
    await createDialog.getByRole("button", { name: /Buat/ }).click();
    await expect(
      page.getByRole("heading", { name: "Menuju Pernikahan" }),
    ).toBeVisible();

    // Wedding plan opens on Ringkasan; switch to Susun to hand-edit Milestone 1 end date
    await page.getByRole("tab", { name: "Susun" }).click();
    await page.getByRole("button", { name: "Ubah milestone" }).first().click();
    const msDialog = page.getByRole("dialog");
    await msDialog.getByLabel("Selesai", { exact: true }).fill("2027-01-25");
    await msDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(msDialog).toBeHidden();

    // Open scenario preview for Maret from header scenario control
    await page
      .getByRole("group", { name: "Skenario" })
      .getByRole("button", { name: "Maret" })
      .click();
    const previewDialog = page.getByRole("dialog");
    await expect(
      previewDialog.getByRole("heading", { name: "Tinjau perubahan jadwal" }),
    ).toBeVisible();

    // Warns explicitly about hand-edited milestone
    await expect(
      previewDialog.getByText(/Tanggal milestone yang kamu ubah manual akan diganti/i),
    ).toBeVisible();
    await expect(previewDialog.getByText(/Persiapan awal/).first()).toBeVisible();

    // Lists changed milestones and tasks directly (not hidden or flex-collapsed) with deltas
    const milestoneTableBox = await previewDialog
      .locator(".planning-diff-wrap")
      .first()
      .boundingBox();
    expect(milestoneTableBox).not.toBeNull();
    expect(milestoneTableBox!.height).toBeGreaterThan(100);
    await expect(previewDialog.getByText(/−56 hari/).first()).toBeVisible();
    await expect(
      previewDialog.getByText("Pelaksanaan akad dan walimah"),
    ).toBeVisible();

    // Applying replaces dates and closes preview
    await previewDialog.getByRole("button", { name: /Terapkan/ }).click();
    await expect(previewDialog).toBeHidden();
    await expect(page.locator(".planning-target-btn")).toContainText(
      "27 Mar 2027",
    );
  });

  test("legacy scenarioDates plan preview does not promise compression", async ({
    page,
  }) => {
    await clearLocalAlur(page);
    await page.evaluate(() => {
      const legacy = {
        schemaVersion: 1,
        flows: [
          {
            id: "legacy-wed",
            name: "Pernikahan Lama",
            tujuan: "Data schemaVersion 1 lama",
            createdAt: 1700000000000,
            type: "planning",
            stages: [],
            planning: {
              schemaVersion: 1,
              templateId: "wedding",
              scenarioId: "may",
              targetDate: "2027-05-22",
              milestones: [
                {
                  id: "M1",
                  templateKey: "M1",
                  name: "Persiapan awal",
                  startDate: "2026-11-09",
                  endDate: "2026-12-27",
                  definitionOfDone: ["Kriteria 1"],
                },
                {
                  id: "M2",
                  templateKey: "M2",
                  name: "Persiapan acara pernikahan",
                  startDate: "2026-11-09",
                  endDate: "2027-02-28",
                  definitionOfDone: ["Kriteria 2"],
                },
                {
                  id: "M3",
                  templateKey: "M3",
                  name: "Kesiapan & keselarasan",
                  startDate: "2027-01-04",
                  endDate: "2027-03-28",
                  definitionOfDone: ["Kriteria 3"],
                },
                {
                  id: "M4",
                  templateKey: "M4",
                  name: "Finalisasi & pelaksanaan",
                  startDate: "2027-03-01",
                  endDate: "2027-05-22",
                  definitionOfDone: ["Kriteria 4"],
                },
              ],
              tasks: [
                {
                  id: "followup-15",
                  title: "Pelaksanaan akad dan walimah",
                  milestoneIds: ["M4"],
                  priority: "P0",
                  status: "todo",
                  startDate: "2027-05-16",
                  dueDate: "2027-05-22",
                  dependencies: [],
                  scenarioDates: {
                    march: { startDate: "2027-03-21", dueDate: "2027-03-27" },
                    may: { startDate: "2027-05-16", dueDate: "2027-05-22" },
                  },
                },
              ],
            },
          },
        ],
      };
      window.localStorage.setItem("alurflow:data", JSON.stringify(legacy));
    });
    await page.goto("/f/legacy-wed", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { name: "Pernikahan Lama" }),
    ).toBeVisible();

    await page
      .getByRole("group", { name: "Skenario" })
      .getByRole("button", { name: "Maret" })
      .click();
    const previewDialog = page.getByRole("dialog");
    await expect(
      previewDialog.getByText(/Jadwal skenario tetap tersimpan/i),
    ).toBeVisible();
    await expect(
      previewDialog.getByText(/semua rentang dipadatkan/i),
    ).toHaveCount(0);
    await expect(
      previewDialog.getByText(/Tanggal milestone yang kamu ubah manual/i),
    ).toHaveCount(0);
    await previewDialog.getByRole("button", { name: /Terapkan/ }).click();
    await expect(previewDialog).toBeHidden();
    await expect(page.locator(".planning-target-btn")).toContainText(
      "27 Mar 2027",
    );
  });

  test("Kriteria selesai panel is always visible, gated, and auto-resets with inline explanation", async ({
    page,
  }) => {
    await clearLocalAlur(page);
    await page.getByRole("button", { name: "Buat alur" }).first().click();
    const createDialog = page.getByRole("dialog");
    await createDialog.locator("select").nth(0).selectOption("planning");
    await createDialog.getByLabel("Nama alur").fill("Uji Kriteria");
    await createDialog
      .getByLabel("Tanggal target (wajib)", { exact: true })
      .fill("2027-06-15");
    await createDialog.getByRole("button", { name: "Buat alur" }).click();

    // Add a milestone with 1 criterion (directly visible, no disclosure)
    await page.getByRole("button", { name: "Tambah milestone" }).click();
    const msDialog = page.getByRole("dialog");
    await msDialog.getByLabel("Nama milestone").fill("Tahap Pertama");
    await msDialog
      .getByLabel("Kriteria 1", { exact: true })
      .fill("Semua dokumen diverifikasi");
    await msDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(msDialog).toBeHidden();

    // Kriteria selesai panel is immediately visible without opening any "Detail milestone" disclosure
    await expect(page.getByText("Kriteria selesai", { exact: true })).toBeVisible();
    await expect(page.getByText("Semua dokumen diverifikasi")).toBeVisible();
    const approveBtn = page.getByRole("button", {
      name: "Tandai kriteria terpenuhi",
    });
    await expect(approveBtn).toBeDisabled();

    // Add 1 task -> still disabled with helper text saying 1 task left
    await page
      .getByRole("button", { name: "Tambah tugas: Tahap Pertama" })
      .click();
    const taskDialog = page.getByRole("dialog");
    await taskDialog.getByLabel("Judul tugas").fill("Verifikasi berkas");
    await taskDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(taskDialog).toBeHidden();

    await expect(approveBtn).toBeDisabled();
    await expect(page.getByText(/Selesaikan 1 tugas lagi/i)).toBeVisible();

    // Complete task -> button becomes enabled
    await page.getByLabel("Selesaikan Verifikasi berkas").check();
    await expect(approveBtn).toBeEnabled();

    // Approve criteria
    await approveBtn.click();
    await expect(page.getByText("Kriteria terpenuhi")).toBeVisible();

    // Reopen task -> auto-resets approval with inline explanation
    await page.getByLabel("Selesaikan Verifikasi berkas").uncheck();
    await expect(page.getByText(/Tanda kriteria dibuka lagi/i)).toBeVisible();
    await expect(page.getByText(/Verifikasi berkas.*dibuka ulang/i)).toBeVisible();
    await expect(approveBtn).toBeDisabled();

    // Re-complete and approve, then add an unfinished task -> auto-resets with inline explanation
    await page.getByLabel("Selesaikan Verifikasi berkas").check();
    await approveBtn.click();
    await expect(page.getByText("Kriteria terpenuhi")).toBeVisible();

    await page
      .getByRole("button", { name: "Tambah tugas: Tahap Pertama" })
      .click();
    const taskDialog2 = page.getByRole("dialog");
    await taskDialog2.getByLabel("Judul tugas").fill("Cek ulang stempel");
    await taskDialog2.getByRole("button", { name: "Simpan" }).click();
    await expect(taskDialog2).toBeHidden();

    await expect(page.getByText(/Tanda kriteria dibuka lagi/i)).toBeVisible();
    await expect(page.getByText(/Cek ulang stempel.*ditambahkan/i)).toBeVisible();
    await expect(approveBtn).toBeDisabled();
  });

  test("Peta in Planning decouples tap/collapse, prevents Lipat semua overlap, aligns trunks, and removes Standard copy", async ({
    page,
  }) => {
    for (const vp of [
      { width: 390, height: 844 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize(vp);
      await clearLocalAlur(page);

      // Empty plan Peta must not show Standard copy ("tahap", "isi", "Susun")
      await page.getByRole("button", { name: "Buat alur" }).first().click();
      const blankDialog = page.getByRole("dialog");
      await blankDialog.locator("select").nth(0).selectOption("planning");
      await blankDialog.getByLabel("Nama alur").fill("Kosong Peta");
      await blankDialog
        .getByLabel("Tanggal target (wajib)", { exact: true })
        .fill("2027-06-15");
      await blankDialog.getByRole("button", { name: "Buat alur" }).click();
      await page.getByRole("tab", { name: "Peta", exact: true }).click();
      await expect(page.getByText("Belum ada milestone")).toBeVisible();
      await expect(page.getByText(/\btahap\b/i)).toHaveCount(0);

      // Create wedding plan and inspect Peta
      await page.getByRole("button", { name: "Kembali ke semua alur" }).click();
      await page.getByRole("button", { name: "Buat alur" }).first().click();
      const wedDialog = page.getByRole("dialog");
      await wedDialog.locator("select").nth(0).selectOption("planning");
      await wedDialog.locator("select").nth(1).selectOption("wedding");
      await wedDialog.getByRole("button", { name: "22 Mei 2027" }).click();
      await wedDialog.getByRole("button", { name: /Buat/ }).click();
      await expect(
        page.getByRole("heading", { name: "Menuju Pernikahan" }),
      ).toBeVisible();

      await page.getByRole("tab", { name: "Peta", exact: true }).click();
      const lipatBtn = page.getByRole("button", { name: "Lipat semua" });
      await expect(lipatBtn).toBeVisible();
      const m1Node = page.locator('[data-measure-key="s:M1"]');
      await expect(m1Node).toBeVisible();
      // Deterministically wait for Peta initial camera framing & DOM measurement to settle
      await expect
        .poll(async () => {
          const lb = await lipatBtn.boundingBox();
          const mb = await m1Node.boundingBox();
          if (!lb || !mb) return false;
          return mb.y >= lb.y + lb.height;
        })
        .toBe(true);

      // No Standard-flow copy ("tahap", "isi") in Planning Peta
      const petaText = await page.locator("#planning-main").innerText();
      expect(petaText).not.toMatch(/\b\d+\s+isi\b/i);
      expect(petaText).not.toMatch(/\btahap\b/i);

      // Progress shown as node sub-line ("0/10 tugas · 0%")
      await expect(page.getByText(/0\/10 tugas · 0%/)).toBeVisible();

      // Lipat semua must NOT overlap Milestone 1
      const lipatBox = await lipatBtn.boundingBox();
      const m1Box = await m1Node.boundingBox();
      expect(lipatBox).not.toBeNull();
      expect(m1Box).not.toBeNull();
      const overlaps =
        lipatBox!.x < m1Box!.x + m1Box!.width &&
        lipatBox!.x + lipatBox!.width > m1Box!.x &&
        lipatBox!.y < m1Box!.y + m1Box!.height &&
        lipatBox!.y + lipatBox!.height > m1Box!.y;
      expect(overlaps).toBe(false);

      // Trunk line y1 matches measured stage offsetHeight (no detachment)
      const alignment = await page.evaluate(() => {
        const node = document.querySelector<HTMLElement>(
          '[data-measure-key="s:M1"]',
        );
        const lines = Array.from(
          document.querySelectorAll<SVGLineElement>(".map-viewport svg line"),
        );
        const trunk = lines.find(
          (l) => l.getAttribute("x1") === l.getAttribute("x2"),
        );
        return {
          offsetHeight: node?.offsetHeight ?? 0,
          trunkY1: Number(trunk?.getAttribute("y1") ?? -1),
        };
      });
      expect(alignment.offsetHeight).toBeGreaterThanOrEqual(58);
      expect(alignment.trunkY1).toBe(alignment.offsetHeight);

      // Tapping milestone opens detail ONLY without collapsing node
      const collapseBtn = page.getByRole("button", {
        name: "Lipat tugas: Persiapan awal",
      });
      await expect(collapseBtn).toHaveAttribute("aria-expanded", "true");
      await page
        .getByRole("button", { name: /Persiapan awal/ })
        .first()
        .click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.getByRole("button", { name: "Tutup dialog" }).click();
      await expect(page.getByRole("dialog")).toBeHidden();
      await expect(collapseBtn).toHaveAttribute("aria-expanded", "true");

      // Tapping small collapse icon collapses WITHOUT opening detail
      await collapseBtn.click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "Buka tugas: Persiapan awal" }),
      ).toHaveAttribute("aria-expanded", "false");
    }
  });

  test("small bugs: Hapus danger color, Lainnya outside click, Timeline tick, empty plan weeks, calendar year typing, untick restore, date ranges, deep link, async URL revoke", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await clearLocalAlur(page);

    // 1. Empty plan: 0 weeks in Mingguan (no "Minggu 1")
    await page.getByRole("button", { name: "Buat alur" }).first().click();
    const blankDialog = page.getByRole("dialog");
    await blankDialog.locator("select").nth(0).selectOption("planning");
    await blankDialog.getByLabel("Nama alur").fill("Kosong Minggu");
    await blankDialog
      .getByLabel("Tanggal target (wajib)", { exact: true })
      .fill("2027-06-15");
    await blankDialog.getByRole("button", { name: "Buat alur" }).click();
    await page.getByRole("tab", { name: "Mingguan" }).click();
    await expect(page.getByText(/Minggu 1/)).toHaveCount(0);
    await expect(page.getByText(/Belum ada tugas/)).toBeVisible();

    // 2. Lainnya menu closes on outside click
    const lainnyaBtn = page.getByRole("button", { name: "Lainnya" });
    await lainnyaBtn.click();
    const lainnyaMenu = page.getByRole("menu", { name: "Lainnya" });
    await expect(lainnyaMenu).toBeVisible();
    await page.locator("h1").click();
    await expect(lainnyaMenu).toBeHidden();

    // Create wedding plan for remaining checks
    await page.getByRole("button", { name: "Kembali ke semua alur" }).click();
    await page.getByRole("button", { name: "Buat alur" }).first().click();
    const wedDialog = page.getByRole("dialog");
    await wedDialog.locator("select").nth(0).selectOption("planning");
    await wedDialog.locator("select").nth(1).selectOption("wedding");
    await wedDialog.getByRole("button", { name: "22 Mei 2027" }).click();
    await wedDialog.getByRole("button", { name: /Buat/ }).click();
    await expect(
      page.getByRole("heading", { name: "Menuju Pernikahan" }),
    ).toBeVisible();

    // Switch to Susun tab for editor checks (filled plan opens on Ringkasan)
    await page.getByRole("tab", { name: "Susun" }).click();

    // 3. Date-range formatting uses en-dash without "sampai"
    await expect(page.locator(".planning-editor-summary").first()).not.toContainText(
      "sampai",
    );

    // 4. Hapus button renders danger red, NOT green, and calendar year typing doesn't mangle
    await page
      .getByRole("button", { name: /Ubah tugas:/ })
      .first()
      .click();
    const taskDialog = page.getByRole("dialog");
    const hapusBtn = taskDialog.getByRole("button", { name: "Hapus" });
    const hapusColor = await hapusBtn.evaluate(
      (el) => getComputedStyle(el).color,
    );
    // --color-danger: #b4552f -> rgb(180, 85, 47); must NOT be green-deep rgb(31, 83, 64)
    expect(hapusColor).toBe("rgb(180, 85, 47)");

    // Calendar year typing: backspace and type 2028 without mangling to 0202
    await taskDialog.getByRole("button", { name: "Buka kalender: Tenggat" }).click();
    const yearInput = taskDialog.getByLabel("Tahun kalender");
    await yearInput.click();
    for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Backspace");
    await expect(yearInput).toHaveValue("202");
    await page.keyboard.type("8");
    await expect(yearInput).toHaveValue("2028");
    await taskDialog
      .getByRole("button", { name: "Tutup kalender", exact: true })
      .click();

    // 5. Set task status to in_progress (directly visible, no disclosure), save, tick done, untick -> restores Berjalan
    await taskDialog
      .getByRole("group", { name: "Status" })
      .getByRole("button", { name: "Berjalan" })
      .click();
    await taskDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(taskDialog).toBeHidden();

    const firstTaskRow = page.locator("[data-task-row]").first();
    await expect(firstTaskRow).toContainText("Berjalan");
    const firstCheckbox = firstTaskRow.locator('input[type="checkbox"]');
    await firstCheckbox.check();
    await expect(firstCheckbox).toBeChecked();
    await firstCheckbox.uncheck();
    await expect(firstTaskRow).toContainText("Berjalan");

    // 6. Timeline last month label is not clipped past table right edge
    await page.getByRole("tab", { name: "Timeline", exact: true }).click();
    const timelineCheck = await page.evaluate(() => {
      const table = document.querySelector<HTMLElement>(
        ".planning-timeline-table",
      );
      const labels = Array.from(
        document.querySelectorAll<HTMLElement>(".planning-timeline-axis-label"),
      );
      const last = labels.at(-1);
      if (!table || !last) return null;
      const tRect = table.getBoundingClientRect();
      const lRect = last.getBoundingClientRect();
      return {
        labelText: last.textContent,
        labelRight: lRect.right,
        tableRight: tRect.right,
      };
    });
    expect(timelineCheck).not.toBeNull();
    expect(timelineCheck!.labelRight).toBeLessThanOrEqual(
      timelineCheck!.tableRight + 1,
    );

    // 7. Deep link to Milestone 4 from Timeline detail sheet opens and scrolls to it
    await page
      .getByRole("button", { name: /Finalisasi & pelaksanaan/ })
      .first()
      .click();
    const detailDialog = page.getByRole("dialog");
    await detailDialog.getByRole("button", { name: "Lihat di Susun" }).click();
    await expect(detailDialog).toBeHidden();
    const m4Details = page.locator('details[data-milestone-id="M4"]');
    await expect(m4Details).toHaveAttribute("open", "");
    await expect(m4Details).toBeInViewport();

    // 7b. Malformed #milestone= hash does not throw URIError or crash rendering
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    const currentPath = new URL(page.url()).pathname;
    await page.goto(`${currentPath}#milestone=%E0%A4`, {
      waitUntil: "networkidle",
    });
    await expect(
      page.getByRole("heading", { name: "Menuju Pernikahan" }),
    ).toBeVisible();
    expect(pageErrors).toEqual([]);

    // 8. Export JSON revokes object URL asynchronously (not synchronously)
    await page.getByRole("button", { name: "Lainnya" }).click();
    await expect(page.getByRole("menu", { name: "Lainnya" })).toBeVisible();
    const revokeTiming = await page.evaluate(async () => {
      let revokedSync = false;
      let revokedAsync = false;
      let insideClick = false;
      const origCreate = URL.createObjectURL.bind(URL);
      const origRevoke = URL.revokeObjectURL.bind(URL);
      const origClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        insideClick = true;
        // suppress actual file download dialog in test
        setTimeout(() => {
          insideClick = false;
        }, 0);
      };
      URL.createObjectURL = (obj) => origCreate(obj);
      URL.revokeObjectURL = (url) => {
        if (insideClick) revokedSync = true;
        else revokedAsync = true;
        return origRevoke(url);
      };
      const btn = Array.from(
        document.querySelectorAll<HTMLButtonElement>(
          '#planning-flow-menu [role="menuitem"]',
        ),
      ).find((b) => b.textContent?.includes("Ekspor JSON"))!;
      btn.click();
      await new Promise((r) => setTimeout(r, 30));
      HTMLAnchorElement.prototype.click = origClick;
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      return { revokedSync, revokedAsync };
    });
    expect(revokeTiming.revokedSync).toBe(false);
    expect(revokeTiming.revokedAsync).toBe(true);
  });

  test("five permanent tabs with keyboard nav, default tab, compact header, scenario control, and save pill", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await clearLocalAlur(page);

    // Seed a filled May wedding plan (28 weeks, 167 days from 2026-12-06)
    await page.getByRole("button", { name: "Buat alur" }).first().click();
    const wedDialog = page.getByRole("dialog");
    await wedDialog.locator("select").nth(0).selectOption("planning");
    await wedDialog.locator("select").nth(1).selectOption("wedding");
    await wedDialog.getByRole("button", { name: "22 Mei 2027" }).click();
    await wedDialog.getByRole("button", { name: /Buat/ }).click();
    await expect(
      page.getByRole("heading", { name: "Menuju Pernikahan" }),
    ).toBeVisible();

    // 1. Five permanent tabs in exact order; filled plan defaults to Ringkasan
    const tablist = page.getByRole("tablist", { name: "Tampilan rencana" });
    const tabs = tablist.getByRole("tab");
    await expect(tabs).toHaveText([
      "Ringkasan",
      "Susun",
      "Mingguan",
      "Timeline",
      "Peta",
    ]);
    await expect(
      tablist.getByRole("tab", { name: "Ringkasan" }),
    ).toHaveAttribute("aria-selected", "true");
    // Main landmark is preserved alongside role="tabpanel" inside it
    const mainLandmark = page.getByRole("main");
    await expect(mainLandmark).toBeVisible();
    await expect(
      mainLandmark.getByRole("tabpanel", { name: "Ringkasan" }),
    ).toBeVisible();

    // 2. Full keyboard navigation: ArrowRight, ArrowLeft, End, Home + wrap
    const ringkasanTab = tablist.getByRole("tab", { name: "Ringkasan" });
    await ringkasanTab.focus();
    await page.keyboard.press("ArrowRight");
    await expect(tablist.getByRole("tab", { name: "Susun" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(tablist.getByRole("tab", { name: "Susun" })).toBeFocused();

    await page.keyboard.press("End");
    await expect(tablist.getByRole("tab", { name: "Peta" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(tablist.getByRole("tab", { name: "Peta" })).toBeFocused();
    // Save pill and full header stay visible on Peta with a roomy canvas
    await expect(page.locator(".planning-save-pill")).toBeVisible();
    await expect(page.locator(".planning-save-pill")).toContainText(
      "Tersimpan",
    );
    await expect(page.locator(".planning-purpose")).toBeVisible();
    await expect(page.locator(".planning-target-btn")).toBeVisible();
    await expect(page.getByRole("group", { name: "Skenario" })).toBeVisible();
    await expect(page.locator(".planning-counts")).toBeVisible();
    await expect(page.locator(".planning-progress")).toBeVisible();
    const petaBox = await page.locator(".map-viewport").boundingBox();
    expect(petaBox).not.toBeNull();
    expect(petaBox!.height).toBeGreaterThanOrEqual(450);

    // Wrap right from Peta -> Ringkasan
    await page.keyboard.press("ArrowRight");
    await expect(ringkasanTab).toHaveAttribute("aria-selected", "true");
    await expect(ringkasanTab).toBeFocused();

    // Wrap left from Ringkasan -> Peta, then Home -> Ringkasan
    await page.keyboard.press("ArrowLeft");
    await expect(tablist.getByRole("tab", { name: "Peta" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await page.keyboard.press("Home");
    await expect(ringkasanTab).toHaveAttribute("aria-selected", "true");

    // 3. Compact header data: target button + countdown, counts, progress, scenario control
    const targetBtn = page.locator(".planning-target-btn");
    await expect(targetBtn).toContainText("Tanggal pernikahan");
    await expect(targetBtn).toContainText("22 Mei 2027");
    await expect(targetBtn).toContainText("167 hari lagi");
    await expect(targetBtn).toContainText("23 minggu");

    await expect(page.locator(".planning-counts")).toContainText(
      /4 milestone · \d+ minggu · 31 tugas/,
    );
    await expect(page.locator(".planning-progress")).toContainText("0%");
    await expect(page.locator(".planning-progress")).toContainText("0/31 tugas");
    await expect(
      page.getByRole("progressbar", { name: "Progres keseluruhan rencana" }),
    ).toBeVisible();

    const scenarioGroup = page.getByRole("group", { name: "Skenario" });
    await expect(
      scenarioGroup.getByRole("button", { name: "Maret" }),
    ).toHaveAttribute("aria-pressed", "false");
    await expect(
      scenarioGroup.getByRole("button", { name: "Mei" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      scenarioGroup.getByRole("button", { name: "Tanggal lain…" }),
    ).toHaveAttribute("aria-pressed", "false");

    // Clicking the already-active scenario gives feedback instead of silent no-op
    await scenarioGroup.getByRole("button", { name: "Mei" }).click();
    await expect(page.getByText("Skenario ini sudah aktif.")).toBeVisible();

    // Custom date via Tanggal lain… marks custom button active
    await scenarioGroup.getByRole("button", { name: "Tanggal lain…" }).click();
    const targetDialog = page.getByRole("dialog");
    await targetDialog
      .getByLabel("Tanggal target", { exact: true })
      .fill("2027-10-16");
    await targetDialog.getByRole("button", { name: "Simpan target" }).click();
    await expect(targetDialog).toBeHidden();
    await expect(
      scenarioGroup.getByRole("button", { name: "Lain: 16 Okt" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      scenarioGroup.getByRole("button", { name: "Mei" }),
    ).toHaveAttribute("aria-pressed", "false");

    // 4. Desktop topbar shows Ubah alur; Lainnya hides NONE of the five views
    await expect(
      page.locator(".planning-topbar").getByRole("button", { name: "Ubah alur" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Lainnya" }).click();
    const desktopMenu = page.getByRole("menu", { name: "Lainnya" });
    await expect(desktopMenu).toBeVisible();
    for (const viewLabel of [
      "Ringkasan",
      "Susun",
      "Mingguan",
      "Timeline",
      "Peta",
    ]) {
      await expect(
        desktopMenu.getByRole("menuitem", { name: viewLabel }),
      ).toHaveCount(0);
    }
    await expect(
      desktopMenu.getByRole("menuitem", { name: "Ubah alur" }),
    ).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(desktopMenu).toBeHidden();
    await expect(page.getByRole("button", { name: "Lainnya" })).toBeFocused();

    // Moving focus out of Lainnya via Tab closes the menu
    await page.getByRole("button", { name: "Lainnya" }).click();
    await expect(desktopMenu).toBeVisible();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(desktopMenu).toBeHidden();

    // 5. Save pill shows honest memory-only state pointing to Ekspor JSON (no dead-end retry) and matches footer
    await page.evaluate(() => {
      const orig = Storage.prototype.setItem;
      (window as unknown as { __origSetItem?: typeof orig }).__origSetItem =
        orig;
      Storage.prototype.setItem = function () {
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      };
    });
    await page
      .locator(".planning-next-tasks input[type='checkbox']")
      .first()
      .click();
    const savePill = page.locator(".planning-save-pill");
    await expect(savePill).toHaveAttribute("data-state", "memory");
    await expect(savePill).toContainText("Hanya di sesi ini");
    await expect(savePill.getByRole("button", { name: "Coba lagi" })).toHaveCount(
      0,
    );
    const exportPillBtn = savePill.getByRole("button", { name: "Ekspor JSON" });
    await expect(exportPillBtn).toBeVisible();
    const exportBox = await exportPillBtn.boundingBox();
    expect(exportBox).not.toBeNull();
    expect(exportBox!.height).toBeGreaterThanOrEqual(44);
    await expect(page.locator(".planning-save-status")).toContainText(
      "Hanya tersimpan di sesi ini",
    );

    // Restore storage; next edit persists cleanly and pill + footer both return to saved
    await page.evaluate(() => {
      const orig = (
        window as unknown as { __origSetItem?: typeof Storage.prototype.setItem }
      ).__origSetItem;
      if (orig) Storage.prototype.setItem = orig;
    });
    await page
      .locator(".planning-next-tasks input[type='checkbox']")
      .first()
      .click();
    await expect(savePill).toHaveAttribute("data-state", "saved");
    await expect(savePill).toContainText("Tersimpan");
    await expect(page.locator(".planning-save-status")).toContainText(
      "Disimpan di perangkat ini",
    );

    // 6. Empty plan opens on Susun with Target selesai and 0 counts
    await page.getByRole("button", { name: "Kembali ke semua alur" }).click();
    await page.getByRole("button", { name: "Buat alur" }).first().click();
    const blankDialog = page.getByRole("dialog");
    await blankDialog.locator("select").nth(0).selectOption("planning");
    await blankDialog.getByLabel("Nama alur").fill("Rencana Kosong");
    await blankDialog
      .getByLabel("Tanggal target (wajib)", { exact: true })
      .fill("2027-04-30");
    await blankDialog.getByRole("button", { name: "Buat alur" }).click();
    await expect(
      page.getByRole("heading", { name: "Rencana Kosong" }),
    ).toBeVisible();
    await expect(
      page.getByRole("tab", { name: "Susun" }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".planning-target-btn")).toContainText(
      "Target selesai",
    );
    await expect(page.locator(".planning-counts")).toContainText(
      "0 milestone · 0 minggu · 0 tugas",
    );
    await expect(page.getByRole("group", { name: "Skenario" })).toHaveCount(0);
  });

  test("mobile 390px: scrollable tab strip, Ubah alur in Lainnya, 44px targets, and zero horizontal overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await clearLocalAlur(page);

    await page.getByRole("button", { name: "Buat alur" }).first().click();
    const wedDialog = page.getByRole("dialog");
    await wedDialog.locator("select").nth(0).selectOption("planning");
    await wedDialog.locator("select").nth(1).selectOption("wedding");
    await wedDialog.getByRole("button", { name: "22 Mei 2027" }).click();
    await wedDialog.getByRole("button", { name: /Buat/ }).click();
    await expect(
      page.getByRole("heading", { name: "Menuju Pernikahan" }),
    ).toBeVisible();

    // No horizontal page overflow at 390px
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    // Mobile tab strip overflows internally, shows right fade, and scrolls active tab into view
    const scrollInfo = await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>(".planning-tabs-scroll")!;
      return {
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
        fade: el.dataset.fade,
      };
    });
    expect(scrollInfo.scrollWidth).toBeGreaterThan(scrollInfo.clientWidth);
    expect(scrollInfo.fade).toBe("right");

    // Pressing End jumps to Peta, scrolls the tab strip, and keeps the full header visible
    const ringkasanTab = page.getByRole("tab", { name: "Ringkasan" });
    await ringkasanTab.focus();
    await page.keyboard.press("End");
    const petaTab = page.getByRole("tab", { name: "Peta" });
    await expect(petaTab).toHaveAttribute("aria-selected", "true");
    await expect(petaTab).toBeInViewport();
    const afterScroll = await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>(".planning-tabs-scroll")!;
      return { scrollLeft: el.scrollLeft, fade: el.dataset.fade };
    });
    expect(afterScroll.scrollLeft).toBeGreaterThan(0);
    expect(afterScroll.fade).toBe("left");
    await expect(page.locator(".planning-purpose")).toBeVisible();
    await expect(page.locator(".planning-target-btn")).toBeVisible();
    await expect(page.getByRole("group", { name: "Skenario" })).toBeVisible();
    await expect(page.locator(".planning-counts")).toBeVisible();
    await expect(page.locator(".planning-progress")).toBeVisible();
    const mobilePetaBox = await page.locator(".map-viewport").boundingBox();
    expect(mobilePetaBox).not.toBeNull();
    expect(mobilePetaBox!.height).toBeGreaterThanOrEqual(450);

    // Switching tabs after scrolling deep down resets scroll to the top of the tab content
    await page.getByRole("tab", { name: "Mingguan" }).click();
    const tabBarTop = await page.evaluate(() => {
      const header = document.querySelector<HTMLElement>(
        ".planning-page-header",
      )!;
      return Math.round(header.getBoundingClientRect().bottom + window.scrollY);
    });
    await page.evaluate(() => window.scrollTo(0, 1400));
    const scrolledY = await page.evaluate(() => window.scrollY);
    expect(scrolledY).toBeGreaterThan(tabBarTop + 200);
    await page.getByRole("tab", { name: "Susun" }).click();
    const resetY = await page.evaluate(() => window.scrollY);
    expect(resetY).toBeLessThanOrEqual(tabBarTop + 2);

    // Return to Ringkasan and verify tab strip scrolls back to scrollLeft 0 with right-only fade
    await page.getByRole("tab", { name: "Ringkasan" }).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    const resetTabScroll = await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>(".planning-tabs-scroll")!;
      return { scrollLeft: el.scrollLeft, fade: el.dataset.fade };
    });
    expect(resetTabScroll.scrollLeft).toBe(0);
    expect(resetTabScroll.fade).toBe("right");
    await expect(
      page
        .locator(".planning-topbar")
        .getByRole("button", { name: "Ubah alur" }),
    ).toBeHidden();
    await page.getByRole("button", { name: "Lainnya" }).click();
    const mobileMenu = page.getByRole("menu", { name: "Lainnya" });
    await expect(
      mobileMenu.getByRole("menuitem", { name: "Ubah alur" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");

    // Touch targets >= 44px for all header/topbar/tab buttons
    const tooSmall = await page.evaluate(() => {
      const selectors = [
        ".planning-topbar button",
        ".planning-page-header button",
        ".planning-tabs button",
      ];
      const bad: { label: string; height: number }[] = [];
      for (const sel of selectors) {
        for (const el of document.querySelectorAll<HTMLElement>(sel)) {
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 && rect.height === 0) continue;
          if (rect.height < 43.5) {
            bad.push({
              label: el.textContent?.trim() || el.getAttribute("aria-label") || sel,
              height: rect.height,
            });
          }
        }
      }
      return bad;
    });
    expect(tooSmall).toEqual([]);

    // Even in memory-only save pill state, no horizontal page overflow at 390px
    await page.evaluate(() => {
      Storage.prototype.setItem = function () {
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      };
    });
    await page.locator(".planning-next-tasks input[type='checkbox']").first().click();
    await expect(page.locator(".planning-save-pill")).toHaveAttribute(
      "data-state",
      "memory",
    );
    const memoryOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(memoryOverflow).toBeLessThanOrEqual(0);

    // Short viewport (740x360) must not jump vertically on initial mount
    const currentUrl = page.url();
    await page.setViewportSize({ width: 740, height: 360 });
    await page.goto(currentUrl, { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { name: "Menuju Pernikahan" }),
    ).toBeVisible();
    const mountScrollY = await page.evaluate(() => window.scrollY);
    expect(mountScrollY).toBe(0);
  });

  test("Lainnya menu actions (Ekspor JSON, Hapus alur, mobile Ubah alur) work on click and close on Tab out", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await clearLocalAlur(page);

    await page.getByRole("button", { name: "Buat alur" }).first().click();
    const wedDialog = page.getByRole("dialog");
    await wedDialog.locator("select").nth(0).selectOption("planning");
    await wedDialog.locator("select").nth(1).selectOption("wedding");
    await wedDialog.getByRole("button", { name: "22 Mei 2027" }).click();
    await wedDialog.getByRole("button", { name: /Buat/ }).click();
    await expect(
      page.getByRole("heading", { name: "Menuju Pernikahan" }),
    ).toBeVisible();

    // Stub anchor.click so Ekspor JSON downloads are observable without file picker prompts
    await page.evaluate(() => {
      const w = window as unknown as { __exportDownloads?: string[] };
      w.__exportDownloads = [];
      const origClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        if (this.download) {
          w.__exportDownloads!.push(this.download);
          return;
        }
        return origClick.call(this);
      };
    });

    // Desktop 1440px: click Ekspor JSON via real pointer click
    await page.getByRole("button", { name: "Lainnya" }).click();
    const menu = page.getByRole("menu", { name: "Lainnya" });
    await expect(menu).toBeVisible();
    await menu.getByRole("menuitem", { name: "Ekspor JSON" }).click();
    await expect(menu).toBeHidden();
    const desktopExports = await page.evaluate(
      () => (window as unknown as { __exportDownloads?: string[] }).__exportDownloads ?? [],
    );
    expect(desktopExports).toHaveLength(1);

    // Desktop 1440px: click Hapus alur opens confirmation dialog
    await page.getByRole("button", { name: "Lainnya" }).click();
    await expect(menu).toBeVisible();
    await menu.getByRole("menuitem", { name: "Hapus alur" }).click();
    const deleteDialog = page.getByRole("dialog");
    await expect(
      deleteDialog.getByRole("heading", { name: "Hapus alur ini?" }),
    ).toBeVisible();
    await deleteDialog.getByRole("button", { name: "Batal" }).click();
    await expect(deleteDialog).toBeHidden();

    // Tab out closes Lainnya cleanly
    await page.getByRole("button", { name: "Lainnya" }).click();
    await expect(menu).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(menu).toBeHidden();

    // Mobile 390px: Ubah alur, Ekspor JSON, and Hapus alur all act when clicked
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Lainnya" }).click();
    await expect(menu).toBeVisible();
    await menu.getByRole("menuitem", { name: "Ubah alur" }).click();
    const editFlowDialog = page.getByRole("dialog");
    await expect(
      editFlowDialog.getByRole("heading", { name: "Ubah alur" }),
    ).toBeVisible();
    await editFlowDialog.getByRole("button", { name: "Batal" }).click();
    await expect(editFlowDialog).toBeHidden();

    await page.getByRole("button", { name: "Lainnya" }).click();
    await menu.getByRole("menuitem", { name: "Ekspor JSON" }).click();
    const mobileExports = await page.evaluate(
      () => (window as unknown as { __exportDownloads?: string[] }).__exportDownloads ?? [],
    );
    expect(mobileExports).toHaveLength(2);

    await page.getByRole("button", { name: "Lainnya" }).click();
    await menu.getByRole("menuitem", { name: "Hapus alur" }).click();
    await expect(
      page.getByRole("dialog").getByRole("heading", { name: "Hapus alur ini?" }),
    ).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Batal" }).click();
  });

  test("Convex retry wiring: error pill + footer, retry against latest remote plan, cancel clears retry, stale snapshot refused", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dev/planning-harness", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { name: "Menuju Pernikahan" }),
    ).toBeVisible();

    const savePill = page.locator(".planning-save-pill");
    const saveFooter = page.locator(".planning-save-status");
    await expect(savePill).toHaveAttribute("data-state", "saved");
    await expect(saveFooter).toContainText("Disimpan di cloud");

    // 1. Failing task toggle shows Gagal menyimpan · Coba lagi and matching footer (no contradiction)
    await page.evaluate(() => window.__planningHarness!.setShouldFail(true));
    await page
      .locator(".planning-next-tasks input[type='checkbox']")
      .first()
      .click();
    await expect(savePill).toHaveAttribute("data-state", "error");
    await expect(savePill).toContainText("Gagal menyimpan");
    const retryBtn = savePill.getByRole("button", { name: "Coba lagi" });
    await expect(retryBtn).toBeVisible();
    const retryBox = await retryBtn.boundingBox();
    expect(retryBox).not.toBeNull();
    expect(retryBox!.height).toBeGreaterThanOrEqual(44);
    await expect(saveFooter).toContainText("Perubahan belum tersimpan");
    await expect(saveFooter).not.toContainText("Disimpan di cloud");

    // 2. Remote Convex update arrives before retry; Coba lagi replays toggle onto latest plan
    await page.evaluate(() => {
      window.__planningHarness!.applyRemoteTaskDone("shared-2");
      window.__planningHarness!.setShouldFail(false);
    });
    await retryBtn.click();
    await expect(savePill).toHaveAttribute("data-state", "saved");
    await expect(saveFooter).toContainText("Disimpan di cloud");
    const planAfterRetry = await page.evaluate(() =>
      window.__planningHarness!.getPlan(),
    );
    expect(
      planAfterRetry.tasks.find((t) => t.id === "shared-1")?.status,
    ).toBe("done");
    expect(
      planAfterRetry.tasks.find((t) => t.id === "shared-2")?.status,
    ).toBe("done");

    // 3. Failed target edit cancelled via Batal clears pending retry and never re-applies
    await page.evaluate(() => window.__planningHarness!.setShouldFail(true));
    await page.locator(".planning-target-btn").click();
    const targetDialog = page.getByRole("dialog");
    await targetDialog
      .getByLabel("Tanggal target", { exact: true })
      .fill("2027-10-16");
    await targetDialog.getByRole("button", { name: "Simpan target" }).click();
    await expect(
      targetDialog.getByText(/Perubahan belum tersimpan/i),
    ).toBeVisible();
    await expect(savePill).toHaveAttribute("data-state", "error");
    await targetDialog.getByRole("button", { name: "Batal" }).click();
    await expect(targetDialog).toBeHidden();
    await expect(savePill).toHaveAttribute("data-state", "saved");
    await expect(page.locator(".planning-target-btn")).toContainText(
      "22 Mei 2027",
    );

    // 4. Stale snapshot retry from PlanningEditor refuses to overwrite a newer remote update
    await page.getByRole("tab", { name: "Susun" }).click();
    const savesBefore = await page.evaluate(
      () => window.__planningHarness!.getSavedPlans().length,
    );
    await page.getByRole("button", { name: "Ubah milestone" }).first().click();
    const msDialog = page.getByRole("dialog");
    await msDialog.getByLabel("Nama milestone").fill("Persiapan awal revisi");
    await msDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(savePill).toHaveAttribute("data-state", "error");
    await msDialog.getByRole("button", { name: "Batal" }).click();
    await expect(msDialog).toBeHidden();

    await page.evaluate(() => {
      window.__planningHarness!.applyRemoteTaskDone("shared-3");
      window.__planningHarness!.setShouldFail(false);
    });
    await savePill.getByRole("button", { name: "Coba lagi" }).click();
    await expect(
      page.getByText(/Rencana sudah diperbarui di tempat lain/i),
    ).toBeVisible();
    await expect(savePill).toHaveAttribute("data-state", "saved");
    const afterRefusal = await page.evaluate(() => ({
      saveCount: window.__planningHarness!.getSavedPlans().length,
      shared3Status: window.__planningHarness!
        .getPlan()
        .tasks.find((t) => t.id === "shared-3")?.status,
      m1Name: window.__planningHarness!.getPlan().milestones[0]?.name,
    }));
    expect(afterRefusal.saveCount).toBe(savesBefore);
    expect(afterRefusal.shared3Status).toBe("done");
    expect(afterRefusal.m1Name).toBe("Persiapan awal");
  });

  test("shared milestone header, task row chips, ghost Penanggung jawab action, and unified late attention style across all five views", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await clearLocalAlur(page);

    // Seed schemaVersion 1 plan with late, unassigned, waiting, long-Hasil, and all 4 milestone statuses
    await page.evaluate(() => {
      const seeded = {
        schemaVersion: 1,
        flows: [
          {
            id: "shared-visuals-e2e",
            name: "Menuju Pernikahan",
            tujuan: "Uji tampilan bersama",
            createdAt: 1762646400000,
            type: "planning",
            stages: [],
            planning: {
              schemaVersion: 1,
              templateId: "wedding",
              scenarioId: "may",
              targetDate: "2027-05-22",
              milestones: [
                {
                  id: "M1",
                  templateKey: "M1",
                  name: "Persiapan awal",
                  description: "Tahap pembuka",
                  startDate: "2026-11-09",
                  endDate: "2026-12-27",
                  definitionOfDone: ["Pertemuan keluarga terlaksana"],
                  manuallyApproved: false,
                },
                {
                  id: "M2",
                  templateKey: "M2",
                  name: "Persiapan acara",
                  startDate: "2026-11-09",
                  endDate: "2027-02-28",
                  definitionOfDone: ["Tanggal disepakati"],
                  manuallyApproved: true,
                },
                {
                  id: "M3",
                  templateKey: "M3",
                  name: "Kesiapan & keselarasan",
                  startDate: "2027-01-04",
                  endDate: "2027-03-28",
                  definitionOfDone: ["Konseling selesai"],
                  manuallyApproved: false,
                },
                {
                  id: "M4",
                  templateKey: "M4",
                  name: "Finalisasi & pelaksanaan",
                  startDate: "2027-03-01",
                  endDate: "2027-05-22",
                  definitionOfDone: ["Dokumen diverifikasi"],
                  manuallyApproved: false,
                },
              ],
              tasks: [
                {
                  id: "t-done",
                  title: "Koordinasikan pertemuan keluarga",
                  milestoneIds: ["M1"],
                  priority: "P1",
                  status: "done",
                  startDate: "2026-11-09",
                  dueDate: "2026-11-15",
                  dependencies: [],
                  assignee: "Ibu Nadia",
                  expectedOutput: "Jadwal pertemuan keluarga",
                  completedAt: "2026-11-14",
                },
                {
                  id: "t-late-unassigned",
                  title: "Petakan peserta keluarga",
                  milestoneIds: ["M1"],
                  priority: "P1",
                  status: "todo",
                  startDate: "2026-11-16",
                  dueDate: "2026-11-22",
                  dependencies: [],
                  expectedOutput:
                    "Daftar lengkap seluruh peserta pertemuan keluarga inti maupun keluarga besar beserta catatan kebutuhan khususnya",
                  notes:
                    "Catatan penting: konfirmasi kehadiran kedua keluarga inti sebelum rapat",
                },
                {
                  id: "t-late-waiting",
                  title: "Siapkan agenda pertemuan",
                  milestoneIds: ["M1"],
                  priority: "P0",
                  status: "in_progress",
                  startDate: "2026-11-16",
                  dueDate: "2026-11-22",
                  dependencies: ["t-late-unassigned"],
                  assignee: "Nadia",
                  expectedOutput: "Agenda dan daftar pertanyaan keluarga",
                },
                {
                  id: "t-m2-done",
                  title: "Sepakati tanggal",
                  milestoneIds: ["M2"],
                  priority: "P1",
                  status: "done",
                  dueDate: "2026-12-10",
                  dependencies: [],
                  assignee: "Ayah Fikri",
                  completedAt: "2026-12-05",
                },
                {
                  id: "t-m3-done",
                  title: "Ikuti konseling pranikah",
                  milestoneIds: ["M3"],
                  priority: "P0",
                  status: "done",
                  dueDate: "2027-02-10",
                  dependencies: [],
                  assignee: "Berdua",
                  completedAt: "2026-12-06",
                },
                {
                  id: "t-m1-inprog",
                  title: "Atur konsultasi kesehatan",
                  milestoneIds: ["M1"],
                  priority: "P1",
                  status: "in_progress",
                  startDate: "2026-12-10",
                  dueDate: "2026-12-20",
                  dependencies: ["t-done"],
                  assignee: "Ayah Fikri",
                },
                {
                  id: "t-m4-todo",
                  title: "Verifikasi dokumen akad",
                  milestoneIds: ["M4"],
                  priority: "P0",
                  status: "todo",
                  dueDate: "2027-04-20",
                  dependencies: ["t-late-waiting", "t-m3-done"],
                  assignee: "Fikri",
                },
              ],
            },
          },
        ],
      };
      window.localStorage.setItem("alurflow:data", JSON.stringify(seeded));
    });
    await page.goto("/f/shared-visuals-e2e", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { name: "Menuju Pernikahan" }),
    ).toBeVisible();

    const AMBER_SOFT = "rgb(244, 231, 203)";
    const AMBER_INK = "rgb(111, 74, 15)";
    const AMBER_RULE = "rgb(180, 123, 34)";
    const GREEN_SOFT = "rgb(215, 230, 221)";
    const GREEN = "rgb(42, 106, 85)";
    const DANGER = "rgb(180, 85, 47)";

    async function assertSharedMilestoneHeaders(variant: string) {
      const headers = page.locator(`[data-milestone-header="${variant}"]`);
      await expect(headers).toHaveCount(4);
      await expect(headers.nth(0)).toContainText("01");
      await expect(headers.nth(0)).toContainText("Persiapan awal");
      await expect(headers.nth(0)).toContainText("Berjalan");
      await expect(headers.nth(0)).toContainText("1/4 tugas");
      await expect(headers.nth(0).locator("[data-milestone-progress-bar]")).toBeVisible();

      await expect(headers.nth(1)).toContainText("02");
      await expect(headers.nth(1)).toContainText("Selesai");
      await expect(headers.nth(1)).toContainText("1/1 tugas");

      await expect(headers.nth(2)).toContainText("03");
      await expect(headers.nth(2)).toContainText("Menunggu pemeriksaan kriteria");
      await expect(headers.nth(2)).toContainText("1/1 tugas");

      await expect(headers.nth(3)).toContainText("04");
      await expect(headers.nth(3)).toContainText("Belum dimulai");
      await expect(headers.nth(3)).toContainText("0/1 tugas");
    }

    async function assertChipOrder(
      row: ReturnType<Page["locator"]>,
      expectedKinds: string[],
    ) {
      const kinds = await row
        .locator("[data-task-chips] [data-chip]")
        .evaluateAll((els) => els.map((el) => el.getAttribute("data-chip")));
      expect(kinds).toEqual(expectedKinds);
    }

    // 1. RINGKASAN: shared roadmap headers + shared task rows + cross-milestone chips + late attention
    await assertSharedMilestoneHeaders("roadmap");
    const ringkasanWaitingRow = page.locator(
      '[data-task-row][data-task-id="t-late-waiting"]',
    );
    await expect(ringkasanWaitingRow).toHaveAttribute("data-attention", "late");
    await assertChipOrder(ringkasanWaitingRow, [
      "assignee",
      "priority",
      "status",
      "waiting",
      "milestone",
    ]);
    await expect(ringkasanWaitingRow).toContainText("Terlambat 14 hari");
    await expect(ringkasanWaitingRow).toContainText("Nadia");
    await expect(ringkasanWaitingRow).toContainText("Utama");
    await expect(ringkasanWaitingRow).toContainText("Berjalan");
    await expect(ringkasanWaitingRow).toContainText(
      "Menunggu: Petakan peserta keluarga",
    );

    const ringkasanLateStyle = await ringkasanWaitingRow.evaluate((el) => {
      const due = el.querySelector<HTMLElement>("[data-task-due]")!;
      const rowCs = getComputedStyle(el);
      const dueCs = getComputedStyle(due);
      return {
        bg: rowCs.backgroundColor,
        shadow: rowCs.boxShadow,
        dueColor: dueCs.color,
      };
    });
    expect(ringkasanLateStyle.bg).toBe(AMBER_SOFT);
    expect(ringkasanLateStyle.shadow).toContain(AMBER_RULE);
    expect(ringkasanLateStyle.dueColor).toBe(AMBER_INK);

    // Long Hasil and Catatan text keep full content in accessible name (no overriding aria-label),
    // have hover title, and expand inline via keyboard/tap with aria-expanded
    const ringkasanUnassignedRow = page.locator(
      '[data-task-row][data-task-id="t-late-unassigned"]',
    );
    const fullHasil =
      "Daftar lengkap seluruh peserta pertemuan keluarga inti maupun keluarga besar beserta catatan kebutuhan khususnya";
    const fullCatatan =
      "Catatan penting: konfirmasi kehadiran kedua keluarga inti sebelum rapat";
    const outputEl = ringkasanUnassignedRow.getByRole("button", {
      name: `Hasil: ${fullHasil}`,
      exact: true,
    });
    const notesEl = ringkasanUnassignedRow.getByRole("button", {
      name: `Catatan: ${fullCatatan}`,
      exact: true,
    });
    await expect(outputEl).toBeVisible();
    await expect(notesEl).toBeVisible();
    await expect(outputEl).toHaveAttribute("title", fullHasil);
    await expect(notesEl).toHaveAttribute("title", fullCatatan);
    await expect(outputEl).toHaveAttribute("aria-expanded", "false");
    await expect(notesEl).toHaveAttribute("aria-expanded", "false");
    const outputBox = await outputEl.boundingBox();
    expect(outputBox).not.toBeNull();
    expect(outputBox!.height).toBeGreaterThanOrEqual(44);
    const outputStyle = await outputEl.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        overflow: cs.overflow,
        textOverflow: cs.textOverflow,
        whiteSpace: cs.whiteSpace,
      };
    });
    expect(outputStyle).toEqual({
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    });
    // Keyboard Enter expands inline while preserving the accessible name; clicking collapses back
    await outputEl.focus();
    await expect(outputEl).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(outputEl).toHaveAttribute("aria-expanded", "true");
    const expandedWhiteSpace = await outputEl.evaluate(
      (el) => getComputedStyle(el).whiteSpace,
    );
    expect(expandedWhiteSpace).toBe("normal");
    await outputEl.click();
    await expect(outputEl).toHaveAttribute("aria-expanded", "false");
    await notesEl.click();
    await expect(notesEl).toHaveAttribute("aria-expanded", "true");
    await notesEl.click();
    await expect(notesEl).toHaveAttribute("aria-expanded", "false");

    // Ghost "+ Penanggung jawab" chip is keyboard reachable, >=44px tall, and opens & focuses Penanggung jawab
    const ghostBtn = ringkasanUnassignedRow.getByRole("button", {
      name: "Tambah penanggung jawab untuk Petakan peserta keluarga",
    });
    await expect(ghostBtn).toBeVisible();
    const ghostBox = await ghostBtn.boundingBox();
    expect(ghostBox).not.toBeNull();
    expect(ghostBox!.height).toBeGreaterThanOrEqual(44);
    await ghostBtn.focus();
    await expect(ghostBtn).toBeFocused();
    await page.keyboard.press("Enter");

    const taskDialog = page.getByRole("dialog", { name: "Ubah tugas" });
    await expect(taskDialog).toBeVisible();
    const assigneeInput = taskDialog.getByLabel("Penanggung jawab");
    await expect(assigneeInput).toBeVisible();
    await expect(assigneeInput).toBeFocused();
    // Full Hasil text is reachable in the form
    await expect(taskDialog.getByLabel("Hasil yang diharapkan")).toHaveValue(
      "Daftar lengkap seluruh peserta pertemuan keluarga inti maupun keluarga besar beserta catatan kebutuhan khususnya",
    );
    // Cancel without saving so unassigned ghost chip stays testable in other views
    await taskDialog.getByRole("button", { name: "Batal" }).click();
    await expect(taskDialog).toBeHidden();

    // Milestone detail sheet (opened from Ringkasan roadmap) uses shared header & TaskRow without duplicating milestone name
    await page
      .locator('[data-milestone-header="roadmap"][data-milestone-id="M1"]')
      .click();
    const detailDialog = page.getByRole("dialog", { name: "01 Persiapan awal" });
    await expect(detailDialog).toBeVisible();
    await expect(
      detailDialog.locator('[data-milestone-header="detail"]'),
    ).toBeVisible();
    await expect(
      detailDialog.locator('[data-milestone-header="detail"] .planning-ms-name'),
    ).toHaveCount(0);
    const detailTitleOccurrences = await detailDialog.evaluate((el) => {
      const matches = (el.textContent ?? "").match(/Persiapan awal/g);
      return matches ? matches.length : 0;
    });
    expect(detailTitleOccurrences).toBe(1);
    const detailWaitingRow = detailDialog.locator(
      '[data-task-row][data-task-id="t-late-waiting"]',
    );
    await expect(detailWaitingRow).toHaveAttribute("data-attention", "late");
    await assertChipOrder(detailWaitingRow, [
      "assignee",
      "priority",
      "status",
      "waiting",
    ]);
    // Ghost chip inside milestone detail opens Penanggung jawab and returns cleanly on close
    await detailDialog
      .getByRole("button", {
        name: "Tambah penanggung jawab untuk Petakan peserta keluarga",
      })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Ubah tugas" }).getByLabel("Penanggung jawab"),
    ).toBeFocused();
    await page
      .getByRole("dialog", { name: "Ubah tugas" })
      .getByRole("button", { name: "Batal" })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Persiapan awal" }),
    ).toBeVisible();
    await page
      .getByRole("dialog", { name: "Persiapan awal" })
      .getByRole("button", { name: "Tutup dialog" })
      .click();

    // 2. SUSUN: shared milestone card headers always visible (collapsed & open) + shared TaskRow
    await page.getByRole("tab", { name: "Susun" }).click();
    await assertSharedMilestoneHeaders("card");
    const susunWaitingRow = page.locator(
      '[data-task-row][data-task-id="t-late-waiting"]',
    );
    await expect(susunWaitingRow).toHaveAttribute("data-attention", "late");
    await assertChipOrder(susunWaitingRow, [
      "assignee",
      "priority",
      "status",
      "waiting",
    ]);
    const susunLateBg = await susunWaitingRow.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    expect(susunLateBg).toBe(AMBER_SOFT);

    // 3. MINGGUAN: overdue panel uses amber attention style (not danger red) + shared TaskRow
    await page.getByRole("tab", { name: "Mingguan" }).click();
    const overduePanel = page.locator(".planning-overdue");
    await expect(overduePanel).toHaveAttribute("data-attention", "late");
    const overdueStyle = await overduePanel.evaluate((el) => {
      const head = el.querySelector<HTMLElement>(".planning-overdue-head")!;
      const h3 = el.querySelector<HTMLElement>("h3")!;
      return {
        borderColor: getComputedStyle(el).borderTopColor,
        headBg: getComputedStyle(head).backgroundColor,
        headShadow: getComputedStyle(head).boxShadow,
        headingColor: getComputedStyle(h3).color,
      };
    });
    expect(overdueStyle.borderColor).not.toBe(DANGER);
    expect(overdueStyle.headBg).toBe(AMBER_SOFT);
    expect(overdueStyle.headShadow).toContain(AMBER_RULE);
    expect(overdueStyle.headingColor).toBe(AMBER_INK);

    const weeklyWaitingRow = overduePanel.locator(
      '[data-task-row][data-task-id="t-late-waiting"]',
    );
    await assertChipOrder(weeklyWaitingRow, [
      "assignee",
      "priority",
      "status",
      "waiting",
      "milestone",
    ]);

    // Assign a Penanggung jawab via ghost chip from Mingguan and confirm it persists across views
    await overduePanel
      .getByRole("button", {
        name: "Tambah penanggung jawab untuk Petakan peserta keluarga",
      })
      .click();
    const editFromWeekly = page.getByRole("dialog", { name: "Ubah tugas" });
    await expect(editFromWeekly.getByLabel("Penanggung jawab")).toBeFocused();
    await editFromWeekly.getByLabel("Penanggung jawab").fill("Ayah Nadia");
    await editFromWeekly.getByRole("button", { name: "Simpan" }).click();
    await expect(editFromWeekly).toBeHidden();
    await expect(
      overduePanel.locator(
        '[data-task-row][data-task-id="t-late-unassigned"] [data-chip="assignee"]',
      ),
    ).toContainText("Ayah Nadia");

    // 4. TIMELINE: shared milestone headers, late attention style, completed dependencies kept visible, and Berjalan bar distinct from amber
    await page.getByRole("tab", { name: "Timeline" }).click();
    await assertSharedMilestoneHeaders("timeline");
    await page.getByLabel("Tampilkan tugas").check();
    const tlLateRow = page.locator(
      '[data-timeline-task-id="t-late-waiting"]',
    );
    await expect(tlLateRow).toHaveAttribute("data-attention", "late");
    const tlLateStyle = await tlLateRow.evaluate((el) => {
      const label = el.querySelector<HTMLElement>(".planning-timeline-label")!;
      const due = el.querySelector<HTMLElement>(".planning-timeline-meta.is-late")!;
      const bar = el.querySelector<HTMLElement>(".planning-timeline-taskbar")!;
      return {
        bg: getComputedStyle(label).backgroundColor,
        shadow: getComputedStyle(label).boxShadow,
        dueColor: getComputedStyle(due).color,
        barBg: getComputedStyle(bar).backgroundColor,
        barBorder: getComputedStyle(bar).borderTopColor,
      };
    });
    expect(tlLateStyle.bg).toBe(AMBER_SOFT);
    expect(tlLateStyle.shadow).toContain(AMBER_RULE);
    expect(tlLateStyle.dueColor).toBe(AMBER_INK);
    expect(tlLateStyle.barBg).toBe(AMBER_SOFT);
    expect(tlLateStyle.barBorder).toBe(AMBER_RULE);

    // Completed dependencies remain visible (marked done visually) alongside incomplete blockers, and non-late Berjalan bar is green (distinct from amber)
    const tlMixedDepRow = page.locator('[data-timeline-task-id="t-m4-todo"]');
    await expect(
      tlMixedDepRow.locator("[data-timeline-dep-waiting]"),
    ).toContainText("Menunggu: Siapkan agenda pertemuan");
    await expect(
      tlMixedDepRow.locator("[data-timeline-dep-done]"),
    ).toContainText("Prasyarat selesai: Ikuti konseling pranikah");
    await expect(
      tlMixedDepRow.locator("[data-timeline-dep-done] .line-through"),
    ).toHaveText("Ikuti konseling pranikah");
    const tlInProgRow = page.locator('[data-timeline-task-id="t-m1-inprog"]');
    await expect(
      tlInProgRow.locator("[data-timeline-dep-done]"),
    ).toContainText("Prasyarat selesai: Koordinasikan pertemuan keluarga");
    const tlInProgBar = await tlInProgRow
      .locator(".planning-timeline-taskbar")
      .evaluate((el) => {
        const cs = getComputedStyle(el);
        return { bg: cs.backgroundColor, border: cs.borderTopColor };
      });
    expect(tlInProgBar.bg).toBe(GREEN_SOFT);
    expect(tlInProgBar.border).toBe(GREEN);
    expect(tlInProgBar.bg).not.toBe(AMBER_SOFT);
    expect(tlInProgBar.border).not.toBe(AMBER_RULE);

    // 5. PETA: late ItemNode, DescNode, and PNG export subtree all use the exact amber attention style
    await page.getByRole("tab", { name: "Peta" }).click();
    const petaLateNode = page
      .locator('[data-measure-key="i:M1-t-late-waiting"]')
      .first();
    const petaLateDesc = page
      .locator('[data-measure-key="d:M1-t-late-waiting"]')
      .first();
    await expect(petaLateNode).toBeVisible();
    await expect(petaLateDesc).toBeVisible();
    await expect(petaLateNode).toHaveAttribute("data-attention", "late");
    await expect(petaLateDesc).toHaveAttribute("data-attention", "late");
    const petaStyle = await petaLateNode.evaluate((el) => {
      const text = el.querySelector<HTMLElement>("span")!;
      const cs = getComputedStyle(el);
      return {
        bg: cs.backgroundColor,
        shadow: cs.boxShadow,
        color: getComputedStyle(text).color,
      };
    });
    expect(petaStyle.bg).toBe(AMBER_SOFT);
    expect(petaStyle.shadow).toContain(AMBER_RULE);
    expect(petaStyle.color).toBe(AMBER_INK);

    const petaDescStyle = await petaLateDesc.evaluate((el) => {
      const text = el.querySelector<HTMLElement>("span")!;
      const cs = getComputedStyle(el);
      return {
        bg: cs.backgroundColor,
        shadow: cs.boxShadow,
        color: getComputedStyle(text).color,
      };
    });
    expect(petaDescStyle.bg).toBe(AMBER_SOFT);
    expect(petaDescStyle.shadow).toContain(AMBER_RULE);
    expect(petaDescStyle.color).toBe(AMBER_INK);

    // Observe the offscreen PNG export tree while Ekspor PNG runs and confirm attention styles + PNG blob
    await page.evaluate(() => {
      type ExportStyleSnap = {
        item: { attention: string | null; bg: string; shadow: string; color: string } | null;
        desc: { attention: string | null; bg: string; shadow: string; color: string } | null;
        pngType: string;
        pngSize: number;
      };
      const w = window as unknown as {
        __petaExportCapture?: ExportStyleSnap;
        __petaExportCleanup?: () => void;
      };
      const capture: ExportStyleSnap = {
        item: null,
        desc: null,
        pngType: "",
        pngSize: 0,
      };
      w.__petaExportCapture = capture;

      const snapshotNode = (el: HTMLElement | null) => {
        if (!el) return null;
        const text = el.querySelector<HTMLElement>("span");
        const cs = getComputedStyle(el);
        return {
          attention: el.getAttribute("data-attention"),
          bg: cs.backgroundColor,
          shadow: cs.boxShadow,
          color: text ? getComputedStyle(text).color : cs.color,
        };
      };

      const observer = new MutationObserver(() => {
        const exportRoot = document.querySelector<HTMLElement>(
          '.fixed[aria-hidden="true"]',
        );
        if (!exportRoot) return;
        const itemEl = exportRoot.querySelector<HTMLElement>(
          '[data-measure-key="i:M1-t-late-waiting"]',
        );
        const descEl = exportRoot.querySelector<HTMLElement>(
          '[data-measure-key="d:M1-t-late-waiting"]',
        );
        if (itemEl && !capture.item) capture.item = snapshotNode(itemEl);
        if (descEl && !capture.desc) capture.desc = snapshotNode(descEl);
      });
      observer.observe(document.body, { childList: true, subtree: true });

      const origCreate = URL.createObjectURL.bind(URL);
      const origClick = HTMLAnchorElement.prototype.click;
      URL.createObjectURL = (obj) => {
        if (obj instanceof Blob && obj.type === "image/png") {
          capture.pngType = obj.type;
          capture.pngSize = obj.size;
        }
        return origCreate(obj);
      };
      HTMLAnchorElement.prototype.click = function () {
        if (this.download?.endsWith(".png")) return;
        return origClick.call(this);
      };

      w.__petaExportCleanup = () => {
        observer.disconnect();
        URL.createObjectURL = origCreate;
        HTMLAnchorElement.prototype.click = origClick;
      };
    });

    await page.getByRole("button", { name: "Ekspor PNG" }).click();
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const cap = (
            window as unknown as {
              __petaExportCapture?: { pngSize: number };
            }
          ).__petaExportCapture;
          return cap?.pngSize ?? 0;
        }),
      )
      .toBeGreaterThan(0);

    const exportCapture = await page.evaluate(() => {
      const w = window as unknown as {
        __petaExportCapture?: {
          item: { attention: string | null; bg: string; shadow: string; color: string } | null;
          desc: { attention: string | null; bg: string; shadow: string; color: string } | null;
          pngType: string;
          pngSize: number;
        };
        __petaExportCleanup?: () => void;
      };
      const result = w.__petaExportCapture;
      w.__petaExportCleanup?.();
      return result;
    });
    expect(exportCapture?.pngType).toBe("image/png");
    expect(exportCapture?.item).not.toBeNull();
    expect(exportCapture?.item?.attention).toBe("late");
    expect(exportCapture?.item?.bg).toBe(AMBER_SOFT);
    expect(exportCapture?.item?.shadow).toContain(AMBER_RULE);
    expect(exportCapture?.item?.color).toBe(AMBER_INK);
    expect(exportCapture?.desc).not.toBeNull();
    expect(exportCapture?.desc?.attention).toBe("late");
    expect(exportCapture?.desc?.bg).toBe(AMBER_SOFT);
    expect(exportCapture?.desc?.shadow).toContain(AMBER_RULE);
    expect(exportCapture?.desc?.color).toBe(AMBER_INK);

    // 6. MOBILE 390px: zero horizontal page overflow across all five views + touch Hasil expansion
    await page.setViewportSize({ width: 390, height: 844 });
    for (const tabName of [
      "Ringkasan",
      "Susun",
      "Mingguan",
      "Timeline",
      "Peta",
    ]) {
      await page.getByRole("tab", { name: tabName }).click();
      await expect(
        page.getByRole("tabpanel", { name: tabName }),
      ).toBeVisible();
      if (tabName === "Timeline") {
        const showTasks = page.getByLabel("Tampilkan tugas");
        if (!(await showTasks.isChecked())) await showTasks.check();
        await expect(
          page.locator('[data-timeline-task-id="t-late-waiting"]'),
        ).toBeVisible();
      } else if (tabName === "Peta") {
        await expect(
          page.locator('[data-measure-key="s:M1"]'),
        ).toBeVisible();
      } else if (tabName === "Ringkasan") {
        // Touch-expand long Hasil text inline at 390px and verify height grows without horizontal overflow
        const mobileOutput = page
          .locator('[data-task-row][data-task-id="t-late-unassigned"] [data-task-output]')
          .first();
        const collapsedH = (await mobileOutput.boundingBox())!.height;
        await mobileOutput.click();
        await expect(mobileOutput).toHaveAttribute("aria-expanded", "true");
        const expandedH = (await mobileOutput.boundingBox())!.height;
        expect(expandedH).toBeGreaterThan(collapsedH);
      }
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `horizontal overflow on ${tabName} at 390px`).toBeLessThanOrEqual(0);
    }
  });

  test("task sheet preserves concurrent completion on disjoint edits and warns on same-field conflicts", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dev/planning-harness", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { name: "Menuju Pernikahan" }),
    ).toBeVisible();

    // Case A: open ghost Penanggung jawab chip on shared-1, complete shared-1 remotely while sheet is open, then save assignee
    const shared1Row = page.locator('[data-task-row][data-task-id="shared-1"]');
    await shared1Row.locator('[data-chip="assignee"]').click();
    const sheetA = page.getByRole("dialog", { name: "Ubah tugas" });
    await expect(sheetA.getByLabel("Penanggung jawab")).toBeFocused();

    await page.evaluate(() => {
      window.__planningHarness!.applyRemoteTaskDone("shared-1");
    });

    await sheetA.getByLabel("Penanggung jawab").fill("Nadia");
    await sheetA.getByRole("button", { name: "Simpan" }).click();
    await expect(sheetA).toBeHidden();

    const afterDisjoint = await page.evaluate(() =>
      window.__planningHarness!
        .getPlan()
        .tasks.find((t) => t.id === "shared-1"),
    );
    expect(afterDisjoint?.assignee).toBe("Nadia");
    expect(afterDisjoint?.status).toBe("done");

    // Case B: open Task Sheet on shared-2, edit BOTH Status (conflicts) and Catatan (non-conflicting),
    // complete shared-2 remotely -> conflict warning, and "Muat data terbaru" preserves Catatan while updating Status
    const shared2Row = page.locator('[data-task-row][data-task-id="shared-2"]');
    await shared2Row.getByRole("button", { name: /Ubah tugas:/ }).click();
    const sheetB = page.getByRole("dialog", { name: "Ubah tugas" });
    await sheetB
      .getByRole("group", { name: "Status" })
      .getByRole("button", { name: "Berjalan" })
      .click();
    await sheetB
      .getByLabel("Catatan")
      .fill("Catatan panjang pengguna yang harus dipertahankan");

    await page.evaluate(() => {
      window.__planningHarness!.applyRemoteTaskDone("shared-2");
    });

    await sheetB.getByRole("button", { name: "Simpan" }).click();
    await expect(sheetB).toBeVisible();
    await expect(sheetB.getByRole("alert")).toContainText(
      /Perubahan pada Status bentrok/i,
    );

    const afterConflict = await page.evaluate(() =>
      window.__planningHarness!
        .getPlan()
        .tasks.find((t) => t.id === "shared-2"),
    );
    expect(afterConflict?.status).toBe("done");

    // "Muat data terbaru" takes remote Status ("done") while keeping the user's non-conflicting Catatan
    await sheetB.getByRole("button", { name: "Muat data terbaru" }).click();
    await expect(sheetB.getByRole("alert")).toHaveCount(0);
    await expect(
      sheetB
        .getByRole("group", { name: "Status" })
        .getByRole("button", { name: "Selesai" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(sheetB.getByLabel("Catatan")).toHaveValue(
      "Catatan panjang pengguna yang harus dipertahankan",
    );
    await sheetB.getByRole("button", { name: "Simpan" }).click();
    await expect(sheetB).toBeHidden();
    const afterRebasedSave = await page.evaluate(() =>
      window.__planningHarness!
        .getPlan()
        .tasks.find((t) => t.id === "shared-2"),
    );
    expect(afterRebasedSave?.status).toBe("done");
    expect(afterRebasedSave?.notes).toBe(
      "Catatan panjang pengguna yang harus dipertahankan",
    );

    // Case C: task deleted elsewhere while sheet is open keeps "Ubah tugas" title, alerts user,
    // and offers saving as a new task or closing cleanly
    const shared3Row = page.locator('[data-task-row][data-task-id="shared-3"]');
    await shared3Row.getByRole("button", { name: /Ubah tugas:/ }).click();
    const sheetC = page.getByRole("dialog", { name: "Ubah tugas" });
    await sheetC.getByLabel("Judul tugas").fill("Mulai Buku (salinan baru)");

    await page.evaluate(() => {
      window.__planningHarness!.applyRemoteTaskDelete("shared-3");
    });

    // Title must stay "Ubah tugas" (NOT flip to "Tambah tugas")
    await expect(
      sheetC.getByRole("heading", { name: "Ubah tugas", exact: true }),
    ).toBeVisible();
    await expect(sheetC.getByRole("alert")).toContainText(/dihapus/i);
    await expect(
      sheetC.getByRole("button", { name: "Tutup", exact: true }),
    ).toBeVisible();
    await sheetC
      .getByRole("button", { name: "Simpan sebagai tugas baru" })
      .click();
    await expect(sheetC).toBeHidden();

    const savedCopy = await page.evaluate(() =>
      window.__planningHarness!
        .getPlan()
        .tasks.find((t) => t.title === "Mulai Buku (salinan baru)"),
    );
    expect(savedCopy).toBeTruthy();
    expect(savedCopy?.id).not.toBe("shared-3");

    // Closing instead of saving as new leaves the deleted task deleted
    const shared4Row = page.locator('[data-task-row][data-task-id="shared-4"]');
    await shared4Row.getByRole("button", { name: /Ubah tugas:/ }).click();
    const sheetD = page.getByRole("dialog", { name: "Ubah tugas" });
    await page.evaluate(() => {
      window.__planningHarness!.applyRemoteTaskDelete("shared-4");
    });
    await expect(
      sheetD.getByRole("heading", { name: "Ubah tugas", exact: true }),
    ).toBeVisible();
    await sheetD.getByRole("button", { name: "Tutup", exact: true }).click();
    await expect(sheetD).toBeHidden();
    const stillDeleted = await page.evaluate(() =>
      window.__planningHarness!
        .getPlan()
        .tasks.some((t) => t.id === "shared-4"),
    );
    expect(stillDeleted).toBe(false);
  });

  test("complete task form, searchable dependency picker with cycle protection, and quick-pick assignees", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await clearLocalAlur(page);
    await page.evaluate(() => {
      const fixture = {
        schemaVersion: 1,
        flows: [
          {
            id: "issue-4-forms",
            name: "Rencana Lengkap",
            tujuan: "Uji form lengkap dan dependency picker",
            createdAt: 1700000000000,
            type: "planning",
            stages: [],
            planning: {
              schemaVersion: 1,
              targetDate: "2027-05-22",
              milestones: [
                {
                  id: "M1",
                  name: "Persiapan awal",
                  description: "Pertemuan dan kesehatan.",
                  startDate: "2026-11-09",
                  endDate: "2026-12-27",
                  definitionOfDone: ["Pertemuan keluarga selesai"],
                },
                {
                  id: "M2",
                  name: "Persiapan acara",
                  description: "Gedung, vendor, KUA.",
                  startDate: "2026-11-09",
                  endDate: "2027-02-28",
                  definitionOfDone: ["Tanggal disepakati"],
                },
              ],
              tasks: [
                {
                  id: "t1",
                  title: "Adakan pertemuan keluarga",
                  milestoneIds: ["M1", "M2"],
                  priority: "P0",
                  status: "done",
                  startDate: "2026-11-23",
                  dueDate: "2026-11-29",
                  dependencies: [],
                  assignee: "Ayah Fikri",
                  expectedOutput: "Notulen pertemuan",
                },
                {
                  id: "t2",
                  title: "Pemeriksaan kesehatan",
                  milestoneIds: ["M1"],
                  priority: "P1",
                  status: "in_progress",
                  startDate: "2026-11-30",
                  dueDate: "2026-12-06",
                  dependencies: ["t1"],
                  assignee: "Nadia",
                  expectedOutput: "Catatan klinis",
                  notes: "Buka Sabtu pagi",
                },
                {
                  id: "t3",
                  title: "Tinjau kesiapan keluarga",
                  milestoneIds: ["M1"],
                  priority: "P0",
                  status: "todo",
                  startDate: "2026-12-21",
                  dueDate: "2026-12-27",
                  dependencies: ["t2"],
                  assignee: "Berdua",
                  expectedOutput: "Keputusan kesiapan",
                },
                {
                  id: "t4",
                  title: "Riset gedung walimah",
                  milestoneIds: ["M2"],
                  priority: "P1",
                  status: "todo",
                  startDate: "2026-12-07",
                  dueDate: "2027-01-15",
                  dependencies: [],
                  assignee: "Fikri",
                  expectedOutput: "Tiga opsi gedung",
                },
              ],
            },
          },
        ],
      };
      window.localStorage.setItem("alurflow:data", JSON.stringify(fixture));
    });

    await page.goto("/f/issue-4-forms", { waitUntil: "networkidle" });
    await page.getByRole("tab", { name: "Susun" }).click();
    await page
      .getByRole("button", { name: "Ubah tugas: Pemeriksaan kesehatan" })
      .click();

    const dialog = page.getByRole("dialog", { name: "Ubah tugas" });
    await expect(dialog).toBeVisible();

    // Zero disclosures in the task form: every b1d4a11 field is immediately visible
    await expect(dialog.locator("details")).toHaveCount(0);
    for (const group of [
      "tugas",
      "jadwal",
      "tanggung-jawab",
      "menunggu-tugas-lain",
      "catatan",
    ]) {
      await expect(dialog.locator(`[data-form-group="${group}"]`)).toBeVisible();
    }
    await expect(dialog.getByLabel("Judul tugas")).toBeVisible();
    await expect(dialog.locator("[data-milestone-chips]")).toBeVisible();
    await expect(dialog.getByRole("group", { name: "Status" })).toBeVisible();
    await expect(dialog.getByRole("group", { name: "Prioritas" })).toBeVisible();
    await expect(dialog.getByLabel("Mulai", { exact: true })).toBeVisible();
    await expect(dialog.getByLabel("Tenggat", { exact: true })).toBeVisible();
    await expect(dialog.getByLabel("Penanggung jawab")).toBeVisible();
    await expect(dialog.getByLabel("Hasil yang diharapkan")).toBeVisible();
    await expect(dialog.getByRole("combobox", { name: "Cari tugas" })).toBeVisible();
    await expect(dialog.getByLabel("Catatan", { exact: true })).toBeVisible();

    // Two columns on desktop (1440px): right column sits beside left column
    const colPositions = await dialog.evaluate((el) => {
      const cols = Array.from(el.querySelectorAll<HTMLElement>(".planning-form-col"));
      return cols.map((c) => {
        const r = c.getBoundingClientRect();
        return { left: r.left, top: r.top, width: r.width };
      });
    });
    expect(colPositions).toHaveLength(2);
    expect(colPositions[1].left).toBeGreaterThan(colPositions[0].left + 200);

    // Quick-pick Penanggung jawab from existing names works
    const quickPicks = dialog.getByRole("group", {
      name: "Saran nama yang sudah ada",
    });
    await expect(quickPicks.getByRole("button", { name: "Ayah Fikri" })).toBeVisible();
    await expect(quickPicks.getByRole("button", { name: "Berdua" })).toBeVisible();
    await quickPicks.getByRole("button", { name: "Berdua" }).click();
    await expect(dialog.getByLabel("Penanggung jawab")).toHaveValue("Berdua");

    // Shared in-page calendar works from compact Jadwal fields
    await dialog.getByRole("button", { name: "Buka kalender: Mulai" }).click();
    await expect(dialog.locator("[data-calendar]")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog.locator("[data-calendar]")).toHaveCount(0);
    await expect(dialog).toBeVisible();

    // Dependency picker: grouped by milestone with due date & status, cycle candidate disabled with reason
    const listbox = dialog.getByRole("listbox", {
      name: /Pilihan tugas/i,
    });
    await expect(listbox.locator('[data-dep-group="M1"]')).toContainText(
      "Persiapan awal",
    );
    await expect(listbox.locator('[data-dep-group="M2"]')).toContainText(
      "Persiapan acara",
    );
    const cycleOpt = listbox.locator('[data-dep-option="t3"]');
    await expect(cycleOpt).toHaveAttribute("aria-disabled", "true");
    await expect(cycleOpt.locator("[data-dep-cycle-reason]")).toContainText(
      /ketergantungan melingkar/i,
    );
    // Clicking or pressing Enter on the disabled cycle candidate must NOT add it
    await cycleOpt.click({ force: true });
    await expect(dialog.locator('[data-dep-chip="t3"]')).toHaveCount(0);

    const combobox = dialog.getByRole("combobox", { name: "Cari tugas" });
    await combobox.fill("kesiapan");
    await combobox.press("ArrowDown");
    await expect(combobox).toHaveAttribute("aria-activedescendant", /opt-t3$/);
    await combobox.press("Enter");
    await expect(dialog.locator('[data-dep-chip="t3"]')).toHaveCount(0);

    // Multi-milestone search (finding 5): searching secondary milestone name ("Persiapan acara") finds t1 (grouped under M1, also linked to M2)
    await combobox.fill("Persiapan acara");
    await expect(listbox.locator('[data-dep-option="t1"]')).toBeVisible();
    await expect(listbox.locator('[data-dep-option="t4"]')).toBeVisible();

    // Search + keyboard navigation (ArrowDown + Enter) selects valid candidate t4
    await combobox.fill("gedung");
    await expect(listbox.locator('[data-dep-option="t4"]')).toBeVisible();
    await expect(listbox.locator('[data-dep-option="t1"]')).toHaveCount(0);
    await combobox.press("ArrowDown");
    await expect(combobox).toHaveAttribute("aria-activedescendant", /opt-t4$/);
    await combobox.press("Enter");
    await expect(dialog.locator('[data-dep-chip="t4"]')).toBeVisible();

    // Escape with search text clears search without closing sheet
    await combobox.press("Escape");
    await expect(combobox).toHaveValue("");
    await expect(dialog).toBeVisible();

    // Keyboard removal of selected chip works and moves focus cleanly
    const removeT1Btn = dialog.getByRole("button", {
      name: "Lepas ketergantungan: Adakan pertemuan keluarga",
    });
    await removeT1Btn.focus();
    await expect(removeT1Btn).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog.locator('[data-dep-chip="t1"]')).toHaveCount(0);

    // Save and verify persistence across reload
    await dialog.getByRole("button", { name: "Simpan" }).click();
    await expect(dialog).toBeHidden();
    const saved = await page.evaluate(() => {
      const raw = JSON.parse(window.localStorage.getItem("alurflow:data") || "{}");
      return raw.flows?.[0]?.planning?.tasks?.find(
        (t: { id: string }) => t.id === "t2",
      );
    });
    expect(saved.assignee).toBe("Berdua");
    expect(saved.dependencies).toEqual(["t4"]);
  });

  test("complete milestone form: default today-to-target range, editable criteria list, empty rows stripped, and approval reset on criteria edit", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await clearLocalAlur(page);
    await page.getByRole("button", { name: "Buat alur" }).first().click();
    const createDialog = page.getByRole("dialog");
    await createDialog.locator("select").nth(0).selectOption("planning");
    await createDialog.getByLabel("Nama alur").fill("Uji Milestone Form");
    await createDialog
      .getByLabel("Tanggal target (wajib)", { exact: true })
      .fill("2027-06-15");
    await createDialog.getByRole("button", { name: "Buat alur" }).click();
    await expect(
      page.getByRole("heading", { name: "Uji Milestone Form" }),
    ).toBeVisible();

    // Open "Tambah milestone" -> no disclosures, default range today (2026-12-06) to target (2027-06-15)
    await page.getByRole("button", { name: "Tambah milestone" }).click();
    const msDialog = page.getByRole("dialog", { name: "Tambah milestone" });
    await expect(msDialog.locator("details")).toHaveCount(0);
    await expect(msDialog.getByLabel("Mulai", { exact: true })).toHaveValue(
      "2026-12-06",
    );
    await expect(msDialog.getByLabel("Selesai", { exact: true })).toHaveValue(
      "2027-06-15",
    );
    await expect(msDialog.getByLabel("Deskripsi")).toBeVisible();
    await expect(msDialog.getByLabel("Kriteria 1", { exact: true })).toBeVisible();

    await msDialog.getByLabel("Nama milestone").fill("Persiapan Berkas");
    await msDialog.getByLabel("Deskripsi").fill("Kumpulkan semua dokumen.");
    await msDialog
      .getByLabel("Kriteria 1", { exact: true })
      .fill("Semua dokumen lengkap");

    // Add 2 more rows: leave row 2 whitespace-only, fill row 3, then add row 4 and remove it
    await msDialog.getByRole("button", { name: "Tambah kriteria" }).click();
    await expect(msDialog.getByLabel("Kriteria 2", { exact: true })).toBeFocused();
    await msDialog.getByLabel("Kriteria 2", { exact: true }).fill("   ");
    await msDialog.getByRole("button", { name: "Tambah kriteria" }).click();
    await msDialog
      .getByLabel("Kriteria 3", { exact: true })
      .fill("Disetujui keluarga");
    await msDialog.getByRole("button", { name: "Tambah kriteria" }).click();
    await msDialog.getByLabel("Kriteria 4", { exact: true }).fill("Sementara");
    await msDialog.getByRole("button", { name: "Hapus kriteria 4" }).click();
    await expect(msDialog.locator("[data-criteria-row]")).toHaveCount(3);

    await msDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(msDialog).toBeHidden();

    // Empty criteria row must NOT be saved; schemaVersion 1 string[] preserved
    const storedCriteria = await page.evaluate(() => {
      const raw = JSON.parse(window.localStorage.getItem("alurflow:data") || "{}");
      return raw.flows?.[0]?.planning?.milestones?.[0]?.definitionOfDone;
    });
    expect(storedCriteria).toEqual([
      "Semua dokumen lengkap",
      "Disetujui keluarga",
    ]);

    // Add 1 task, complete it, and approve Kriteria selesai
    await page
      .getByRole("button", { name: "Tambah tugas: Persiapan Berkas" })
      .click();
    const taskDialog = page.getByRole("dialog", { name: "Tambah tugas" });
    await taskDialog.getByLabel("Judul tugas").fill("Cek KTP dan KK");
    await taskDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(taskDialog).toBeHidden();
    await page.getByLabel("Selesaikan Cek KTP dan KK").check();
    await page.getByRole("button", { name: "Tandai kriteria terpenuhi" }).click();
    await expect(page.getByText("Kriteria terpenuhi")).toBeVisible();

    // Edit criteria via editable list -> triggers Kriteria selesai auto-reset with explanation
    await page
      .getByRole("button", { name: "Ubah milestone: Persiapan Berkas" })
      .click();
    const editMsDialog = page.getByRole("dialog", { name: "Ubah milestone" });
    await editMsDialog.getByRole("button", { name: "Tambah kriteria" }).click();
    await editMsDialog
      .getByLabel("Kriteria 3", { exact: true })
      .fill("Salinan legalisir siap");
    await editMsDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(editMsDialog).toBeHidden();

    await expect(page.getByText(/Tanda kriteria dibuka lagi/i)).toBeVisible();
    await expect(page.getByText(/Kriteria selesai diubah/i)).toBeVisible();
  });

  test("deferred bug regressions (findings 10-12) and mobile 390px zero-overflow + sticky footer focus clearance", async ({
    page,
  }) => {
    // --- Finding 10 & 11: single existing task + multi-milestone selection without collapsing ---
    await page.setViewportSize({ width: 390, height: 844 });
    await clearLocalAlur(page);
    await page.evaluate(() => {
      const fixture = {
        schemaVersion: 1,
        flows: [
          {
            id: "bug-10-11",
            name: "Uji Bug 10 dan 11",
            tujuan: "Regresi satu tugas dan pilihan milestone",
            createdAt: 1700000000000,
            type: "planning",
            stages: [],
            planning: {
              schemaVersion: 1,
              targetDate: "2027-06-15",
              milestones: [
                {
                  id: "S1",
                  name: "Tahap Awal",
                  startDate: "2026-12-06",
                  endDate: "2027-02-01",
                  definitionOfDone: ["Siap lanjut"],
                },
                {
                  id: "S2",
                  name: "Tahap Lanjutan",
                  startDate: "2027-02-02",
                  endDate: "2027-06-15",
                  definitionOfDone: ["Selesai"],
                },
              ],
              tasks: [
                {
                  id: "only-task",
                  title: "Tugas Pertama Yang Sudah Ada",
                  milestoneIds: ["S1"],
                  priority: "P1",
                  status: "todo",
                  dueDate: "2027-01-15",
                  dependencies: [],
                  assignee: "Nadia",
                },
              ],
            },
          },
        ],
      };
      window.localStorage.setItem("alurflow:data", JSON.stringify(fixture));
    });

    await page.goto("/f/bug-10-11", { waitUntil: "networkidle" });
    await page.getByRole("tab", { name: "Susun" }).click();

    // Finding 10: adding a new task when 1 existing task exists shows that task and NOT "Belum ada tugas lain."
    await page.getByRole("button", { name: "Tambah tugas: Tahap Awal" }).click();
    const addDialog = page.getByRole("dialog", { name: "Tambah tugas" });
    await expect(addDialog).toBeVisible();
    await expect(
      addDialog.locator('[data-dep-option="only-task"]'),
    ).toBeVisible();
    await expect(addDialog.getByText("Belum ada tugas lain.")).toHaveCount(0);

    // Finding 11: deselect to 0 milestones, select first milestone -> all milestone chips remain visible so second can be selected
    const chipS1 = addDialog.locator('[data-milestone-chip="S1"]');
    const chipS2 = addDialog.locator('[data-milestone-chip="S2"]');
    await chipS1.click();
    await expect(chipS1).toHaveAttribute("aria-pressed", "false");
    await expect(addDialog.getByText("Pilih minimal satu milestone.")).toBeVisible();
    await chipS1.click();
    await expect(chipS1).toHaveAttribute("aria-pressed", "true");
    // Second milestone chip is STILL immediately visible (no collapse!)
    await expect(chipS2).toBeVisible();
    await chipS2.click();
    await expect(chipS2).toHaveAttribute("aria-pressed", "true");

    // Mobile 390px: zero horizontal overflow and sticky footer never covers focused field
    const overflowTask = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflowTask).toBeLessThanOrEqual(0);

    for (const fieldLocator of [
      addDialog.getByLabel("Judul tugas"),
      addDialog.getByLabel("Penanggung jawab"),
      addDialog.getByRole("combobox", { name: "Cari tugas" }),
      addDialog.getByLabel("Catatan"),
    ]) {
      await fieldLocator.scrollIntoViewIfNeeded();
      await fieldLocator.focus();
      const clearance = await page.evaluate(() => {
        const footer = document.querySelector<HTMLElement>("[data-sheet-footer]");
        const active = document.activeElement as HTMLElement | null;
        if (!footer || !active) return null;
        const fr = footer.getBoundingClientRect();
        const ar = active.getBoundingClientRect();
        return {
          footerTop: fr.top,
          activeBottom: ar.bottom,
          footerHeight: fr.height,
        };
      });
      expect(clearance).not.toBeNull();
      expect(clearance!.footerHeight).toBeGreaterThanOrEqual(44);
      expect(clearance!.activeBottom).toBeLessThanOrEqual(
        clearance!.footerTop + 1,
      );
    }

    await addDialog.getByRole("button", { name: "Batal" }).click();
    await expect(addDialog).toBeHidden();

    // Editing the single existing task (0 other tasks) DOES show "Belum ada tugas lain."
    await page
      .getByRole("button", { name: "Ubah tugas: Tugas Pertama Yang Sudah Ada" })
      .click();
    const editOnlyDialog = page.getByRole("dialog", { name: "Ubah tugas" });
    await expect(
      editOnlyDialog.locator('[data-dep-empty="no-other-tasks"]'),
    ).toHaveText("Belum ada tugas lain.");
    await editOnlyDialog.getByRole("button", { name: "Batal" }).click();

    // Mobile 390px overflow & sticky footer check on Milestone form too
    await page.getByRole("button", { name: "Tambah milestone" }).click();
    const msMobileDialog = page.getByRole("dialog", { name: "Tambah milestone" });
    await expect(msMobileDialog).toBeVisible();
    const overflowMs = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflowMs).toBeLessThanOrEqual(0);
    const critInput = msMobileDialog.getByLabel("Kriteria 1", { exact: true });
    await critInput.scrollIntoViewIfNeeded();
    await critInput.focus();
    const msClearance = await page.evaluate(() => {
      const footer = document.querySelector<HTMLElement>("[data-sheet-footer]");
      const active = document.activeElement as HTMLElement | null;
      if (!footer || !active) return null;
      return {
        footerTop: footer.getBoundingClientRect().top,
        activeBottom: active.getBoundingClientRect().bottom,
      };
    });
    expect(msClearance!.activeBottom).toBeLessThanOrEqual(
      msClearance!.footerTop + 1,
    );
    await msMobileDialog.getByRole("button", { name: "Batal" }).click();

    // --- Finding 12: Sheet shows real reason on concurrent save & validation failure, not connection error ---
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dev/planning-harness", { waitUntil: "networkidle" });
    await page.getByRole("tab", { name: "Susun" }).click();

    // 12a. Concurrent save (onSave returns reason: "busy") shows busy message, NOT connection error
    await page.evaluate(() => {
      window.__planningHarness!.openControlledTaskSheet("shared-1", {
        ok: false,
        reason: "busy",
        message:
          "Penyimpanan lain sedang berlangsung. Tunggu sebentar lalu coba lagi.",
      });
    });
    const busyDialog = page.getByRole("dialog", { name: "Ubah tugas" });
    await expect(busyDialog).toBeVisible();
    await busyDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(busyDialog.getByRole("alert")).toContainText(
      /Penyimpanan lain sedang berlangsung/i,
    );
    await expect(busyDialog.getByRole("alert")).not.toContainText(
      /Periksa koneksi/i,
    );
    await busyDialog.getByRole("button", { name: "Batal" }).click();
    await expect(busyDialog).toBeHidden();

    // 12b. Validation failure returned by onSave (e.g. validation after reconcile) shows exact validation message, NOT connection error
    await page.evaluate(() => {
      window.__planningHarness!.openControlledTaskSheet("shared-1", {
        ok: false,
        reason: "validation",
        message: "Ketergantungan mengacu ke tugas yang tidak tersedia.",
      });
    });
    const valDialog = page.getByRole("dialog", { name: "Ubah tugas" });
    await expect(valDialog).toBeVisible();
    await valDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(valDialog.getByRole("alert")).toContainText(
      /Ketergantungan mengacu ke tugas yang tidak tersedia/i,
    );
    await expect(valDialog.getByRole("alert")).not.toContainText(
      /Periksa koneksi/i,
    );
    await valDialog.getByRole("button", { name: "Batal" }).click();
    await expect(valDialog).toBeHidden();

    // 12c. Real connection failure still shows connection message
    await page.getByRole("button", { name: /Ubah tugas:/ }).first().click();
    const hDialog = page.getByRole("dialog", { name: "Ubah tugas" });
    await expect(hDialog).toBeVisible();
    await page.evaluate(() => {
      window.__planningHarness!.setShouldFail(true);
    });
    await hDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(hDialog.getByRole("alert")).toContainText(/Periksa koneksi/i);
    await hDialog.getByRole("button", { name: "Batal" }).click();
    await expect(hDialog).toBeHidden();

    // --- Review finding 2: successful sheet save clears stale main connection-error banner ---
    await page.evaluate(() => {
      window.__planningHarness!.setShouldFail(true);
    });
    await page.locator('[data-task-row] input[type="checkbox"]').first().click();
    const mainErrorBanner = page.locator(".planning-error");
    await expect(mainErrorBanner).toBeVisible();
    await expect(mainErrorBanner).toContainText(/Periksa koneksi/i);
    await expect(page.locator(".planning-save-pill")).toHaveAttribute(
      "data-state",
      "error",
    );

    await page.evaluate(() => {
      window.__planningHarness!.setShouldFail(false);
    });
    await page.getByRole("button", { name: /Ubah tugas:/ }).first().click();
    const recoverDialog = page.getByRole("dialog", { name: "Ubah tugas" });
    await expect(recoverDialog).toBeVisible();
    await recoverDialog.getByLabel("Judul tugas").fill("Sepakati target baru");
    await recoverDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(recoverDialog).toBeHidden();
    await expect(page.locator(".planning-save-pill")).toHaveAttribute(
      "data-state",
      "saved",
    );
    await expect(mainErrorBanner).toHaveCount(0);

    // --- Review finding 1 (blocking crash): clearing Mulai/Selesai in milestone sheet & Mulai/Tenggat in task sheet never crashes ---
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page
      .getByRole("button", { name: /Ubah milestone:/ })
      .first()
      .click();
    const msClearDialog = page.getByRole("dialog", { name: "Ubah milestone" });
    await expect(msClearDialog).toBeVisible();
    const msStart = msClearDialog.getByLabel("Mulai", { exact: true });
    const msEnd = msClearDialog.getByLabel("Selesai", { exact: true });
    const origMsStart = await msStart.inputValue();
    const origMsEnd = await msEnd.inputValue();

    await msStart.fill("");
    await expect(msClearDialog).toBeVisible();
    await expect(msClearDialog).toContainText("Rentang tanggal belum lengkap");
    await msClearDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(msClearDialog.getByRole("alert")).toContainText(
      /Tanggal mulai milestone/i,
    );

    await msStart.fill(origMsStart);
    await msEnd.fill("");
    await expect(msClearDialog).toBeVisible();
    await expect(msClearDialog).toContainText("Rentang tanggal belum lengkap");
    await msClearDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(msClearDialog.getByRole("alert")).toContainText(
      /Tanggal mulai milestone/i,
    );

    // Removing a middle criterion row keeps stable DOM identity/state on the row below and moves focus to it (findings 7 & 8)
    await msEnd.fill(origMsEnd);
    await msClearDialog.getByRole("button", { name: "Tambah kriteria" }).click();
    await msClearDialog
      .getByLabel("Kriteria 2", { exact: true })
      .fill("Kriteria tengah");
    await msClearDialog.getByRole("button", { name: "Tambah kriteria" }).click();
    await msClearDialog
      .getByLabel("Kriteria 3", { exact: true })
      .fill("Kriteria terakhir");
    await msClearDialog.evaluate((dialogEl) => {
      const rows = dialogEl.querySelectorAll<HTMLTextAreaElement>(
        "[data-criteria-row] textarea",
      );
      const third = rows[2];
      if (!third) throw new Error("Expected 3 criteria textareas");
      third.style.height = "120px";
      (
        window as unknown as {
          __preservedCritTextarea?: HTMLTextAreaElement;
        }
      ).__preservedCritTextarea = third;
    });
    await msClearDialog
      .getByRole("button", { name: "Hapus kriteria 2" })
      .click();
    await expect(
      msClearDialog.getByLabel("Kriteria 2", { exact: true }),
    ).toHaveValue("Kriteria terakhir");
    await expect(
      msClearDialog.getByLabel("Kriteria 2", { exact: true }),
    ).toBeFocused();
    const stableKeyCheck = await page.evaluate(() => {
      const preserved = (
        window as unknown as {
          __preservedCritTextarea?: HTMLTextAreaElement;
        }
      ).__preservedCritTextarea;
      return {
        isConnected: preserved?.isConnected ?? false,
        sameAsFocused: document.activeElement === preserved,
        preservedHeight: preserved?.style.height ?? "",
      };
    });
    expect(stableKeyCheck).toEqual({
      isConnected: true,
      sameAsFocused: true,
      preservedHeight: "120px",
    });
    await msClearDialog.getByRole("button", { name: "Batal" }).click();
    await expect(msClearDialog).toBeHidden();

    // Finding 6: removing last visible dependency chip when draft.dependencies holds a remotely-deleted ID restores focus to search combobox (not <body>)
    await page
      .locator('[data-task-row][data-task-id="shared-2"]')
      .getByRole("button", { name: /Ubah tugas:/ })
      .click();
    const chipFocusDialog = page.getByRole("dialog", { name: "Ubah tugas" });
    await expect(chipFocusDialog).toBeVisible();
    await chipFocusDialog.locator('[data-dep-option="shared-3"]').click();
    await chipFocusDialog.locator('[data-dep-option="shared-5"]').click();
    await expect(
      chipFocusDialog.locator('[data-dep-chip="shared-3"]'),
    ).toBeVisible();
    await expect(
      chipFocusDialog.locator('[data-dep-chip="shared-5"]'),
    ).toBeVisible();
    await page.evaluate(() => {
      window.__planningHarness!.applyRemoteTaskDelete("shared-3");
    });
    await expect(
      chipFocusDialog.locator('[data-dep-chip="shared-3"]'),
    ).toHaveCount(0);
    const removeShared5Btn = chipFocusDialog
      .locator('[data-dep-chip="shared-5"] button')
      .first();
    await removeShared5Btn.focus();
    await page.keyboard.press("Enter");
    await expect(
      chipFocusDialog.locator('[data-dep-chip="shared-5"]'),
    ).toHaveCount(0);
    await expect(
      chipFocusDialog.getByRole("combobox", { name: "Cari tugas" }),
    ).toBeFocused();
    await chipFocusDialog.getByRole("button", { name: "Batal" }).click();
    await expect(chipFocusDialog).toBeHidden();

    // Task sheet: clearing Mulai (optional) and Tenggat (required) never crashes; validation blocks empty Tenggat
    await page.getByRole("button", { name: /Ubah tugas:/ }).first().click();
    const taskClearDialog = page.getByRole("dialog", { name: "Ubah tugas" });
    await expect(taskClearDialog).toBeVisible();
    const taskStart = taskClearDialog.getByLabel("Mulai", { exact: true });
    const taskDue = taskClearDialog.getByLabel("Tenggat", { exact: true });
    await taskStart.fill("");
    await taskDue.fill("");
    await expect(taskClearDialog).toBeVisible();
    await taskClearDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(taskClearDialog.getByRole("alert")).toContainText(
      /Rentang tanggal tugas tidak valid/i,
    );
    await taskClearDialog.getByRole("button", { name: "Batal" }).click();
    await expect(taskClearDialog).toBeHidden();
    expect(pageErrors).toEqual([]);
  });

  test("Ringkasan: Minggu ini, overdue strip to Mingguan, roadmap reference lines, Perlu perhatian, and visible template note", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await clearLocalAlur(page);

    await page.evaluate(() => {
      const seeded = {
        schemaVersion: 1,
        flows: [
          {
            id: "views-polish-e2e",
            name: "Menuju Pernikahan",
            tujuan: "Persiapan pernikahan yang terencana",
            createdAt: 1762646400000,
            type: "planning",
            stages: [],
            planning: {
              schemaVersion: 1,
              templateId: "wedding",
              scenarioId: "may",
              targetDate: "2027-05-22",
              milestones: [
                {
                  id: "M1",
                  templateKey: "M1",
                  name: "Persiapan awal",
                  description: "Pertemuan keluarga dan kesehatan.",
                  startDate: "2026-11-09",
                  endDate: "2026-12-27",
                  definitionOfDone: ["Pertemuan keluarga terlaksana"],
                  manuallyApproved: false,
                },
                {
                  id: "M2",
                  templateKey: "M2",
                  name: "Persiapan acara pernikahan",
                  startDate: "2026-11-09",
                  endDate: "2027-02-28",
                  definitionOfDone: ["Tanggal disepakati"],
                  manuallyApproved: false,
                },
                {
                  id: "M3",
                  templateKey: "M3",
                  name: "Kesiapan & keselarasan",
                  startDate: "2027-01-04",
                  endDate: "2027-03-28",
                  definitionOfDone: ["Konseling pranikah selesai"],
                  manuallyApproved: false,
                },
                {
                  id: "M4",
                  templateKey: "M4",
                  name: "Finalisasi & pelaksanaan",
                  startDate: "2027-03-01",
                  endDate: "2027-05-22",
                  definitionOfDone: ["Dokumen akad diverifikasi"],
                  manuallyApproved: false,
                },
              ],
              tasks: [
                {
                  id: "t-overdue-1",
                  title: "Riset tempat dan anggaran",
                  milestoneIds: ["M2"],
                  priority: "P1",
                  status: "todo",
                  startDate: "2026-11-09",
                  dueDate: "2026-11-15",
                  dependencies: [],
                  assignee: "Fikri",
                },
                {
                  id: "t-overdue-unassigned",
                  title: "Petakan peserta keluarga",
                  milestoneIds: ["M1"],
                  priority: "P1",
                  status: "todo",
                  startDate: "2026-11-16",
                  dueDate: "2026-11-22",
                  dependencies: [],
                },
                {
                  id: "t-week-done",
                  title: "Diskusikan bacaan bersama",
                  milestoneIds: ["M1"],
                  priority: "P1",
                  status: "done",
                  startDate: "2026-11-30",
                  dueDate: "2026-12-06",
                  dependencies: [],
                  assignee: "Berdua",
                  completedAt: "2026-12-05",
                },
                {
                  id: "t-week-open",
                  title: "Pemeriksaan kesehatan pranikah",
                  milestoneIds: ["M1"],
                  priority: "P1",
                  status: "in_progress",
                  startDate: "2026-11-30",
                  dueDate: "2026-12-06",
                  dependencies: [],
                  assignee: "Nadia",
                },
                {
                  id: "t-waiting",
                  title: "Tinjau kesiapan keluarga",
                  milestoneIds: ["M1"],
                  priority: "P0",
                  status: "todo",
                  startDate: "2026-12-21",
                  dueDate: "2026-12-27",
                  dependencies: ["t-week-open"],
                  assignee: "Berdua",
                },
                {
                  id: "t-m3-done",
                  title: "Ikuti konseling pranikah",
                  milestoneIds: ["M3"],
                  priority: "P1",
                  status: "done",
                  startDate: "2027-02-01",
                  dueDate: "2027-02-10",
                  dependencies: [],
                  assignee: "Berdua",
                  completedAt: "2026-12-06",
                },
                {
                  id: "t-m4-future",
                  title: "Pelaksanaan akad dan walimah",
                  milestoneIds: ["M4"],
                  priority: "P0",
                  status: "todo",
                  startDate: "2027-05-16",
                  dueDate: "2027-05-22",
                  dependencies: [],
                  assignee: "Berdua",
                },
              ],
            },
          },
        ],
      };
      window.localStorage.setItem("alurflow:data", JSON.stringify(seeded));
    });

    await page.goto("/f/views-polish-e2e", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: "Minggu ini" }),
    ).toBeVisible();

    // 1. Overdue strip shows count and links straight to Mingguan
    const overdueStrip = page.locator("[data-ringkasan-overdue]");
    await expect(overdueStrip).toBeVisible();
    await expect(overdueStrip).toContainText("Terlambat · 2 tugas");
    await expect(overdueStrip).toContainText("Riset tempat dan anggaran");
    await expect(overdueStrip).toContainText("Petakan peserta keluarga");

    // 2. This week section shows 1/2 selesai and both this-week tasks
    const mingguCard = page.locator(".planning-minggu-card");
    await expect(mingguCard).toContainText("Tenggat minggu ini · 1/2 selesai");
    await expect(mingguCard).toContainText("Pemeriksaan kesehatan pranikah");
    await expect(mingguCard).toContainText("Diskusikan bacaan bersama");

    // 3. Roadmap has shared month axis with today and target lines/labels
    await expect(page.locator('[data-roadmap-ref="today"]')).toBeVisible();
    await expect(page.locator('[data-roadmap-ref="target"]')).toBeVisible();
    await expect(page.locator('[data-roadmap-ref="today"]')).toHaveText(
      "Hari ini",
    );
    await expect(page.locator('[data-roadmap-ref="target"]')).toHaveText(
      "Target",
    );

    // 4. Template schedule note stays directly visible (not collapsed inside <details>)
    const templateNote = page.locator("[data-template-schedule-note]");
    await expect(templateNote).toBeVisible();
    await expect(templateNote).toContainText("Tentang jadwal template.");
    await expect(page.locator("details.planning-template-note")).toHaveCount(0);

    // 5. Perlu perhatian shows all 3 categories with interactive actions
    const attention = page.locator("[data-ringkasan-attention]");
    await expect(
      attention.locator('[data-attention-group="waiting"]'),
    ).toContainText("Tinjau kesiapan keluarga");
    await expect(
      attention.locator('[data-attention-group="unassigned"]'),
    ).toContainText("Petakan peserta keluarga");
    await expect(
      attention.locator('[data-attention-group="review"]'),
    ).toContainText("03 Kesiapan & keselarasan");

    // Clicking unassigned item opens task editor focused on Penanggung jawab
    await attention
      .locator('[data-attention-group="unassigned"] button')
      .first()
      .click();
    const taskDialog = page.getByRole("dialog", { name: "Ubah tugas" });
    await expect(taskDialog).toBeVisible();
    await expect(taskDialog.getByLabel("Penanggung jawab")).toBeFocused();
    await taskDialog.getByRole("button", { name: "Batal" }).click();
    await expect(taskDialog).toBeHidden();

    // Clicking review milestone jumps directly to Susun with M3 open
    await attention
      .locator('[data-attention-group="review"] button')
      .first()
      .click();
    await expect(
      page.getByRole("tab", { name: "Susun" }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(page.locator('details[data-milestone-id="M3"]')).toHaveAttribute(
      "open",
      "",
    );

    // Return to Ringkasan and click overdue strip link -> opens Mingguan
    await page.getByRole("tab", { name: "Ringkasan" }).click();
    await page
      .locator("[data-ringkasan-overdue]")
      .getByRole("button", { name: "Lihat di Mingguan" })
      .click();
    await expect(
      page.getByRole("tab", { name: "Mingguan" }),
    ).toHaveAttribute("aria-selected", "true");
  });

  test("Mingguan: month groups with sticky labels, thin empty weeks, open Terlambat panel, jump button, and active filter chips", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await clearLocalAlur(page);

    await page.evaluate(() => {
      const seeded = {
        schemaVersion: 1,
        flows: [
          {
            id: "weekly-polish-e2e",
            name: "Menuju Pernikahan",
            tujuan: "",
            createdAt: 1762646400000,
            type: "planning",
            stages: [],
            planning: {
              schemaVersion: 1,
              templateId: "wedding",
              scenarioId: "may",
              targetDate: "2027-05-22",
              milestones: [
                {
                  id: "M1",
                  templateKey: "M1",
                  name: "Persiapan awal",
                  startDate: "2026-11-09",
                  endDate: "2026-12-27",
                  definitionOfDone: ["Selesai"],
                },
                {
                  id: "M2",
                  templateKey: "M2",
                  name: "Persiapan acara",
                  startDate: "2026-11-09",
                  endDate: "2027-02-28",
                  definitionOfDone: ["Selesai"],
                },
              ],
              tasks: [
                {
                  id: "w-late-1",
                  title: "Tugas terlambat Nadia",
                  milestoneIds: ["M1"],
                  priority: "P0",
                  status: "todo",
                  dueDate: "2026-11-15",
                  dependencies: [],
                  assignee: "Nadia",
                },
                {
                  id: "w-late-unassigned",
                  title: "Tugas tanpa PJ",
                  milestoneIds: ["M1"],
                  priority: "P1",
                  status: "in_progress",
                  dueDate: "2026-11-22",
                  dependencies: [],
                },
                {
                  id: "w-this-week",
                  title: "Tugas minggu ini",
                  milestoneIds: ["M2"],
                  priority: "P1",
                  status: "todo",
                  dueDate: "2026-12-06",
                  dependencies: [],
                  assignee: "Fikri",
                },
                {
                  id: "w-future-done",
                  title: "Tugas selesai Februari",
                  milestoneIds: ["M2"],
                  priority: "P1",
                  status: "done",
                  dueDate: "2027-02-14",
                  dependencies: [],
                  assignee: "Fikri",
                  completedAt: "2026-12-05",
                },
              ],
            },
          },
        ],
      };
      window.localStorage.setItem("alurflow:data", JSON.stringify(seeded));
    });

    await page.goto("/f/weekly-polish-e2e", { waitUntil: "domcontentloaded" });
    await page.getByRole("tab", { name: "Mingguan" }).click();

    // 1. Terlambat (2) panel is open by default and collapsible
    const overdue = page.locator("[data-weekly-overdue]");
    await expect(overdue).toBeVisible();
    await expect(overdue).toHaveAttribute("open", "");
    await expect(overdue.locator("h3")).toHaveText("Terlambat (2)");
    await overdue.locator("summary").click();
    await expect(overdue).not.toHaveAttribute("open", "");
    await overdue.locator("summary").click();
    await expect(overdue).toHaveAttribute("open", "");

    // 2. Weeks grouped by month with sticky month labels; empty weeks shown as one thin row
    const monthLabels = page.locator(".planning-month-label");
    await expect(monthLabels.first()).toContainText("November 2026");
    const monthPosition = await monthLabels
      .first()
      .evaluate((el) => getComputedStyle(el).position);
    expect(monthPosition).toBe("sticky");

    const emptyWeeks = page.locator('[data-week-empty="true"]');
    expect(await emptyWeeks.count()).toBeGreaterThan(5);
    await expect(emptyWeeks.first()).toContainText("tidak ada tugas");
    const emptyWeekHeight = (await emptyWeeks.first().boundingBox())!.height;
    expect(emptyWeekHeight).toBeLessThan(60);

    // 3. Lompat ke minggu ini scrolls current week into view and focuses its heading
    const jumpBtn = page.getByRole("button", { name: "Lompat ke minggu ini" });
    await expect(jumpBtn).toBeVisible();
    await jumpBtn.click();
    const currentWeek = page.locator('[data-week-current="true"]');
    await expect(currentWeek).toBeInViewport();
    await expect(currentWeek.locator("h4")).toBeFocused();
    await expect(currentWeek).toContainText("Minggu ini");

    // 4. Filters (milestone, Penanggung jawab including Tanpa, status) shown as removable chips with visible counts
    const filterBar = page.locator("[data-filter-bar]");
    await expect(filterBar.locator("[data-filter-count]")).toHaveText(
      "Semua 4 tugas",
    );

    await filterBar.getByLabel("Penanggung jawab").selectOption("__unassigned__");
    await expect(filterBar.locator("[data-filter-count]")).toHaveText(
      "Menampilkan 1 dari 4 tugas",
    );
    const activeFilters = filterBar.locator("[data-active-filters]");
    await expect(activeFilters).toBeVisible();
    await expect(
      activeFilters.locator('[data-active-filter="assignee"]'),
    ).toContainText("Penanggung jawab: Tanpa penanggung jawab");
    await expect(page.locator("[data-weekly-overdue] h3")).toHaveText(
      "Terlambat (1)",
    );

    // M1: filtered-out weeks clearly report hidden task count, distinct from truly empty weeks
    const week1Filtered = page.locator('[data-week-number="1"]');
    await expect(week1Filtered).toHaveAttribute(
      "data-week-filtered-out",
      "true",
    );
    await expect(week1Filtered).toHaveAttribute("data-week-hidden-count", "1");
    await expect(week1Filtered).toContainText(
      "tidak ada tugas yang cocok (1 tersembunyi oleh filter)",
    );
    const week3TrulyEmpty = page.locator('[data-week-number="3"]');
    await expect(week3TrulyEmpty).toHaveAttribute("data-week-empty", "true");
    await expect(week3TrulyEmpty).not.toHaveAttribute(
      "data-week-filtered-out",
      "true",
    );
    await expect(week3TrulyEmpty).toContainText("tidak ada tugas");
    await expect(week3TrulyEmpty).not.toContainText("tersembunyi oleh filter");

    // Combine with status=done -> 0 matches shows explicit empty filter state with reset
    await filterBar.getByLabel("Status").selectOption("done");
    await expect(filterBar.locator("[data-filter-count]")).toHaveText(
      "Menampilkan 0 dari 4 tugas",
    );
    await expect(page.getByText("Tidak ada tugas yang cocok")).toBeVisible();

    // Remove just the status chip -> back to 1 match
    await activeFilters
      .getByRole("button", { name: "Hapus filter Status: Selesai" })
      .click();
    await expect(filterBar.locator("[data-filter-count]")).toHaveText(
      "Menampilkan 1 dari 4 tugas",
    );

    // Filter by milestone + open status, then reset all via Kosongkan filter
    await filterBar.getByLabel("Milestone").selectOption("M1");
    await filterBar.getByLabel("Status").selectOption("open");
    await expect(
      activeFilters.locator('[data-active-filter="milestoneId"]'),
    ).toContainText("01 Persiapan awal");
    await expect(
      activeFilters.locator('[data-active-filter="status"]'),
    ).toContainText("Status: Belum selesai");

    await activeFilters.getByRole("button", { name: "Kosongkan filter" }).click();
    await expect(activeFilters).toHaveCount(0);
    await expect(filterBar.locator("[data-filter-count]")).toHaveText(
      "Semua 4 tugas",
    );

    // L1: deleting the filtered milestone drops its stale filter chip (no raw ID) instead of hiding remaining tasks
    await filterBar.getByLabel("Milestone").selectOption("M2");
    await expect(
      filterBar.locator('[data-active-filter="milestoneId"]'),
    ).toContainText("02 Persiapan acara");
    await page.getByRole("tab", { name: "Susun" }).click();
    await page
      .locator('details[data-milestone-id="M2"] > summary')
      .click();
    await page
      .getByRole("button", { name: "Ubah milestone: Persiapan acara" })
      .click();
    const msEditDialog = page.getByRole("dialog", { name: "Ubah milestone" });
    await expect(msEditDialog).toBeVisible();
    await msEditDialog
      .getByRole("button", { name: "Hapus", exact: true })
      .click();
    await msEditDialog
      .getByRole("button", { name: "Konfirmasi hapus" })
      .click();
    await expect(msEditDialog).toBeHidden();
    await page.getByRole("tab", { name: "Mingguan" }).click();
    await expect(page.locator("[data-active-filters]")).toHaveCount(0);
    await expect(page.locator("[data-filter-count]")).toHaveText(
      "Semua 2 tugas",
    );

    // R3: deleted milestone ID is cleared from filter state (not merely masked), so if "M2" reappears later it must NOT re-apply the filter
    await page.getByRole("tab", { name: "Susun" }).click();
    await page.evaluate(() => {
      const orig = window.crypto.randomUUID.bind(window.crypto);
      let used = false;
      Object.defineProperty(window.crypto, "randomUUID", {
        configurable: true,
        writable: true,
        value: () => {
          if (!used) {
            used = true;
            return "M2----------" as `${string}-${string}-${string}-${string}-${string}`;
          }
          return orig();
        },
      });
    });
    await page.getByRole("button", { name: "Tambah milestone" }).click();
    const reAddDialog = page.getByRole("dialog", { name: "Tambah milestone" });
    await expect(reAddDialog).toBeVisible();
    await reAddDialog.getByLabel("Nama milestone").fill("Milestone pengganti");
    await reAddDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(reAddDialog).toBeHidden();
    await page.evaluate(() => {
      delete (window.crypto as { randomUUID?: unknown }).randomUUID;
    });
    await expect(
      page.locator('details[data-milestone-id="M2"]'),
    ).toBeVisible();
    await page.getByRole("tab", { name: "Mingguan" }).click();
    await expect(page.locator("[data-active-filters]")).toHaveCount(0);
    await expect(page.locator("[data-filter-count]")).toHaveText(
      "Semua 2 tugas",
    );
  });

  test("Timeline: reference lines, grouped tasks, Bulanan/Mingguan scale, adaptive legend, no clipped month labels, and mobile auto-scroll", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await clearLocalAlur(page);

    await page.evaluate(() => {
      const seeded = {
        schemaVersion: 1,
        flows: [
          {
            id: "timeline-polish-e2e",
            name: "Menuju Pernikahan",
            tujuan: "",
            createdAt: 1762646400000,
            type: "planning",
            stages: [],
            planning: {
              schemaVersion: 1,
              templateId: "wedding",
              scenarioId: "may",
              targetDate: "2027-05-22",
              milestones: [
                {
                  id: "M1",
                  templateKey: "M1",
                  name: "Persiapan awal",
                  startDate: "2026-11-09",
                  endDate: "2026-12-27",
                  definitionOfDone: ["Selesai"],
                },
                {
                  id: "M2",
                  templateKey: "M2",
                  name: "Finalisasi & pelaksanaan",
                  startDate: "2027-02-01",
                  endDate: "2027-05-22",
                  definitionOfDone: ["Selesai"],
                },
                {
                  id: "M3",
                  name: "Bulan madu",
                  startDate: "2027-05-01",
                  endDate: "2027-05-22",
                  definitionOfDone: ["Tiket dipesan"],
                },
              ],
              tasks: [
                {
                  id: "tl-done",
                  title: "Pertemuan keluarga",
                  milestoneIds: ["M1"],
                  priority: "P1",
                  status: "done",
                  startDate: "2026-11-09",
                  dueDate: "2026-11-15",
                  dependencies: [],
                  assignee: "Berdua",
                },
                {
                  id: "tl-late",
                  title: "Riset gedung",
                  milestoneIds: ["M1"],
                  priority: "P1",
                  status: "todo",
                  startDate: "2026-11-16",
                  dueDate: "2026-11-22",
                  dependencies: [],
                  assignee: "Fikri",
                },
                {
                  id: "tl-wait",
                  title: "Konfirmasi vendor",
                  milestoneIds: ["M2"],
                  priority: "P0",
                  status: "todo",
                  startDate: "2027-03-01",
                  dueDate: "2027-03-20",
                  dependencies: ["tl-late"],
                  assignee: "Nadia",
                },
              ],
            },
          },
        ],
      };
      window.localStorage.setItem("alurflow:data", JSON.stringify(seeded));
    });

    await page.goto("/f/timeline-polish-e2e", { waitUntil: "domcontentloaded" });
    await page.getByRole("tab", { name: "Timeline" }).click();

    // 1. Today and target reference lines + labels are rendered
    await expect(page.locator('[data-timeline-ref="today"]')).toBeVisible();
    await expect(page.locator('[data-timeline-ref="target"]')).toBeVisible();
    await expect(
      page.locator('[data-timeline-ref-label="today"]'),
    ).toContainText("Hari ini");
    await expect(
      page.locator('[data-timeline-ref-label="target"]'),
    ).toContainText("Target");

    // 2. Tasks are grouped under their milestone and milestone bars have progress fill + accessible label
    const m1Group = page.locator('[data-timeline-group="M1"]');
    await expect(
      m1Group.locator('[data-timeline-task-id="tl-done"]'),
    ).toBeVisible();
    await expect(
      m1Group.locator('[data-timeline-task-id="tl-late"]'),
    ).toBeVisible();
    await expect(
      m1Group.locator('[data-timeline-task-id="tl-wait"]'),
    ).toHaveCount(0);
    await expect(
      page.locator('[data-timeline-group="M2"] [data-timeline-task-id="tl-wait"]'),
    ).toBeVisible();

    const m1BarBtn = m1Group.locator(".planning-timeline-bar-hit");
    await expect(m1BarBtn).toHaveAttribute(
      "aria-label",
      /Persiapan awal.*50% selesai/,
    );
    const fillWidth = await m1BarBtn
      .locator(".planning-timeline-bar-fill")
      .evaluate((el) => (el as HTMLElement).style.width);
    expect(fillWidth).toBe("50%");

    // Task bar is keyboard-accessible button with text alternative and opens task editor
    const waitBarBtn = page.locator(
      '[data-timeline-task-id="tl-wait"] .planning-timeline-taskbar-hit',
    );
    await expect(waitBarBtn).toHaveAttribute(
      "aria-label",
      /Konfirmasi vendor.*menunggu tugas lain/,
    );
    await waitBarBtn.focus();
    await expect(waitBarBtn).toBeFocused();
    await page.keyboard.press("Enter");
    const taskSheet = page.getByRole("dialog", { name: "Ubah tugas" });
    await expect(taskSheet).toBeVisible();
    await taskSheet.getByRole("button", { name: "Batal" }).click();
    await expect(taskSheet).toBeHidden();

    // 3. Adaptive legend shows ONLY encodings on screen
    const legendKeys = async () =>
      page
        .locator("[data-timeline-legend] [data-legend-key]")
        .evaluateAll((els) => els.map((e) => e.getAttribute("data-legend-key")));
    expect(await legendKeys()).toEqual([
      "milestone",
      "task-done",
      "task-late",
      "task-waiting",
      "today",
      "target",
    ]);

    // Toggling Tampilkan tugas OFF removes all task swatches from legend
    await page.getByLabel("Tampilkan tugas").uncheck();
    expect(await legendKeys()).toEqual(["milestone", "today", "target"]);
    await page.getByLabel("Tampilkan tugas").check();

    // 4. Bulanan and Mingguan scales have no clipped month labels
    for (const scaleName of ["Bulanan", "Mingguan"] as const) {
      await page
        .locator("[data-timeline-scale]")
        .getByRole("button", { name: scaleName })
        .click();
      const clipCheck = await page.evaluate(() => {
        const table = document.querySelector<HTMLElement>(
          ".planning-timeline-table",
        )!;
        const labels = Array.from(
          document.querySelectorAll<HTMLElement>(
            ".planning-timeline-axis-label",
          ),
        );
        const tRect = table.getBoundingClientRect();
        return labels.map((l) => ({
          text: l.textContent,
          clipped: l.getBoundingClientRect().right > tRect.right + 1,
        }));
      });
      expect(clipCheck.length).toBeGreaterThanOrEqual(7);
      expect(clipCheck.every((c) => !c.clipped)).toBe(true);
    }

    // M2: Timeline keeps milestones with 0 tasks AND filtered-out milestones visible under filters
    const tlFilterBar = page.locator("[data-filter-bar]");
    // Selecting empty milestone M3 keeps its bar visible (not hidden)
    await tlFilterBar.getByLabel("Milestone").selectOption("M3");
    await expect(
      page.locator('[data-timeline-milestone-id="M3"]'),
    ).toBeVisible();
    await expect(
      page.locator('[data-timeline-milestone-id="M3"] .planning-timeline-bar'),
    ).toBeVisible();
    await tlFilterBar
      .getByRole("button", { name: "Kosongkan filter" })
      .click();

    // Filtering to status=done keeps ALL 3 milestones visible; M1 & M2 show filter-hidden note true with Tampilkan tugas on or off
    await tlFilterBar.getByLabel("Status").selectOption("done");
    await expect(
      page.locator('[data-timeline-milestone-id="M1"]'),
    ).toBeVisible();
    await expect(
      page.locator(
        '[data-timeline-milestone-id="M1"] [data-timeline-milestone-hidden-note]',
      ),
    ).toHaveText("1 tugas tersembunyi oleh filter");
    await expect(
      page.locator('[data-timeline-milestone-id="M2"]'),
    ).toBeVisible();
    await expect(
      page.locator('[data-timeline-milestone-id="M2"]'),
    ).toHaveAttribute("data-timeline-milestone-filtered", "true");
    await expect(
      page.locator(
        '[data-timeline-milestone-id="M2"] [data-timeline-milestone-hidden-note]',
      ),
    ).toHaveText("1 tugas tersembunyi oleh filter");
    await expect(
      page.locator('[data-timeline-milestone-id="M3"]'),
    ).toBeVisible();
    // With "Tampilkan tugas" off, the hidden note still uses wording accurate without task rows on screen
    await page.getByLabel("Tampilkan tugas").uncheck();
    await expect(
      page.locator(
        '[data-timeline-milestone-id="M1"] [data-timeline-milestone-hidden-note]',
      ),
    ).toHaveText("1 tugas tersembunyi oleh filter");
    await page.getByLabel("Tampilkan tugas").check();
    await tlFilterBar
      .getByRole("button", { name: "Kosongkan filter" })
      .click();

    // L2 / R1 / R2: changing filters or widening the Timeline date range does NOT reset horizontal scroll
    await page.emulateMedia({ reducedMotion: "reduce" });
    const bulananBtn = page
      .locator("[data-timeline-scale]")
      .getByRole("button", { name: "Bulanan" });
    const mingguanBtn = page
      .locator("[data-timeline-scale]")
      .getByRole("button", { name: "Mingguan" });
    await bulananBtn.click();
    await expect(bulananBtn).toHaveAttribute("aria-pressed", "true");
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await mingguanBtn.click();
    await expect(mingguanBtn).toHaveAttribute("aria-pressed", "true");
    const scroller = page.locator("[data-timeline-scroller]");
    // R1: wait deterministically until Mingguan auto-scroll lands and settles across two rAFs
    await expect
      .poll(async () =>
        scroller.evaluate(
          (el) =>
            new Promise<{ settled: boolean; left: number }>((resolve) => {
              requestAnimationFrame(() => {
                const first = el.scrollLeft;
                requestAnimationFrame(() => {
                  const second = el.scrollLeft;
                  resolve({
                    settled: first > 0 && first === second,
                    left: second,
                  });
                });
              });
            }),
        ),
      )
      .toMatchObject({ settled: true });

    await scroller.evaluate((el) => {
      el.scrollLeft = 900;
    });
    const beforeFilterScroll = await scroller.evaluate((el) => el.scrollLeft);
    expect(beforeFilterScroll).toBe(900);

    // Filter change preserves horizontal scroll position (deterministic double-rAF wait, no fixed timeout)
    await tlFilterBar.getByLabel("Prioritas").selectOption("P0");
    await expect(
      tlFilterBar.locator('[data-active-filter="priority"]'),
    ).toContainText("Utama");
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    const afterFilterScroll = await scroller.evaluate((el) => el.scrollLeft);
    expect(afterFilterScroll).toBe(beforeFilterScroll);
    await tlFilterBar
      .getByRole("button", { name: "Kosongkan filter" })
      .click();
    await expect(tlFilterBar.locator("[data-active-filters]")).toHaveCount(0);

    // R2: editing a task to widen the Timeline date range preserves horizontal scroll position
    const widthBeforeEdit = await scroller.evaluate((el) => el.scrollWidth);
    const scrollBeforeEdit = await scroller.evaluate((el) => el.scrollLeft);
    expect(scrollBeforeEdit).toBe(900);
    await page
      .locator(
        '[data-timeline-task-id="tl-wait"] .planning-timeline-label--task',
      )
      .click();
    const editTaskDialog = page.getByRole("dialog", { name: "Ubah tugas" });
    await expect(editTaskDialog).toBeVisible();
    await editTaskDialog.getByLabel("Tenggat", { exact: true }).fill("2027-11-20");
    await editTaskDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(editTaskDialog).toBeHidden();
    await expect
      .poll(async () => scroller.evaluate((el) => el.scrollWidth))
      .toBeGreaterThan(widthBeforeEdit);
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    const scrollAfterEdit = await scroller.evaluate((el) => el.scrollLeft);
    expect(scrollAfterEdit).toBe(scrollBeforeEdit);

    await bulananBtn.click();
    await expect(bulananBtn).toHaveAttribute("aria-pressed", "true");

    // 5. Mobile 390px: sticky label column, visible swipe cue, auto-scroll to today (with reduced-motion respected), zero page overflow
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("tab", { name: "Ringkasan" }).click();
    await page.getByRole("tab", { name: "Timeline" }).click();

    await expect(page.locator("[data-timeline-swipe-cue]")).toBeVisible();
    await expect
      .poll(async () =>
        page
          .locator("[data-timeline-scroller]")
          .evaluate((el) => el.scrollLeft),
      )
      .toBeGreaterThan(0);

    const mobileMetrics = await page.evaluate(() => {
      const label = document.querySelector<HTMLElement>(
        ".planning-timeline-label",
      )!;
      const cs = getComputedStyle(label);
      return {
        stickyPosition: cs.position,
        labelWidth: label.getBoundingClientRect().width,
        pageOverflow:
          document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(mobileMetrics.stickyPosition).toBe("sticky");
    expect(mobileMetrics.labelWidth).toBeLessThanOrEqual(142);
    expect(mobileMetrics.pageOverflow).toBeLessThanOrEqual(0);
  });

  test("Empty states across all five views have purposeful primary actions, unified glossary, and zero mobile overflow", async ({
    page,
  }) => {
    await clearLocalAlur(page);

    await page.evaluate(() => {
      const seeded = {
        schemaVersion: 1,
        flows: [
          {
            id: "empty-views-e2e",
            name: "Pindahan rumah",
            tujuan: "",
            createdAt: 1762646400000,
            type: "planning",
            stages: [],
            planning: {
              schemaVersion: 1,
              targetDate: "2027-03-01",
              milestones: [],
              tasks: [],
            },
          },
        ],
      };
      window.localStorage.setItem("alurflow:data", JSON.stringify(seeded));
    });

    for (const [width, height] of [
      [1440, 900],
      [390, 844],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.goto("/f/empty-views-e2e", { waitUntil: "domcontentloaded" });

      // Blank plan opens on Susun with primary "Tambah milestone pertama" action
      await expect(page.getByRole("tab", { name: "Susun" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      const susunCta = page.getByRole("button", {
        name: "Tambah milestone pertama",
      });
      await expect(susunCta).toBeVisible();
      expect((await susunCta.boundingBox())!.height).toBeGreaterThanOrEqual(44);

      // Ringkasan empty state: purposeful CTA opens milestone creation sheet, suppresses empty quick links
      await page.getByRole("tab", { name: "Ringkasan" }).click();
      await expect(
        page.getByRole("heading", {
          name: "Ringkasan muncul setelah ada milestone",
        }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Buka checklist mingguan" }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "Lihat timeline" }),
      ).toHaveCount(0);
      // L3: Ringkasan empty CTA routes through setTab (switches to Susun, closes Lainnya menu, opens Tambah milestone, and resets initialAddMilestone on close)
      await page.getByRole("button", { name: "Lainnya" }).click();
      await expect(page.getByRole("menu", { name: "Lainnya" })).toBeVisible();
      await page
        .getByRole("button", { name: "Tambah milestone pertama" })
        .click();
      await expect(page.getByRole("menu", { name: "Lainnya" })).toBeHidden();
      await expect(page.getByRole("tab", { name: "Susun" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await expect(page.getByRole("tab", { name: "Ringkasan" })).toHaveAttribute(
        "aria-selected",
        "false",
      );
      const msDialog = page.getByRole("dialog", { name: "Tambah milestone" });
      await expect(msDialog).toBeVisible();
      await msDialog.getByRole("button", { name: "Batal" }).click();
      await expect(msDialog).toBeHidden();
      // Switching away and back to Susun proves initialAddMilestone was reset (dialog does not re-open)
      await page.getByRole("tab", { name: "Ringkasan" }).click();
      await page.getByRole("tab", { name: "Susun" }).click();
      await expect(page.getByRole("tab", { name: "Susun" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await expect(
        page.getByRole("dialog", { name: "Tambah milestone" }),
      ).toHaveCount(0);

      // Mingguan empty state: hides filter bar, offers Buka Susun primary action
      await page.getByRole("tab", { name: "Mingguan" }).click();
      await expect(
        page.getByRole("heading", {
          name: "Belum ada tugas untuk dijadwalkan",
        }),
      ).toBeVisible();
      await expect(page.locator("[data-filter-bar]")).toHaveCount(0);
      await page.getByRole("button", { name: "Buka Susun" }).click();
      await expect(page.getByRole("tab", { name: "Susun" })).toHaveAttribute(
        "aria-selected",
        "true",
      );

      // Timeline empty state: hides filter bar and legend, offers Buka Susun
      await page.getByRole("tab", { name: "Timeline" }).click();
      await expect(
        page.getByRole("heading", { name: "Timeline masih kosong" }),
      ).toBeVisible();
      await expect(page.locator("[data-filter-bar]")).toHaveCount(0);
      await expect(page.locator("[data-timeline-legend]")).toHaveCount(0);
      await page.getByRole("button", { name: "Buka Susun" }).click();
      await expect(page.getByRole("tab", { name: "Susun" })).toHaveAttribute(
        "aria-selected",
        "true",
      );

      // Peta empty state: offers Buka Susun
      await page.getByRole("tab", { name: "Peta" }).click();
      await expect(page.getByText("Belum ada milestone")).toBeVisible();
      await page.getByRole("button", { name: "Buka Susun" }).click();
      await expect(page.getByRole("tab", { name: "Susun" })).toHaveAttribute(
        "aria-selected",
        "true",
      );

      if (width === 390) {
        for (const tabName of [
          "Ringkasan",
          "Susun",
          "Mingguan",
          "Timeline",
          "Peta",
        ]) {
          await page.getByRole("tab", { name: tabName }).click();
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          );
          expect(
            overflow,
            `empty ${tabName} horizontal overflow at 390px`,
          ).toBeLessThanOrEqual(0);
        }
      }
    }

    // Nit: A plan with milestones but 0 tasks still shows the Timeline filter notice when a filter is active
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("tab", { name: "Susun" }).click();
    await page
      .getByRole("button", { name: "Tambah milestone pertama" })
      .click();
    const firstMsDialog = page.getByRole("dialog", { name: "Tambah milestone" });
    await expect(firstMsDialog).toBeVisible();
    await firstMsDialog.getByLabel("Nama milestone").fill("Persiapan pindahan");
    await firstMsDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(firstMsDialog).toBeHidden();
    await page.getByRole("tab", { name: "Timeline" }).click();
    const emptyTasksFilterBar = page.locator("[data-filter-bar]");
    await expect(emptyTasksFilterBar).toBeVisible();
    await expect(page.locator("[data-timeline-filter-notice]")).toHaveCount(0);
    await emptyTasksFilterBar.getByLabel("Status").selectOption("done");
    await expect(page.locator("[data-timeline-filter-notice]")).toBeVisible();
    await expect(
      page.locator("[data-timeline-filter-notice]"),
    ).toContainText("Tidak ada tugas yang cocok dengan filter aktif");
  });
});
