import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, join, relative, resolve, sep } from "node:path";
import type { readFixtureSource, runBuilderCases } from "./builder";

/** Each existing Studio fixture visits both feasible families; splitting it would silently change the benchmark. */
const cases = {
  chair: { styles: ["windsor", "country-ash"], far: "country-ash" },
  table: { styles: ["banquet", "compact"], far: "compact" },
} as const;
export type VisualProvider = keyof typeof cases;

const views = ["front", "right", "back", "left", "perspective"] as const;
const profile = "chromium-production";

/** @param input Command arguments. @returns Literal provider selection; no snapshot flags, file paths or loose patterns are forwarded. */
export function selectVisualProviders(input: readonly string[]): readonly VisualProvider[] {
  if (input.length === 0) return ["chair", "table"];
  const [flag, value] = input;
  if (input.length === 2 && flag === "--provider" && (value === "chair" || value === "table"))
    return [value];
  throw new RangeError(
    "Use npm run test:visual [-- --provider chair|table]. Both families of the selected provider are captured.",
  );
}

/** @param value Untrusted JSON input. @returns True only for non-array records. */
function record(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** @param value Untrusted JSON collection. @returns A bounded list. */
function rows(value: unknown): value is readonly unknown[] {
  return Array.isArray(value) && value.length <= 64;
}

/**
 * Playwright exit zero alone admits skipped fixtures. Require precisely one successful attempt in
 * the expected project, from each selected real browser file; retries/skips are not review inputs.
 * @param report Playwright's JSON reporter output.
 * @param providers Stable selected fixture IDs.
 * @returns Whether every required independent browser scene actually ran.
 */
export function verifiedCaptureRun(report: unknown, providers: readonly VisualProvider[]): boolean {
  if (
    !record(report) ||
    !rows(report.errors) ||
    report.errors.length !== 0 ||
    !rows(report.suites) ||
    report.suites.length !== providers.length ||
    !record(report.stats) ||
    report.stats.expected !== providers.length ||
    report.stats.skipped !== 0 ||
    report.stats.unexpected !== 0 ||
    report.stats.flaky !== 0
  )
    return false;
  const expected = new Set(providers.map((provider) => provider + ".spec.ts"));
  for (const suite of report.suites) {
    if (
      !record(suite) ||
      typeof suite.file !== "string" ||
      !expected.delete(suite.file) ||
      !rows(suite.specs) ||
      suite.specs.length !== 1
    )
      return false;
    const spec = suite.specs[0];
    if (!record(spec) || spec.ok !== true || !rows(spec.tests) || spec.tests.length !== 1)
      return false;
    const test = spec.tests[0];
    if (
      !record(test) ||
      test.projectName !== profile ||
      test.status !== "expected" ||
      !rows(test.results) ||
      test.results.length !== 1
    )
      return false;
    const attempt = test.results[0];
    if (!record(attempt) || attempt.status !== "passed" || attempt.retry !== 0) return false;
  }
  return providers.length > 0 && expected.size === 0;
}

/** @param path Fixed file in this run. @param maxBytes Upper bound before loading. @returns Bytes of a bounded, regular capture artifact. */
function boundedRead(path: string, maxBytes: number): Buffer {
  const info = statSync(path);
  if (!info.isFile() || info.size <= 0 || info.size > maxBytes)
    throw new RangeError("Missing or oversized artifact: " + basename(path));
  return readFileSync(path);
}

export interface ImageEntry {
  readonly provider: VisualProvider;
  readonly family: string;
  readonly view: string;
  readonly file: string;
  readonly sha256: string;
  readonly width: number;
  readonly height: number;
}

/**
 * Read only named output in Playwright's fresh per-test directories, never a path supplied by a
 * report or a last run. Require every original capture, including far LOD, and record its exact bytes.
 * @param dir Unique output directory for this invocation.
 * @param providers Selected providers whose independent camera/semantic-pick assertions passed.
 * @returns Candidate images; this structural check is not visual plausibility assessment.
 */
export function inspectCaptureImages(
  dir: string,
  providers: readonly VisualProvider[],
): readonly ImageEntry[] {
  const original = new Map<string, string>();
  const root = join(dir, "captures");
  const groups = readdirSync(root, { withFileTypes: true });
  if (groups.length > 16) throw new Error("Too many capture groups.");
  for (const group of groups) {
    if (!group.isDirectory()) continue;
    const images = readdirSync(join(root, group.name), { withFileTypes: true });
    if (images.length > 64) throw new Error("Too many group artifacts.");
    for (const image of images) {
      if (!image.isFile() || !image.name.endsWith(".png")) continue;
      if (original.has(image.name)) throw new Error("Duplicate original image: " + image.name);
      original.set(image.name, join(root, group.name, image.name));
    }
  }
  const results: ImageEntry[] = [];
  for (const provider of providers) {
    const fixture = cases[provider];
    for (const family of fixture.styles) {
      const available: readonly string[] = family === fixture.far ? [...views, "far"] : views;
      for (const view of available) {
        const name = family + "-" + view + ".png",
          path = original.get(name);
        if (!path) throw new Error("Missing original image: " + name);
        const bytes = boundedRead(path, 4 * 1024 * 1024);
        if (
          bytes.length < 33 ||
          bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
          bytes.toString("ascii", 12, 16) !== "IHDR"
        )
          throw new Error("Invalid PNG header: " + name);
        const width = bytes.readUInt32BE(16),
          height = bytes.readUInt32BE(20);
        if (width < 100 || height < 100 || width > 2048 || height > 2048)
          throw new Error("Unexpected viewport dimensions: " + name);
        results.push({
          provider,
          family,
          view,
          file: relative(dir, path).split(sep).join("/"),
          width,
          height,
          sha256: createHash("sha256").update(bytes).digest("hex"),
        });
      }
      if (
        new Set(
          results
            .filter((image) => image.family === family && image.provider === provider)
            .map((image) => image.sha256),
        ).size < 2
      )
        throw new Error("Every camera yielded identical bytes for " + family);
    }
  }
  return results;
}

/**
 * Bind the capture to the fresh build, not just the commit which purportedly produced it.
 * @param root Isolated Vite site root for this run.
 * @returns SHA-256 of a versioned, sorted list of relative paths, lengths and actual byte digests.
 */
export function siteManifestDigest(root: string): string {
  const rows: [string, number, string][] = [];
  const pending = [root];
  let entries = 0,
    bytes = 0;
  while (pending.length) {
    const directory = pending.pop();
    if (directory === undefined) break;
    for (const file of readdirSync(directory, { withFileTypes: true })) {
      if (++entries > 1024) throw new RangeError("Build file limit exceeded.");
      const path = join(directory, file.name);
      if (file.isDirectory()) {
        pending.push(path);
        continue;
      }
      if (!file.isFile()) throw new Error("Non-regular file in the visual build.");
      const contents = boundedRead(path, 16 * 1024 * 1024);
      bytes += contents.length;
      if (bytes > 80 * 1024 * 1024) throw new RangeError("Visual build exceeds its byte budget.");
      rows.push([
        relative(root, path).split(sep).join("/"),
        contents.length,
        createHash("sha256").update(contents).digest("hex"),
      ]);
    }
  }
  if (!rows.length) throw new Error("No built files.");
  rows.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return createHash("sha256")
    .update(JSON.stringify(["scenurgy.visual.site.v1", rows]))
    .digest("hex");
}

/**
 * Render candidate images, never accepted baselines. The session-owned build/output paths let
 * ordinary foundation artifacts survive, and a busy dedicated port fails rather than serving stale JS.
 * @param cwd Repository root of this checkout.
 * @param providers Bounded, registry-backed provider selections.
 * @param geometry Fresh local independent builder result serialized alongside the PNGs for inspection.
 * @param renderSheet Independent PNG decode/content check and passive contact-sheet renderer.
 * @param checkSource Fresh source identity at the end of the capture; a changed checkout cannot label old images.
 * @returns The relative report/gallery locations and number of original images.
 */
export async function captureVisual(
  cwd: string,
  providers: readonly VisualProvider[],
  geometry: ReturnType<typeof runBuilderCases>,
  renderSheet: (dir: string, images: readonly ImageEntry[], label: string) => Promise<void>,
  checkSource: typeof readFixtureSource,
) {
  const root = resolve(cwd, "test-results/visual");
  mkdirSync(root, { recursive: true });
  const dir = mkdtempSync(join(root, "capture-"));
  const env = { ...process.env, CI: "true", NO_COLOR: "1", SCENURGY_VISUAL_RUN: basename(dir) };
  const run = (args: readonly string[], timeout: number) => {
    const child = spawnSync(process.execPath, args, {
      cwd,
      env,
      stdio: ["ignore", "inherit", "inherit"],
      timeout,
    });
    if (child.error || child.status !== 0)
      throw new Error(
        "Capture prerequisite failed in " +
          relative(cwd, dir) +
          ": " +
          (child.error?.message ?? String(child.status)),
      );
  };
  // An earlier project's dist must not render in this candidate's screenshots.
  run(["node_modules/vite/bin/vite.js", "build", "--outDir", join(dir, "site")], 180_000);
  run(
    [
      "node_modules/@playwright/test/cli.js",
      "test",
      "--config",
      "tools/provider-fixtures/visual.config.ts",
      ...providers.map((p) => p + ".spec.ts"),
    ],
    260_000,
  );
  const report: unknown = JSON.parse(
    boundedRead(join(dir, "playwright.json"), 32 * 1024 * 1024).toString("utf8"),
  );
  if (!verifiedCaptureRun(report, providers))
    throw new Error("The requested production browser cases did not all execute exactly once.");
  const images = inspectCaptureImages(dir, providers);
  await renderSheet(dir, images, profile);
  const after = checkSource(cwd);
  if (
    !geometry.passed ||
    after.revision !== geometry.source.revision ||
    after.dependencyLockSha256 !== geometry.source.dependencyLockSha256 ||
    after.dirty !== geometry.source.dirty
  )
    throw new Error("Source changed during capture or independent geometry was not verified.");
  const candidate = {
    schemaVersion: 1,
    status: "review-required",
    profile,
    siteManifestSha256: siteManifestDigest(join(dir, "site")),
    images,
    geometry,
  };
  writeFileSync(join(dir, "candidate.json"), JSON.stringify(candidate, null, 2), { flag: "wx" });
  // Only fixed catalog labels and individually URL-encoded local path segments enter this static
  // contact sheet. Opening it performs no script execution, network read or acceptance action.
  const cards = images.map((i) => {
    const url = i.file.split("/").map(encodeURIComponent).join("/");
    const label = i.provider + " / " + i.family + " / " + i.view;
    return (
      '<figure><a href="' +
      url +
      '"><img alt="' +
      label +
      '" src="' +
      url +
      '"></a><figcaption>' +
      label +
      "</figcaption></figure>"
    );
  });
  writeFileSync(
    join(dir, "index.html"),
    '<!doctype html><html lang="en"><meta charset="utf-8"><title>Provider review candidates</title><style>body{font:16px system-ui;background:#191b20;color:#f6f6f6}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}figure{margin:0}img{width:100%;height:auto}</style><h1>Review required</h1><p><a href="contact-sheet.png">Open the raster contact sheet</a>. Candidate views, not approved baselines. Click an image to inspect its full resolution.</p><main>' +
      cards.join("") +
      "</main></html>",
    { flag: "wx" },
  );
  return { status: candidate.status, images: images.length, directory: relative(cwd, dir) };
}
