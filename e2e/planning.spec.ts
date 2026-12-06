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
});
