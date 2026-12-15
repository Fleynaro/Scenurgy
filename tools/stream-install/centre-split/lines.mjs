/** Correlate V8 PCs with original source lines. Treat ticks as samples, not ms. */
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SourceMap } from "node:module";

const dir = process.argv[2];
const read = (name) => readFileSync(join(dir, name), "utf8");
const json = (name) => JSON.parse(read(name));
const sources = json("worker.mjs.map");
const map = new SourceMap(sources);
const lines = read("worker.mjs").split("\n");
const summary = json("summary.json");
const mapped = (line, col = 0) => {
  const m = map.findEntry(line, col);
  if (!m || m.generatedLine !== line || !m.originalSource) return null;
  const src = m.originalSource.replace(/^\.\.\//, "");
  if (!/^(?:packages|asset-packs|apps|tools)\//.test(src)) return null;
  return src + ":" + (m.originalLine + 1);
};
function incr(by, key, n = 1) {
  by.set(key, (by.get(key) ?? 0) + n);
}
function top(by, n) {
  return [...by.entries()].sort(([a, x], [b, y]) => y - x || a.localeCompare(b)).slice(0, n);
}
function analyse(pages) {
  const all = new Map(),
    locations = new Map(),
    canonical = new Map(),
    frames = new Map();
  let appendEncodeTicks = 0,
    ticks = 0,
    accounted = 0,
    mappedTicks = 0;
  for (const p of pages) {
    const data = json(p.epoch + ".cpuprofile");
    const nodes = new Map(data.nodes.map((row) => [row.id, row]));
    const parent = new Map();
    for (const n of data.nodes) for (const id of n.children ?? []) parent.set(id, n);
    const labels = new Map();
    for (const id of data.samples) {
      ticks++;
      let label = labels.get(id);
      if (!label) {
        const node = nodes.get(id),
          f = node.callFrame;
        const own = f.url.endsWith("/worker.mjs") && mapped(f.lineNumber, f.columnNumber);
        const fn = f.functionName || "(anonymous)";
        label = (own || (f.url.startsWith("node:") ? f.url : "(vm)")) + "#" + fn;
        labels.set(id, label);
        let canon = false;
        for (let x = node; x; x = parent.get(x.id)) {
          const a = x.callFrame;
          if (
            a.url.endsWith("/worker.mjs") &&
            mapped(a.lineNumber, a.columnNumber)?.startsWith(
              "packages/contracts/values/canonical.ts:",
            )
          )
            canon = true;
        }
        labels.set(-id, canon);
      }
      incr(all, label);
      if (labels.get(-id)) {
        incr(canonical, label);
        // Keep final hashing and non-append encoders out of this attribution.
        const leaf = nodes.get(id);
        const encode =
          leaf.callFrame.functionName === "encodeUtf8String" ? parent.get(id) : leaf;
        if (encode?.callFrame.functionName !== "encode") continue;
        const owner = parent.get(encode.id)?.callFrame;
        if (
          owner?.functionName === "append" &&
          mapped(owner.lineNumber, owner.columnNumber)?.startsWith(
            "packages/contracts/values/canonical.ts:",
          )
        )
          appendEncodeTicks++;
      }
    }
    for (const n of data.nodes) {
      const f = n.callFrame;
      accounted += n.hitCount ?? 0;
      if (!f.url.endsWith("/worker.mjs")) continue;
      for (const { line, ticks: count } of n.positionTicks ?? []) {
        const row = lines[line - 1];
        if (!row) continue;
        const file = mapped(line - 1, Math.max(0, row.search(/\S/)));
        if (!file) continue;
        mappedTicks += count;
        incr(locations, file, count);
        if (file.includes("/canonical.ts:")) incr(frames, file, count);
      }
    }
  }
  assert(ticks > 0 && mappedTicks > 0);
  return {
    pages: pages.map((p) => p.page),
    ticks,
    appendEncodeTicks,
    accounted,
    mappedTicks,
    self: top(all, 24),
    sources: top(locations, 22),
    canonicalSelfOrDescendant: top(canonical, 18),
    canonicalLocations: top(frames, 16),
  };
}
const epochs = summary.pages.map((p, i) => ({ epoch: i + 1, page: p.page }));
const load = {};
for (const run of ["A-stock22-proof", "A-cpu22-proof", "A-v8-proof"]) {
  const [from, first, until, last] = read(run + ".load")
    .trim()
    .split("\n");
  const parts = (s) => s.trim().split(/\s+/).slice(1, 9).map(Number);
  const a = parts(first),
    diff = parts(last).map((v, i) => v - a[i]);
  load[run] = {
    from,
    until,
    hostStealPct: Math.round((1e4 * diff[7]) / diff.reduce((s, n) => s + n, 0)) / 100,
  };
}
const report = {
  base: summary.base,
  tree: summary.tree,
  load,
  perPage: epochs.map((p) => analyse([p])),
  warm: analyse(epochs.slice(1)),
};
console.log(JSON.stringify(report, null, 2));
