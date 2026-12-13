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
/** @param id - Independent assertion ID, bound to the fixed test profile. */
const rowKeyForTest = (id: string): string => id + "@" + declaration.profile;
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

  it("requires an independently identified production discriminator for every goal-driven gate", () => {
    const expected = [
      ["GD01", "chained-goal-closure"],
      ["GD02", "independent-provider-substitution"],
      ["GD03", "novel-scoped-composition"],
      ["GD04", "failed-first-alternative"],
      ["GD05", "cumulative-work-limits"],
      ["GD06", "architecture-review"],
    ];
    const empty = inspect([], []);
    const rows = expected.map(([gate, name]) => ({
      ...declaration,
      id: "goal-driven/" + String(gate) + "/" + String(name),
      kind: gate === "GD06" ? "reviewed-architecture" : "automated",
    }));
    const identified = inspect(rows, []);
    for (const row of rows) {
      const family = row.id.slice(0, row.id.lastIndexOf("/"));
      expect(empty).toContainEqual({ code: "MissingGate", key: family });
      expect(empty).toContainEqual({ code: "MissingAssertion", key: row.id });
      expect(identified).not.toContainEqual({ code: "MissingGate", key: family });
      expect(identified).not.toContainEqual({ code: "MissingAssertion", key: row.id });
      expect(identified).toContainEqual({ code: "MissingObservation", key: rowKeyForTest(row.id) });
    }
    const review = { ...declaration, id: "goal-driven/GD06/architecture-review" };
    for (const kind of ["automated", "reviewed-visual"]) {
      const failures = inspect([{ ...review, kind }], []);
      expect(failures).toContainEqual({ code: "WrongEvidenceKind", key: rowKeyForTest(review.id) });
      expect(failures).toContainEqual({ code: "MissingAssertion", key: review.id });
    }
    // Matching candidate and artifact metadata still cannot authenticate a source review.
    const formal = { ...review, kind: "reviewed-architecture" };
    const untrusted = inspect([formal], [{ ...observation, ...formal }]);
    expect(untrusted).toContainEqual({ code: "AuthorityUnavailable", key: review.id });
    expect(untrusted).toContainEqual({
      code: "UnauthenticatedObservation",
      key: rowKeyForTest(review.id),
    });
  });

  it("requires distinct development and unseen property cohorts without fixing a list of scenes", () => {
    const development = {
      ...declaration,
      kind: "automated",
      id: "goal-driven/GD03/development-properties",
      fixture: "growth-property-inputs-v2",
    };
    const unseen = {
      ...development,
      id: "goal-driven/GD03/unseen-properties",
      fixture: "independently-selected-inputs-v7",
    };
    const missing = inspect([development], [{ ...observation, ...development, cases: 500 }]);
    expect(missing).toContainEqual({ code: "MissingAssertion", key: unseen.id });
    // The same data cannot become an independent challenge by changing profile or row name.
    const recycled = inspect(
      [development, { ...unseen, profile: "other-workers", fixture: development.fixture }],
      [],
    );
    expect(recycled).toContainEqual({
      code: "OverlappingPropertyFixtures",
      key: development.fixture,
    });
    // Different cohorts may reuse the exact same oracle and run under the same profile.
    // The case count is an observation, never an exhaustive list of accepted worlds.
    const checks = inspect(
      [development, unseen],
      [
        { ...observation, ...development, cases: 67 },
        { ...observation, ...unseen, cases: 3 },
      ],
    );
    expect(checks.some((b) => b.code === "OverlappingPropertyFixtures")).toBe(false);
    for (const row of [development, unseen]) {
      expect(checks).not.toContainEqual({ code: "MissingAssertion", key: row.id });
      expect(checks).toContainEqual({
        code: "UnauthenticatedObservation",
        key: rowKeyForTest(row.id),
      });
    }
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
    JSON.stringify({
      scripts: { "test:visual:accept": markerScript, "verify:stage1:local": markerScript },
    }),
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
  expect(report).toHaveProperty("localSourceProfiles", [
    {
      scope: "local-stage1-source",
      releaseAuthority: false,
      assertion: "goal-driven/GD02/independent-provider-substitution",
      profile: "node-single-worker-furnishing-v1",
      reproduce: "npm run verify:stage1:local",
      expectedCases: 3,
    },
    {
      scope: "local-stage1-source",
      releaseAuthority: false,
      assertion: "goal-driven/GD04/failed-first-alternative",
      profile: "node-single-worker-signed-frontage-feedback-v1",
      reproduce:
        "npm run verify:stage1:local -- --profile node-single-worker-signed-frontage-feedback-v1",
      expectedCases: 4,
    },
    {
      scope: "local-stage1-source",
      releaseAuthority: false,
      assertion: "goal-driven/GD03/local-cross-pack-regressions",
      profile: "node-single-worker-cross-pack-composition-v1",
      reproduce:
        "npm run verify:stage1:local -- --profile node-single-worker-cross-pack-composition-v1",
      expectedCases: 5,
    },
    {
      scope: "local-stage1-source",
      releaseAuthority: false,
      assertion: "goal-driven/GD01/local-chained-closure",
      profile: "node-single-worker-chained-native-closure-v1",
      reproduce:
        "npm run verify:stage1:local -- --profile node-single-worker-chained-native-closure-v1",
      expectedCases: 4,
    },
  ]);
  for (const code of [
    "AssertionCatalogIncomplete",
    "ReleaseProfilesNotWired",
    "AuthorityUnavailable",
  ])
    expect(absent.stdout).toContain(code);
  expect(run(["--update-snapshots"]).stdout).toContain("InvalidArguments");
  expect(readdirSync(dir)).toEqual(prior.listing);
  expect(readFileSync(join(dir, ".git/index"))).toEqual(prior.index);
  expect(readFileSync(join(dir, "baseline.png"), "utf8")).toBe("original reviewed bytes");

  // Corrupt input is a different reason to stop than an absent file; neither is a zero-case success.
  writeFileSync(join(dir, "bad.json"), "{not JSON");
  expect(run(["--manifest", "bad.json"]).stdout).toContain("InvalidManifestJson");
  expect(run(["--manifest", "bad.json"]).stdout).toContain("DirtyCheckout");
});
