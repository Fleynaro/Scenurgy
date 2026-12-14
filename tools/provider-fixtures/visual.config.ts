import { resolve } from "node:path";
import { defineConfig } from "@playwright/test";
import ordinary from "../../playwright.config";

// Reuse the actual production Chromium viewport, software GPU and motion settings. A capture-only
// profile must not compare pixels from a different device or silently attach to a running dev server.
const production = ordinary.projects?.find((p) => p.name === "chromium-production");
const run = process.env.SCENURGY_VISUAL_RUN;
if (!production || !run || !/^capture-[A-Za-z0-9]{6}$/.test(run))
  throw new Error("Expected a fresh scoped visual capture run.");
const root = resolve(import.meta.dirname, "../..");
const output = resolve(root, "test-results/visual", run);
const baseURL = "http://127.0.0.1:4287";

export default defineConfig({
  testDir: resolve(root, "tests/browser"),
  testMatch: ["chair.spec.ts", "table.spec.ts"],
  outputDir: resolve(output, "captures"),
  reporter: [["json", { outputFile: resolve(output, "playwright.json") }]],
  timeout: 90_000,
  globalTimeout: 240_000,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  updateSnapshots: "none",
  use: ordinary.use ?? {},
  projects: [{ ...production, use: { ...production.use, baseURL } }],
  webServer: {
    // Only the command-created alphanumeric run directory is interpolated, never a user path.
    // The Vite root is apps/client; the site here is the freshly built private output for this run.
    command:
      "node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4287 --strictPort --outDir ../../test-results/visual/" +
      run +
      "/site",
    cwd: root,
    url: baseURL,
    reuseExistingServer: false,
  },
});
