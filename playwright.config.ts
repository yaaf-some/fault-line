import { defineConfig, devices } from "@playwright/test";

// With BASE_URL set (the live-site check) no local server is started.
const live = process.env.BASE_URL;

export default defineConfig({
  testDir: "tests/acceptance",
  forbidOnly: true,
  retries: 1,
  reporter: process.env.CI ? [["github"], ["line"]] : "line",
  use: { baseURL: live ?? "http://localhost:4173/fault-line/" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: live
    ? undefined
    : { command: "npm run preview", url: "http://localhost:4173/fault-line/" },
});
