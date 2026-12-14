import { spawnSync, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";

/**
 * Execute the same fixture or oracle entry used by CI. Browser reproduction
 * refuses an unknown case, wrong source revision or changed dependency lock.
 */
const args = process.argv.slice(2);
if (args.length !== 2 || args[0] !== "--report" || !args[1]) {
  console.error("Usage: npm run test:reproduce -- --report PATH");
  process.exitCode = 2;
} else {
  try {
    const path = resolve(args[1]);
    const report = JSON.parse(readFileSync(path, "utf8"));
    if (report?.schemaVersion !== 1) throw new Error("Unsupported evidence schema");
    let command;
    let environment = process.env;
    if (report.assertion === "foundation/Q01/echo") {
      // The independent oracle itself must fail for a captured mismatch.
      command = [process.execPath, "node_modules/vitest/vitest.mjs", "run", "tests/integration/telemetry/reproduce.test.ts"];
      environment = { ...process.env, SCENURGY_REPRO_REPORT: path };
    } else if (report.assertion === "foundation/Q01/browser") {
      if (!["chromium-reference", "chromium-production"].includes(report.profile) ||
          report.fixture?.id !== "foundation-browser" ||
          !Number.isInteger(report.fixture.seed) || report.fixture.seed < 0 || report.fixture.seed > 0xffffffff) {
        throw new Error("Unsupported browser fixture/profile/seed");
      }
      const current = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
      const lock = createHash("sha256").update(readFileSync("package-lock.json")).digest("hex");
      if (current !== report.build?.gitRevision || lock !== report.build?.lockSha256) {
        throw new Error("Checkout the captured revision and dependency lock before reproducing");
      }
      if (process.platform !== report.environment?.platform || process.arch !== report.environment?.arch ||
          process.version !== report.environment?.node) {
        throw new Error("Browser profile requires the recorded platform, architecture and Node version");
      }
      const dirty = execFileSync("git", ["status", "--porcelain", "--untracked-files=normal"], { encoding: "utf8" });
      if (dirty.trim()) throw new Error("Use a clean checkout of the recorded revision");
      command = [process.execPath, "node_modules/playwright/cli.js", "test", "--project", report.profile, "--grep", "real browser"];
      // A production browser report needs fresh output from exactly this source.
      const build = spawnSync(process.execPath, ["node_modules/vite/bin/vite.js", "build"], { stdio: "inherit" });
      if (build.status !== 0) throw new Error("Cannot rebuild the recorded fixture");
      environment = { ...process.env, SCENURGY_FIXTURE_SEED: String(report.fixture.seed),
        SCENURGY_REPRO_BROWSER_VERSION: String(report.environment.browser) };
    } else {
      throw new Error("Unsupported fixture assertion");
    }
    const result = spawnSync(command[0], command.slice(1), { stdio: "inherit", env: environment });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 2;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 2;
  }
}
