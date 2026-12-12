import { spawnSync, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { BuilderCase } from "./catalog";

/** Exact verdict for one selected case; names or aggregate Vitest success alone cannot yield 'passed'. */
interface CaseResult {
  readonly caseId: string;
  readonly status: "passed" | "failed" | "not-run";
  readonly reproduce: string;
  readonly diagnostic?: string;
}

/** @param value Untrusted runner JSON. @returns True for a record whose fields still need runtime checks. */
function record(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** @param value Untrusted runner collection. @returns Finite list accepted for report inspection. */
function rows(value: unknown): value is readonly unknown[] {
  return Array.isArray(value) && value.length <= 4096;
}

/**
 * A successful runner can skip *all* tests when a title drifts. Join by both actual file and full title;
 * also reject duplicates or unexpected executed cases so output can be used to reproduce the same subset.
 * @param cwd Repository root whose test files were dispatched.
 * @param selected Trusted case declarations selected before dispatch.
 * @param json Untrusted machine reporter output, parsed as data only.
 * @returns Local case verdicts plus run-level errors (including collection/worker failures).
 */
export function readBuilderVerdicts(cwd: string, selected: readonly BuilderCase[], json: unknown) {
  const issues: string[] = [];
  const outputs = new Map<string, { readonly status: unknown; readonly failure: unknown }[]>();
  const expected = new Set(selected.map((c) => resolve(cwd, c.file) + "\u0000" + c.title));
  if (!record(json) || !rows(json.testResults))
    issues.push("Missing or invalid Vitest JSON report.");
  else {
    if (json.success !== true) issues.push("Vitest reported an unsuccessful run.");
    for (const suite of json.testResults) {
      if (!record(suite) || typeof suite.name !== "string" || !rows(suite.assertionResults)) {
        issues.push("Malformed suite report.");
        continue;
      }
      if (suite.status !== "passed")
        issues.push("Suite collection, execution or cleanup failed: " + suite.name);
      for (const result of suite.assertionResults) {
        if (
          !record(result) ||
          typeof result.fullName !== "string" ||
          typeof result.status !== "string"
        ) {
          issues.push("Malformed assertion report.");
          continue;
        }
        const key = suite.name + "\u0000" + result.fullName;
        if (!expected.has(key)) {
          // Siblings filtered by Vitest are normally reported as skipped. A *passing* unexpected
          // sibling indicates selector drift and must never stand in for a missing case.
          if (!["skipped", "pending", "todo"].includes(result.status))
            issues.push("Unexpected executed assertion: " + result.fullName);
          continue;
        }
        const found = outputs.get(key) ?? [];
        found.push({ status: result.status, failure: result.failureMessages });
        outputs.set(key, found);
      }
    }
  }
  const cases: CaseResult[] = selected.map((fixture) => {
    const caseId = fixture.provider + "/" + fixture.name;
    const base = { caseId, reproduce: "npm run test:builder -- --case " + caseId };
    const found = outputs.get(resolve(cwd, fixture.file) + "\u0000" + fixture.title) ?? [];
    const [result] = found;
    if (found.length !== 1 || !result)
      return {
        ...base,
        status: "not-run",
        diagnostic: "Expected exactly one result; got " + String(found.length),
      };
    if (result.status === "passed") return { ...base, status: "passed" };
    if (result.status !== "failed")
      return { ...base, status: "not-run", diagnostic: "Case did not execute." };
    const failure = rows(result.failure)
      ? result.failure.find((x): x is string => typeof x === "string")
      : undefined;
    return {
      ...base,
      status: "failed",
      diagnostic: failure?.slice(0, 1600) ?? "Independent oracle failed.",
    };
  });
  const passed =
    selected.length > 0 && issues.length === 0 && cases.every((c) => c.status === "passed");
  return { passed, cases, issues };
}

/** @param cwd Checkout root. @returns Non-authoritative local source/lock identity and dirty state shared by headless and visual runs. */
export function readFixtureSource(cwd: string) {
  const git = (args: readonly string[]): string =>
    execFileSync("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", ...args], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  return {
    revision: git(["rev-parse", "--verify", "HEAD^{commit}"]),
    dependencyLockSha256: createHash("sha256")
      .update(readFileSync(resolve(cwd, "package-lock.json")))
      .digest("hex"),
    dirty: git(["status", "--porcelain=v1", "--untracked-files=normal"]) !== "",
  };
}

/**
 * Select trusted paths and escaped exact titles, never shell fragments or regexes from the caller.
 * Run the pinned Vitest process with one worker and bounded output/time. This is local headless
 * evidence only; no screenshot baseline, externally signed receipt, or release manifest is written.
 * @param cwd Repository root used by npm.
 * @param selected Validated nonempty catalog selection.
 * @returns Serializable observation for this run, including its source state and reproducible case IDs.
 */
export function runBuilderCases(cwd: string, selected: readonly BuilderCase[]) {
  if (selected.length === 0 || selected.length > 128)
    throw new RangeError("Expected 1–128 fixture cases.");
  const before = readFixtureSource(cwd);
  const escape = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const expression = "^(?:" + selected.map((c) => escape(c.title)).join("|") + ")$";
  const files = [...new Set(selected.map((c) => c.file))];
  const run = spawnSync(
    process.execPath,
    [
      resolve(cwd, "node_modules/vitest/vitest.mjs"),
      "run",
      "--reporter=json",
      "--no-file-parallelism",
      "--maxWorkers=1",
      "--minWorkers=1",
      "--no-update",
      "--no-allowOnly",
      "--no-passWithNoTests",
      "--no-cache",
      "--retry=0",
      "--testTimeout=15000",
      "--hookTimeout=15000",
      "--testNamePattern",
      expression,
      ...files,
    ],
    {
      cwd,
      env: { ...process.env, CI: "true", NO_COLOR: "1" },
      timeout: 120_000,
      maxBuffer: 4 * 1024 * 1024,
      encoding: "utf8",
    },
  );
  let raw: unknown;
  try {
    raw = JSON.parse(run.stdout);
  } catch {
    /* The classifier emits the canonical missing-report failure. */
  }
  const { passed, cases, issues } = readBuilderVerdicts(cwd, selected, raw);
  if (run.error || run.status !== 0)
    issues.push(run.error?.message ?? (run.stderr || "Vitest failed.").slice(0, 1600));
  const after = readFixtureSource(cwd);
  if (
    after.revision !== before.revision ||
    after.dependencyLockSha256 !== before.dependencyLockSha256 ||
    after.dirty !== before.dirty
  )
    issues.push("Checkout identity changed during execution.");
  return {
    schemaVersion: 1,
    scope: "local-headless-builder",
    source: before,
    node: process.versions.node,
    passed: passed && issues.length === 0,
    cases,
    issues,
  };
}
