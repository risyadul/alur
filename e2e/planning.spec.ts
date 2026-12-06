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
});
