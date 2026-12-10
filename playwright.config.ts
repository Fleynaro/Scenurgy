import { defineConfig, devices } from "@playwright/test";

const desktopReference = {
  ...devices["Desktop Chrome"],
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
  // CI uses a pinned Chromium software-rendering profile, not a physical GPU.
  launchOptions: { args: ["--enable-unsafe-swiftshader"] },
};

export default defineConfig({
  testDir: "./tests/browser",
  timeout: 90_000,
  workers: 1,
  outputDir: "test-results/browser",
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    contextOptions: { reducedMotion: "reduce" },
  },
  // Exercise both module delivery paths: dev dependencies and production WASM.
  projects: [
    { name: "chromium-reference", use: { ...desktopReference, baseURL: "http://127.0.0.1:5173" } },
    { name: "chromium-production", use: { ...desktopReference, baseURL: "http://127.0.0.1:4173" } },
  ],
  webServer: [
    { command: "npm run dev", url: "http://127.0.0.1:5173", reuseExistingServer: false },
    { command: "npm run preview", url: "http://127.0.0.1:4173", reuseExistingServer: false },
  ],
});
