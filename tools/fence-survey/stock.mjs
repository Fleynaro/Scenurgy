import assert from "node:assert/strict";
import { fixtures } from "@scenurgy/streetscape-pack";
import { furnishingProviders } from "../../asset-packs/generation/resolver/furnishings.ts";
import { bed } from "../../asset-packs/generation/urban/terrace.ts";
import { canonicalHash } from "@scenurgy/contracts";
import { fingerprint } from "./hash.mjs";
const native = fixtures.find((f) => f.id === "fence");
const provider = furnishingProviders.find((p) => p.id === "streetscape.fence");
const bench = {
  deck: 0.65,
  landing: 0,
  edge: 8,
  street: 13,
  width: 12,
  left: 0.25,
  right: 0.99,
  toe: -0.5,
};
let rows = [];
for (const [idx, params] of [
  { survey: "[]", bays: 3, pitch: 2.2, rise: 0, corner: 0, gate: false, pickets: 7 },
  { survey: "[]", bays: 4, pitch: 2.1, rise: 0.21, corner: 30, gate: false, pickets: 9 },
  {
    survey: "[[-3,0,0],[-1,0.27,0],[1,0.05,0.5],[2,0.6,2]]",
    gate: true,
    opening: -64,
    plinth: 0.4,
    pickets: 12,
  },
].entries()) {
  for (const lod of [0, 1, 2]) {
    const demand = {
      id: "sloped" + idx,
      classId: "fence",
      seed: 909 + idx,
      context: { density: [0.2, 0.48, 0.84][idx], cost: 0.76, era: "modern" },
      lod,
      streetside: "local",
      params,
    };
    const r = await provider.build(demand);
    assert(r.asset, JSON.stringify(r.issue));
    const { lod: _, ...settings } = r.asset.params;
    const out = native.mechanical.survey(settings);
    const graded = bed(r.asset.meshes, bench, 0, 6, 0.65, false, 0.125);
    assert(
      graded.some((m, k) => fingerprint(m.positions) !== fingerprint(r.asset.meshes[k].positions)),
    );
    assert(graded.every((m, k) => m.normals === r.asset.meshes[k].normals));
    rows.push({
      idx,
      lod,
      mesh: fingerprint(r),
      graded: fingerprint(graded),
      construction: await canonicalHash(out.construction),
      parts: out.construction.parts.length,
      joints: fingerprint(out.joints),
      surfaces: r.asset.meshes.reduce((s, m) => s + (m.surfaces?.length ?? 1), 0),
    });
  }
}
console.log(JSON.stringify(rows, null, 2));
