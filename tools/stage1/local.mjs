import { runExactVitestCases } from "../provider-fixtures/builder.ts";
import { localStage1Profile } from "./local-profile.ts";

const { assertion, profile, reproduce, fixtures } = localStage1Profile;
const scope = {
  schemaVersion: 1,
  scope: "local-stage1-source",
  releaseAuthority: false,
  assertion,
  profile,
  reproduce,
};
if (process.argv.length !== 2) {
  console.log(JSON.stringify({ ...scope, status: "blocked", issues: ["No arguments accepted."] }));
  process.exitCode = 2;
} else {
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
