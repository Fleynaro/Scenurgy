import { renderContactSheet } from "./contact-sheet.ts";
import { builderCases } from "./catalog.ts";
import { readFixtureSource, runBuilderCases } from "./builder.ts";
import { captureVisual, selectVisualProviders } from "./visual.ts";

try {
  const providers = selectVisualProviders(process.argv.slice(2));
  const geometry = runBuilderCases(
    process.cwd(),
    builderCases.filter((c) => providers.includes(c.provider)),
  );
  if (!geometry.passed)
    throw new Error("Independent builder oracles failed: " + JSON.stringify(geometry));
  const candidate = await captureVisual(
    process.cwd(),
    providers,
    geometry,
    renderContactSheet,
    readFixtureSource,
  );
  console.log(JSON.stringify(candidate, null, 2));
  // Capturing reviewable images is a successful action, not a passing visual release gate.
  process.exitCode = 2;
} catch (error) {
  console.error(error instanceof Error ? error.message : "Visual capture failed.");
  process.exitCode = 1;
}
