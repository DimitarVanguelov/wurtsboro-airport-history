import { defineConfig, devices } from "@playwright/test";

const PORT = 4321;
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
  },
  projects: [
    // Mobile
    {
      name: "mobile-iphone-se-webkit",
      use: {
        ...devices["iPhone SE"],
        browserName: "webkit",
      },
    },
    {
      name: "mobile-iphone-15-webkit",
      use: {
        ...devices["iPhone 15"],
        browserName: "webkit",
      },
    },
    {
      name: "mobile-pixel-7-chromium",
      use: {
        ...devices["Pixel 7"],
        browserName: "chromium",
      },
    },
    // Tablet
    {
      name: "tablet-ipad-portrait-webkit",
      use: {
        ...devices["iPad (gen 7)"],
        browserName: "webkit",
      },
    },
    {
      name: "tablet-ipad-landscape-chromium",
      use: {
        ...devices["iPad (gen 7) landscape"],
        browserName: "chromium",
      },
    },
    // Desktop
    {
      name: "desktop-1440-chromium",
      use: {
        viewport: { width: 1440, height: 900 },
        browserName: "chromium",
      },
    },
    {
      name: "desktop-1440-webkit",
      use: {
        viewport: { width: 1440, height: 900 },
        browserName: "webkit",
      },
    },
    {
      name: "desktop-1440-firefox",
      use: {
        viewport: { width: 1440, height: 900 },
        browserName: "firefox",
      },
    },
  ],
  webServer: {
    command: `bunx astro preview --port ${PORT} --host 127.0.0.1 --ignore-lock`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
