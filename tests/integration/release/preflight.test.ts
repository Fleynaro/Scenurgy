import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { inspectStage1 } from "../../../tools/stage1/preflight";
import type { Blocker } from "../../../tools/stage1/preflight";

// These are placeholder digest strings in isolated tests, never accepted release evidence.
const checkout = { revision: "a".repeat(40), dependencyLockSha256: "b".repeat(64) };
const candidate = { ...checkout, buildSha256: "c".repeat(64) };
const declaration = {
  id: "generation/G24/physical-mobile",
  profile: "named-phone-v1",
  scope: "stage1",
  fixture: "mixed-walk-v1",
  oracle: "thermal-and-route-v1",
  packLockSha256: "d".repeat(64),
  profileSha256: "e".repeat(64),
  kind: "physical-mobile",
};
const observation = {
  ...declaration,
  ...candidate,
  artifactSha256: "f".repeat(64),
  cases: 1,
  verdict: "passed",
};
const scripts = new Set(["test:visual:accept", "test:reproduce", "verify:foundation"]);

/**
 * Keep expected requirements separate from what the external result says it ran. Tests mutate one
 * side at a time: dropping a check, swapping evidence kind and changing a source pin are not synonyms.
 * @param assertions Declared assertion/profile obligations.
 * @param observations Independently supplied reports about those obligations.
 * @returns Actual per-key preflight blockers.
 */
function inspect(
  assertions: readonly unknown[],
  observations: readonly unknown[],
): readonly Blocker[] {
  return inspectStage1({
    checkout,
    scripts,
    blockers: [],
    manifest: { version: 1, candidate, assertions, observations },
  }).blockers;
}

describe("Stage 1 release preflight", () => {
  it("does not equate similarly named gates or a maintainer's acceptance script with a release suite", () => {
    const catalog = { ...declaration, id: "catalog/V02/new-type", kind: "automated" };
    const material = { ...catalog, id: "materials/MAT04/untouched-neighbor" };
    const failures = inspect([catalog, material], []);
    expect(failures).not.toContainEqual({ code: "MissingGate", key: "catalog/V02" });
    expect(failures).toContainEqual({ code: "MissingGate", key: "vision/V02" });
    expect(failures).toContainEqual({ code: "MissingAssertion", key: "vision/V02/two-panes" });
    // Even when MAT04 exists, the sibling coating test cannot take the place of checking the
    // actual new substrate on a fractured face. A missing requirement names its precise key.
    expect(failures).not.toContainEqual({ code: "MissingGate", key: "materials/MAT04" });
    expect(failures).toContainEqual({
      code: "MissingAssertion",
      key: "materials/MAT04/exposed-substrate",
    });
    // A material gate cannot disappear just because a caller chose not to list it.
    expect(failures).toContainEqual({ code: "MissingGate", key: "materials/MAT08" });
    expect(failures).toContainEqual({ code: "MissingSuite", key: "test:visual" });
    expect(failures).toContainEqual({
      code: "MissingObservation",
      key: "catalog/V02/new-type@named-phone-v1",
    });
  });

  it("keeps physical evidence separate from even passing desktop replay and reviewed images", () => {
    const key = declaration.id + "@" + declaration.profile;
    const emulated = { ...declaration, kind: "automated" };
    const failures = inspect([emulated], [{ ...observation, ...emulated }]);
    expect(failures).toContainEqual({ code: "WrongEvidenceKind", key });
    expect(failures).toContainEqual({ code: "MissingAssertion", key: declaration.id });
    const wrongObservation = inspect([declaration], [{ ...observation, kind: "reviewed-visual" }]);
    expect(wrongObservation).toContainEqual({ code: "EvidencePinMismatch", key });
  });

  it("rejects stale reports and every incompatible scope, pack, profile, oracle or fixture pin", () => {
    const key = declaration.id + "@" + declaration.profile;
    for (const wrong of [
      { revision: "0".repeat(40) },
      { dependencyLockSha256: "0".repeat(64) },
      { buildSha256: "0".repeat(64) },
    ]) {
      expect(inspect([declaration], [{ ...observation, ...wrong }])).toContainEqual({
        code: "StaleEvidence",
        key,
      });
    }
    for (const wrong of [
      { packLockSha256: "0".repeat(64) },
      { profileSha256: "0".repeat(64) },
      { scope: "full" },
      { oracle: "desktop-v2" },
      { fixture: "short-route-v2" },
    ]) {
      expect(inspect([declaration], [{ ...observation, ...wrong }])).toContainEqual({
        code: "EvidencePinMismatch",
        key,
      });
    }
    // The profile is part of the key; it is not a cosmetic label on a shared V02/G24 number.
    const wrongProfile = inspect([declaration], [{ ...observation, profile: "another-device" }]);
    expect(wrongProfile).toContainEqual({
      code: "UnexpectedObservation",
      key: declaration.id + "@another-device",
    });
    expect(wrongProfile).toContainEqual({ code: "MissingObservation", key });
  });

  it("does not promote zero cases, duplicates, invalid artifacts or self-certified success", () => {
    const key = declaration.id + "@" + declaration.profile;
    for (const wrong of [
      { cases: 0 },
      { cases: 0.5 },
      { verdict: "skipped" },
      { artifactSha256: "https://not-fetched.invalid/" },
    ]) {
      expect(inspect([declaration], [{ ...observation, ...wrong }])).toContainEqual({
        code: "NoPassingCases",
        key,
      });
    }
    const failures = inspect([declaration, declaration], [observation, observation]);
    expect(failures).toContainEqual({ code: "DuplicateDeclaration", key });
    expect(failures).toContainEqual({ code: "DuplicateObservation", key });
    expect(failures).toContainEqual({ code: "UnauthenticatedObservation", key });
    expect(failures).toContainEqual({ code: "AuthorityUnavailable", key: declaration.id });
  });

  it("rejects malformed or unlimited submissions without allocating a case plan", () => {
    for (const manifest of [
      null,
      {},
      { version: 2, candidate, assertions: [], observations: [] },
      {
        version: 1,
        candidate,
        assertions: Array.from({ length: 4097 }, () => ({})),
        observations: [],
      },
    ]) {
      const report = inspectStage1({ checkout, scripts, blockers: [], manifest });
      expect(report.status).toBe("pending");
      expect(report.declaredAssertionProfiles).toBe(0);
      expect(report.blockers).toContainEqual({ code: "InvalidManifest", key: "manifest" });
    }
    // A syntactically valid manifest aimed at an old commit still cannot describe this checkout.
    expect(
      inspectStage1({
        checkout,
        scripts,
        blockers: [],
        manifest: {
          version: 1,
          candidate: { ...candidate, revision: "stale" },
          assertions: [],
          observations: [],
        },
      }).blockers,
    ).toContainEqual({ code: "CandidateMismatch", key: "manifest/candidate" });
  });
});

