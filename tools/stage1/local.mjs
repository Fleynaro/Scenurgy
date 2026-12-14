import { runExactVitestCases } from "../provider-fixtures/builder.ts";
import { localSourceScope, selectLocalProfile } from "./local-profile.ts";

const wire = { schemaVersion: 1, ...localSourceScope };
const selected = selectLocalProfile(process.argv.slice(2));
if (selected === undefined) {
  console.log(
    JSON.stringify({
      ...wire,
      status: "blocked",
      issues: ["Use no arguments or one exact checked-in --profile key."],
    }),
  );
  process.exitCode = 2;
} else {
  const { assertion, profile, reproduce, fixtures } = selected;
  const scope = { ...wire, assertion, profile, reproduce };
  try {
    const run = runExactVitestCases(process.cwd(), fixtures, true);
    const cases = run.cases.map(({ fixture, status, diagnostic }) => ({
      ...fixture,
      status,
      ...(diagnostic !== undefined && { diagnostic }),
    }));
    console.log(
      JSON.stringify(
        {
          ...scope,
          status: run.passed ? "passed" : run.started ? "failed" : "blocked",
          source: run.source,
          environment: { node: run.node, platform: process.platform, arch: process.arch },
          ...(run.testReportSha256 && { testReportSha256: run.testReportSha256 }),
          passedCases: cases.filter(({ status }) => status === "passed").length,
          cases,
          issues: run.issues,
        },
        null,
        2,
      ),
    );
    process.exitCode = run.passed ? 0 : run.started ? 1 : 2;
  } catch {
    console.log(
      JSON.stringify({
        ...scope,
        status: "blocked",
        issues: ["Local checkout or toolchain unavailable."],
      }),
    );
    process.exitCode = 2;
  }
}
