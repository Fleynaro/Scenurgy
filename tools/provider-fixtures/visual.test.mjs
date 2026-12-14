import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  inspectCaptureImages,
  selectVisualProviders,
  siteManifestDigest,
  verifiedCaptureRun,
} from "./visual.ts";

const testRun = {
  projectName: "chromium-production",
  status: "expected",
  results: [{ status: "passed", retry: 0 }],
};
const report = (test, file = "chair.spec.ts") => ({
  errors: [],
  stats: { expected: 1, skipped: 0, unexpected: 0, flaky: 0 },
  suites: [{ file, specs: [{ ok: true, tests: [test] }] }],
});

test("candidate capture admits only the selected official project and an executed first attempt", () => {
  assert.equal(verifiedCaptureRun(report(testRun), ["chair"]), true);
  // An otherwise indistinguishable diagnostic profile (e.g. a virtualized input workaround)
  // is not evidence for the official browser profile. Neither are skips and retries.
  for (const wrong of [
    { ...testRun, projectName: "chromium-cloud-diagnostic" },
    { ...testRun, results: [{ status: "passed", retry: 1 }] },
    { ...testRun, results: [{ status: "skipped", retry: 0 }] },
  ]) {
    assert.equal(verifiedCaptureRun(report(wrong), ["chair"]), false);
  }
  assert.equal(verifiedCaptureRun(report(testRun, "table.spec.ts"), ["chair"]), false);
  assert.equal(verifiedCaptureRun(report(testRun), ["chair", "table"]), false);
  assert.equal(verifiedCaptureRun({ ...report(testRun), errors: [{}] }, ["chair"]), false);
});

test("selectors cannot change snapshots, substitute an arbitrary spec, or imply individual variant capture", () => {
  assert.deepEqual(selectVisualProviders(["--provider", "chair"]), ["chair"]);
  for (const args of [["--update-snapshots"], ["--provider", "../x"], ["--case", "ladder-oak"]])
    assert.throws(() => selectVisualProviders(args), RangeError);
});

test("hashes actual isolated production files including names, and rejects missing or invalid camera outputs", () => {
  const dir = mkdtempSync(join(tmpdir(), "scenurgy-visual-control-"));
  try {
    const site = join(dir, "site");
    mkdirSync(site);
    writeFileSync(join(site, "app.js"), "one");
    const before = siteManifestDigest(site);
    writeFileSync(join(site, "app.js"), "two");
    assert.notEqual(siteManifestDigest(site), before);
    writeFileSync(join(site, "app.js"), "one");
    assert.equal(siteManifestDigest(site), before);
    writeFileSync(join(site, "extra.js"), "one");
    assert.notEqual(siteManifestDigest(site), before);
    const group = join(dir, "captures", "chair-production");
    mkdirSync(group, { recursive: true });
    assert.throws(() => inspectCaptureImages(dir, ["chair"]), /Missing original image/);
    writeFileSync(join(group, "windsor-front.png"), "not a PNG");
    assert.throws(() => inspectCaptureImages(dir, ["chair"]), /Invalid PNG header/);
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});
