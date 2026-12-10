import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

// Execute the same TypeScript oracle as CI via Vitest's existing module loader.
// The test is a real failing assertion for a captured negative result.
const args = process.argv.slice(2);
if (args.length !== 2 || args[0] !== "--report" || !args[1]) {
  console.error("Usage: npm run test:reproduce -- --report PATH");
  process.exitCode = 2;
} else {
  const result = spawnSync(process.execPath, ["node_modules/vitest/vitest.mjs", "run", "tests/integration/reproduce.test.ts"], {
    stdio: "inherit",
    env: { ...process.env, SCENURGY_REPRO_REPORT: resolve(args[1]) },
  });
  if (result.error) console.error(result.error);
  process.exitCode = result.status ?? 2;
}
