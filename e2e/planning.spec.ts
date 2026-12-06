import { expect, test, type Page } from "@playwright/test";

export async function clearLocalAlur(page: Page) {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.evaluate(() => {
    window.localStorage.clear();
  });
  await page.reload({ waitUntil: "networkidle" });
}

test.describe("Planning localStorage harness", () => {
  test("runs in localStorage-only mode without Convex or console errors", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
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

    // Lists changed milestones and tasks directly (not hidden) with deltas
    await expect(previewDialog.getByText(/−56 hari/).first()).toBeVisible();
    await expect(
      previewDialog.getByText("Pelaksanaan akad dan walimah"),
    ).toBeVisible();

    // Applying replaces dates and closes preview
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
});
