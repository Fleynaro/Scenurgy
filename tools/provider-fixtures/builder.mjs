// A thin boundary keeps CLI argument handling and machine-reporter validation under strict TS.
import { caseId, selectBuilderCases } from "./catalog.ts";
import { runBuilderCases } from "./builder.ts";

const request = selectBuilderCases(process.argv.slice(2));
if (request.kind === "invalid") {
  console.error(request.diagnostic);
  process.exitCode = 2;
} else if (request.kind === "list") {
  console.log(
    JSON.stringify(
      request.cases.map((entry) => ({
        id: caseId(entry),
        seeds: entry.seeds,
        probes: entry.probes,
      })),
      null,
      2,
    ),
  );
} else {
  try {
    const report = runBuilderCases(process.cwd(), request.cases);
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.passed ? 0 : 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Builder fixture runner unavailable.");
    process.exitCode = 1;
  }
}
