import { build } from "esbuild";
import fs from "node:fs/promises";
// Passive timers for the narrow miss harness only, never the route check.
function observer(baseline, profile) {
  let count = 0;
  return {
    name: "scope",
    setup(ctx) {
      ctx.onEnd(() => {
        if (count !== 1) throw Error("Expected exactly one canonical writer");
      });
      ctx.onLoad({ filter: /(?:provider|assembly|canonical)\.ts$/ }, async ({ path }) => {
        path = path.replaceAll("\\", "/");
        if (
          !/(?:asset-packs\/streetscape\/construction\/(provider|assembly)|packages\/contracts\/values\/canonical)\.ts$/.test(
            path,
          )
        )
          return;
        if (path.endsWith("/canonical.ts")) count++;
        let contents = await fs.readFile(path, "utf8");
        contents = contents.replaceAll("\r\n", "\n");
        if (baseline && path.endsWith("/canonical.ts")) contents = baseline;
        if (!profile) return { contents, loader: "ts" };
        function wrap(start, end, name) {
          const at = contents.indexOf(start),
            stop = contents.indexOf(end, at + start.length);
          if (at < 0 || stop < 0 || contents.indexOf(start, at + 1) >= 0)
            throw Error("Check source: " + name);
          const startCode = " const started=performance.now(); try { ";
          const endCode =
            " } finally { globalThis.benchStep?.('" + name + "',performance.now()-started); }";
          contents =
            contents.slice(0, at + start.length) +
            startCode +
            contents.slice(at + start.length, stop) +
            endCode +
            contents.slice(stop);
        }
        if (path.endsWith("/canonical.ts"))
          wrap(
            "export function canonicalJson(input: unknown, limits: InputLimits = defaultInputLimits): string {",
            "\n}",
            "canonical",
          );
        if (path.endsWith("/assembly.ts")) {
          wrap("inspect = false): AssetConstruction {", "\n  }", "describe");
          wrap(
            'emit(level: Level, signal: AbortSignal, tier: Tier = "standard") {',
            "\n  }",
            "emit",
          );
        }
        if (path.endsWith("/provider.ts")) wrap("plan(p) {", "\n    }", "plan");
        return { contents, loader: "ts" };
      });
    },
  };
}
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { strict as assert } from "node:assert";

const root = "tools/fence-survey";
const base = "57a06b14cd5a78187db58f99d17c2fdfbbbc011a";
const name = "packages/contracts/values/canonical.ts";
const get = (...args) => execFileSync("git", args, { encoding: "utf8" }).trimEnd();
const original = execFileSync("git", ["show", base + ":" + name], { encoding: "utf8" }).replaceAll(
  "\r\n",
  "\n",
);
const candidate = (await fs.readFile(name, "utf8")).replaceAll("\r\n", "\n");
const sha = (s) => createHash("sha256").update(s).digest("hex");
assert.equal(sha(original), "3285312d2b561f7177b28b1db36e84f005f5ac919eb61d2e2f3200e1452b426a");
assert.equal(sha(candidate), "fe939c1c2b4c62822ca43412d4cd08a1fb0f1ce1beeeca2a68357c7fddd8cf44");
const all = ["verify", "stock", "profile", "near", "route", "timing"];
const tasks = process.argv.slice(2);
if (!tasks.length) tasks.push(...all);
for (const task of tasks) assert(all.includes(task), "Expected " + all.join(", "));
const tmp = await fs.mkdtemp(join(tmpdir(), "fence-survey-"));
console.error("Local evidence directory:", tmp);
await fs.writeFile(
  join(tmp, "build.json"),
  JSON.stringify({
    base,
    head: get("rev-parse", "HEAD"),
    node: process.version,
    platform: process.platform,
    arch: process.arch,
  }),
);
for (const task of tasks) {
  const results = {};
  const sequence =
    task === "timing"
      ? ["B1", "A1", "A2", "B2"]
      : task === "profile"
        ? ["A1", "B1", "B2", "A2"]
        : ["A1", "B1"];
  for (const id of sequence) {
    const baseline = id.startsWith("A");
    const outdir = join(tmp, task, id);
    const flight = task === "timing" || task === "route";
    const job = flight ? "flight" : task;
    await build({
      entryPoints: (flight ? [job, "worker"] : [job]).map((key) => root + "/" + key + ".mjs"),
      platform: "node",
      target: "node22",
      format: "esm",
      bundle: true,
      outdir,
      minify: true,
      outExtension: { ".js": ".mjs" },
      define: {
        "import.meta.env": "{}",
        "process.env.NODE_ENV": '"production"',
        "process.env.CHECK_MESHES": JSON.stringify(task === "route" ? "1" : "0"),
      },
      plugins: [observer(baseline ? original : null, task === "profile")],
      banner: {
        js: 'import{createRequire as __requireNode}from"node:module";const require=__requireNode(import.meta.url);',
      },
    });
    const run = spawnSync(process.execPath, ["--expose-gc", join(outdir, job + ".mjs")], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
    });
    if (run.error) throw run.error;
    const data = run.stdout;
    await fs.writeFile(join(tmp, id + "-" + task + ".json"), data);
    assert.equal(run.status, 0, task + " " + id + " failed");
    results[id] = JSON.parse(data);
    await fs.rm(outdir, { recursive: true });
  }
  check(task, results);
}

// A percentile over four handoffs is only a diagnostic. Return the individual
// samples as well: nearest-rank p95/p99 collapse to the maximum at this size.
function quantiles(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return [0.5, 0.95, 0.99].map((q) => sorted[Math.ceil(q * sorted.length) - 1]);
}
function check(task, results) {
  const parity = (value) => {
    if (task === "profile") return value.records;
    if (task === "near") return value.map(({ elapsedMs, rss, ...row }) => row);
    if (task === "route" || task === "timing")
      return value.windows.map(({ page, bytes, instances, owners, inventory, counts }) => ({
        page,
        bytes,
        instances,
        owners,
        inventory,
        counts,
      }));
    return value;
  };
  const reference = parity(results.A1);
  for (const [tag, v] of Object.entries(results)) {
    assert.deepEqual(parity(v), reference, task + ": inventory changed at " + tag);
    if (task === "near") assert.equal(v.length, 18);
    if (task === "route" || task === "timing") {
      const [first, ...rest] = v.windows;
      assert.equal(rest.length, 4);
      console.log(
        tag,
        "startup wall",
        first.wallMs,
        "handoff wall",
        rest.map((w) => w.wallMs),
        "worker round-trip p50/p95/p99",
        quantiles(rest.flatMap((w) => w.events.map((j) => j.roundTrip))),
        "RSS (bytes) startup/flight/idle",
        first.peakRss,
        v.warm.peak,
        v.idle.rss,
      );
    }
  }
  console.log(task, "matched", sha(JSON.stringify(reference)));
}