const directories: string[] = [];
afterEach(() => {
  for (const dir of directories.splice(0)) rmSync(dir, { recursive: true, force: true });
});

it("runs the actual CLI against a clean candidate without modifying Git, snapshots or the filesystem", () => {
  const tool = resolve("tools/stage1/verify.mjs");
  const dir = mkdtempSync(join(tmpdir(), "stage1-preflight-"));
  directories.push(dir);
  const git = (args: readonly string[]): string =>
    execFileSync(
      "git",
      [
        "-c",
        "core.hooksPath=/dev/null",
        "-c",
        "commit.gpgsign=false",
        "-c",
        "user.name=Test",
        "-c",
        "user.email=fixture@example.invalid",
        ...args,
      ],
      { cwd: dir, encoding: "utf8" },
    ).trim();
  git(["init", "--quiet"]);
  writeFileSync(join(dir, ".nvmrc"), process.versions.node);
  writeFileSync(join(dir, "package-lock.json"), "{}");
  // Any accidental npm invocation would leave a tracked marker. The input is data, never a command.
  const markerScript = "node -e \"require('fs').writeFileSync('baseline.png', 'oops')\"";
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify({ scripts: { "test:visual:accept": markerScript } }),
  );
  writeFileSync(join(dir, "baseline.png"), "original reviewed bytes");
  git(["add", "."]);
  git(["commit", "-qm", "test-only candidate"]);
  const prior = { listing: readdirSync(dir), index: readFileSync(join(dir, ".git/index")) };
  const run = (args: readonly string[]) =>
    spawnSync(process.execPath, ["--experimental-strip-types", tool, ...args], {
      cwd: dir,
      encoding: "utf8",
      timeout: 10_000,
    });
  const absent = run([]);
  expect(absent.status).toBe(1);
  // Use numeric/string comparisons from decoded JSON, not stdout substring matching a command echo.
  const report: unknown = JSON.parse(absent.stdout);
  expect(report).toMatchObject({
    status: "pending",
    checkout: {
      revision: git(["rev-parse", "HEAD"]),
      dependencyLockSha256: createHash("sha256").update("{}").digest("hex"),
    },
  });
  expect(report).toHaveProperty(
    "blockers",
    expect.arrayContaining([{ code: "MissingManifest", key: "manifest" }]),
  );
  expect(absent.stdout).not.toContain("DirtyCheckout");
  expect(run(["--update-snapshots"]).stdout).toContain("InvalidArguments");
  expect(readdirSync(dir)).toEqual(prior.listing);
  expect(readFileSync(join(dir, ".git/index"))).toEqual(prior.index);
  expect(readFileSync(join(dir, "baseline.png"), "utf8")).toBe("original reviewed bytes");

  // Corrupt input is a different reason to stop than an absent file; neither is a zero-case success.
  writeFileSync(join(dir, "bad.json"), "{not JSON");
  expect(run(["--manifest", "bad.json"]).stdout).toContain("InvalidManifestJson");
  expect(run(["--manifest", "bad.json"]).stdout).toContain("DirtyCheckout");
});
