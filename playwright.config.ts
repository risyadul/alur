import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.PLAYWRIGHT_PORT || 3195);
const BASE_URL = `http://127.0.0.1:${PORT}`;

const localOnlyEnv: Record<string, string> = {};
for (const [key, value] of Object.entries(process.env)) {
  if (value !== undefined) {
    localOnlyEnv[key] = value;
  }
}
// Set explicitly to empty strings so Next.js skips .env/.env.local values and
// the harness stays strictly localStorage-only even when .env.local exists.
localOnlyEnv.NEXT_PUBLIC_CONVEX_URL = "";
localOnlyEnv.CONVEX_DEPLOYMENT = "";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: BASE_URL,
    headless: true,
    locale: "id-ID",
    timezoneId: "Asia/Jakarta",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        headless: true,
      },
    },
    {
      name: "webkit",
      use: {
        ...devices["Desktop Safari"],
        headless: true,
      },
    },
  ],
  webServer: {
    command: `npx next dev -H 127.0.0.1 -p ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 60_000,
    env: localOnlyEnv,
  },
});
