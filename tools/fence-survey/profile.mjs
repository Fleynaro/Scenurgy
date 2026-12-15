import { furnishingProviders } from "../../asset-packs/generation/resolver/furnishings.ts";
import { charge } from "../../asset-packs/generation/resolver/cache.ts";
import { fingerprint } from "./hash.mjs";
// Captured misses in chronological request order per completed page. Each
// tuple references one of four exact controls & independent bay parameters.
import cases from "./misses.json";
const provider = furnishingProviders.find((p) => p.id === "streetscape.fence");
const specs = cases.refs.map(([choice, bays, pitch], n) => ({
  id: "replay" + n,
  classId: "fence",
  seed: cases.seed,
  context: cases.context,
  lod: 1,
  streetside: "local",
  params: { ...cases.styles[choice], bays, pitch },
}));
const r = (x) => Number(x.toFixed(3));
let stages = {};
globalThis.benchStep = (name, t) => {
  const row = (stages[name] ??= { ms: 0, count: 0 });
  row.ms += t;
  row.count++;
};
const times = [],
  records = [];
const ms = (x = process.cpuUsage()) => (x.user + x.system) / 1000;
for (let i = -3; i < specs.length; i++) {
  const q = specs[Math.max(0, i)];
  if (i === 0) {
    globalThis.gc();
    stages = {};
  }
  const start = performance.now(),
    old = process.cpuUsage();
  const m = await provider.build(q);
  const cpu = ms(process.cpuUsage(old)),
    wall = performance.now() - start;
  if (!m.asset) throw Error(JSON.stringify(m.issue));
  if (i < 0) continue;
  const sum = fingerprint(m);
  const memory = process.memoryUsage();
  records.push({
    request: i,
    sha: sum,
    logical: charge(m.asset),
    count: m.asset.meshes.length,
    triangles: m.asset.meshes.reduce((n, v) => n + v.indices.length / 3, 0),
  });
  times.push({ cpu: r(cpu), wall: r(wall), heap: memory.heapUsed, rss: memory.rss });
}
const sum = (id) => r(times.reduce((a, b) => a + b[id], 0));
const p = (id, f) => times.map((t) => t[id]).sort((a, b) => a - b)[Math.ceil(times.length * f) - 1];
for (const row of Object.values(stages)) row.ms = r(row.ms);
const stats = {
  duration: sum("wall"),
  cpu: sum("cpu"),
  p50: p("wall", 0.5),
  p95: p("wall", 0.95),
  max: p("wall", 1),
  heap: p("heap", 1),
  rss: p("rss", 1),
  peakRss: process.resourceUsage().maxRSS * 1024,
  inventory: fingerprint(records),
  objects: records.length,
  triangles: records.reduce((n, t) => n + t.triangles, 0),
  logical: records.reduce((n, t) => n + t.logical, 0),
  stages,
};
console.error(stats);
console.log(JSON.stringify({ stats, times, records }, null, 2));
