import { createHash } from "node:crypto";
import { strict as assert } from "node:assert";

export let stats;
export function beginPage() {
  stats = { cache: [], builds: {}, groups: [], raw: {}, visible: {}, links: [] };
}
let serial = 0;
const hash = (v) => createHash("sha256").update(v).digest("hex");
// Neither this probe nor a census record holds a reference to a live mesh.
const fresh = new WeakMap(),
  groups = new WeakMap(),
  positions = new WeakMap();
const count = (table, k) => {
  table[k] = 1 + (table[k] ?? 0);
};
function evidence(lod, a, cost, token) {
  for (const m of a.meshes) {
    assert(!positions.has(m.positions));
    positions.set(m.positions, { token, lod });
  }
  return {
    lod,
    cost,
    min: a.min,
    max: a.max,
    anchor: a.anchor,
    params: hash(JSON.stringify(a.params)),
    vertices: a.meshes.reduce((n, m) => n + m.positions.length / 3, 0),
    maps: a.meshes
      .filter((m) => m.surfaceMap)
      .map(({ surfaceMap: m }) => [m.width, m.height, m.rgba.byteLength, hash(m.rgba)]),
  };
}
globalThis.probe = {
  lru(phase, key, r, bytes, total) {
    const digest = hash(key);
    if (phase === "miss") fresh.set(r, digest);
    stats.cache.push({ phase, digest, kind: r?.classId ?? JSON.parse(key)[1], bytes, total });
  },
  build(p, r) {
    const variant = !!(r.reserveLods && p.variableFootprint);
    count(stats.builds, [p.id, variant ? "union" : "plain", r.lod].join("/"));
  },
  main(r, a, cost) {
    const token = ++serial;
    const set = {
      token,
      digest: fresh.get(r),
      kind: r.classId,
      tier: r.lod,
      projections: [evidence(r.lod, a, cost, token)],
    };
    groups.set(r, set);
    stats.groups.push(set);
  },
  alt(r, lod, a, cost) {
    const set = groups.get(r);
    set.projections.push(evidence(lod, a, cost, set.token));
  },
  final(r, min, max, anchor) {
    Object.assign(groups.get(r), { min, max, anchor });
  },
  emit(raw, visible) {
    const sent = new Set(visible);
    for (const i of visible) count(stats.visible, i.classId);
    for (const i of raw) {
      count(stats.raw, i.classId);
      const refs = i.meshes.map((m) => positions.get(m.positions)).filter(Boolean);
      if (!refs.length) continue;
      assert(refs.every((v) => v.token === refs[0].token && v.lod === refs[0].lod));
      stats.links.push({ ...refs[0], sent: sent.has(i) });
    }
  },
};
