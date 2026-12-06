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
    await expect(page.getByText("Target 16 Okt 2027")).toBeVisible();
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

    // Hand-edit Milestone 1 end date
    await page.getByRole("button", { name: "Ubah milestone" }).first().click();
    const msDialog = page.getByRole("dialog");
    await msDialog.getByLabel("Selesai", { exact: true }).fill("2027-01-25");
    await msDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(msDialog).toBeHidden();

    // Open scenario preview for Maret
    await page.locator("details.planning-options > summary").click();
    await page.getByRole("button", { name: "Skenario Maret" }).click();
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
    await expect(page.getByText("Target 27 Mar 2027")).toBeVisible();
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

    await page.locator("details.planning-options > summary").click();
    await page.getByRole("button", { name: "Skenario Maret" }).click();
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
    await expect(page.getByText("Target 27 Mar 2027")).toBeVisible();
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
      await page.locator("details.planning-options > summary").click();
      await page.getByRole("button", { name: "Peta", exact: true }).click();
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

      await page.locator("details.planning-options > summary").click();
      await page.getByRole("button", { name: "Peta", exact: true }).click();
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
    await page.locator("details.planning-options > summary").click();
    await page.getByRole("button", { name: "Mingguan" }).click();
    await expect(page.getByText(/Minggu 1/)).toHaveCount(0);
    await expect(page.getByText(/Belum ada tugas/)).toBeVisible();

    // 2. Lainnya menu closes on outside click
    const lainnya = page.locator("details.planning-options");
    await lainnya.locator("> summary").click();
    await expect(lainnya).toHaveAttribute("open", "");
    await page.locator("h1").click();
    await expect(lainnya).not.toHaveAttribute("open", "");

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
    await page.getByRole("button", { name: "Jadwal", exact: true }).click();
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
    await detailDialog.getByRole("button", { name: "Buka Rencana" }).click();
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
      const summary = document.querySelector<HTMLElement>(
        "details.planning-options > summary",
      )!;
      summary.click();
      const btn = Array.from(
        document.querySelectorAll<HTMLButtonElement>("details.planning-options button"),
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
});
