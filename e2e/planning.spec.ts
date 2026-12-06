import { expect, test, type Page } from "@playwright/test";

const FIXED_NOW = new Date("2026-12-06T07:00:00+07:00");

export async function clearLocalAlur(page: Page) {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.evaluate(() => {
    window.localStorage.clear();
  });
  await page.reload({ waitUntil: "networkidle" });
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

    // Add a milestone with 1 criterion
    await page.getByRole("button", { name: "Tambah milestone" }).click();
    const msDialog = page.getByRole("dialog");
    await msDialog.getByLabel("Nama milestone").fill("Tahap Pertama");
    await msDialog.locator("details.planning-extra-fields > summary").click();
    await msDialog
      .getByLabel("Kriteria selesai (satu per baris)")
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
      await page.waitForTimeout(350);

      // No Standard-flow copy ("tahap", "isi") in Planning Peta
      const petaText = await page.locator("#planning-main").innerText();
      expect(petaText).not.toMatch(/\b\d+\s+isi\b/i);
      expect(petaText).not.toMatch(/\btahap\b/i);

      // Progress shown as node sub-line ("0/10 tugas · 0%")
      await expect(page.getByText(/0\/10 tugas · 0%/)).toBeVisible();

      // Lipat semua must NOT overlap Milestone 1
      const m1Node = page.locator('[data-measure-key="s:M1"]');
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

    // 5. Set task status to in_progress, save, tick done, untick -> restores Berjalan
    await taskDialog.locator("details.planning-extra-fields > summary").click();
    await taskDialog.getByLabel("Status").selectOption("in_progress");
    await taskDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(taskDialog).toBeHidden();

    const firstTaskRow = page.locator(".planning-editor-task").first();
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
                  id: "t-m4-todo",
                  title: "Verifikasi dokumen akad",
                  milestoneIds: ["M4"],
                  priority: "P0",
                  status: "todo",
                  dueDate: "2027-04-20",
                  dependencies: ["t-late-waiting"],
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
    const DANGER = "rgb(180, 85, 47)";

    async function assertSharedMilestoneHeaders(variant: string) {
      const headers = page.locator(`[data-milestone-header="${variant}"]`);
      await expect(headers).toHaveCount(4);
      await expect(headers.nth(0)).toContainText("01");
      await expect(headers.nth(0)).toContainText("Persiapan awal");
      await expect(headers.nth(0)).toContainText("Berjalan");
      await expect(headers.nth(0)).toContainText("1/3 tugas");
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

    // Long Hasil text is truncated visually while preserving full text in title attribute
    const ringkasanUnassignedRow = page.locator(
      '[data-task-row][data-task-id="t-late-unassigned"]',
    );
    const outputEl = ringkasanUnassignedRow.locator("[data-task-output]");
    await expect(outputEl).toHaveAttribute(
      "title",
      "Daftar lengkap seluruh peserta pertemuan keluarga inti maupun keluarga besar beserta catatan kebutuhan khususnya",
    );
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

    // Milestone detail sheet (opened from Ringkasan roadmap) also uses shared header & TaskRow
    await page
      .locator('[data-milestone-header="roadmap"][data-milestone-id="M1"]')
      .click();
    const detailDialog = page.getByRole("dialog", { name: "Persiapan awal" });
    await expect(detailDialog).toBeVisible();
    await expect(
      detailDialog.locator('[data-milestone-header="detail"]'),
    ).toBeVisible();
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

    // 4. TIMELINE: shared milestone headers + late attention style on late task rows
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
      };
    });
    expect(tlLateStyle.bg).toBe(AMBER_SOFT);
    expect(tlLateStyle.shadow).toContain(AMBER_RULE);
    expect(tlLateStyle.dueColor).toBe(AMBER_INK);
    expect(tlLateStyle.barBg).toBe(AMBER_SOFT);

    // 5. PETA: late item & desc nodes use the same amber attention style
    await page.getByRole("tab", { name: "Peta" }).click();
    await page.waitForTimeout(350);
    const petaLateNode = page
      .locator('[data-measure-key="i:M1-t-late-waiting"]')
      .first();
    await expect(petaLateNode).toHaveAttribute("data-attention", "late");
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

    // 6. MOBILE 390px: zero horizontal page overflow across all five views
    await page.setViewportSize({ width: 390, height: 844 });
    for (const tabName of [
      "Ringkasan",
      "Susun",
      "Mingguan",
      "Timeline",
      "Peta",
    ]) {
      await page.getByRole("tab", { name: tabName }).click();
      if (tabName === "Timeline") {
        const showTasks = page.getByLabel("Tampilkan tugas");
        if (!(await showTasks.isChecked())) await showTasks.check();
      }
      await page.waitForTimeout(150);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `horizontal overflow on ${tabName} at 390px`).toBeLessThanOrEqual(0);
    }
  });
});
