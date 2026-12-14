import { it, expect } from "vitest";
import { defaults } from "@scenurgy/characters-pack";
import { studioStock } from "@scenurgy/characters-pack/studio-authoring";
import gallery from "@scenurgy/characters-pack/gallery";
import { frame } from "../../../asset-packs/characters/human/body/frame";
import type { GalleryModel } from "@scenurgy/asset-sdk";

type Mesh = { positions: ArrayLike<number>; indices: ArrayLike<number> };
type V = readonly [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V): V => {
  const n = Math.hypot(...a);
  return [a[0] / n, a[1] / n, a[2] / n];
};
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

function ring(mesh: Mesh, point: V, tangent: V, select: (off: V) => boolean) {
  const n = unit(tangent),
    x = unit(cross([0, 0, 1], n)),
    z = cross(n, x);
  const xx = [],
    zz = [];
  const { positions: p, indices: f } = mesh;
  for (let i = 0; i < f.length; i++) {
    const a = 3 * f[i]!,
      b = 3 * f[i % 3 === 2 ? i - 2 : i + 1]!;
    const q = sub([p[a]!, p[a + 1]!, p[a + 2]!], point),
      v = sub([p[b]!, p[b + 1]!, p[b + 2]!], point);
    const l = dot(q, n),
      r = dot(v, n);
    if (l > 0 === r > 0) continue;
    const t = l / (l - r),
      off: V = [q[0] + t * (v[0] - q[0]), q[1] + t * (v[1] - q[1]), q[2] + t * (v[2] - q[2])];
    if (!select(off)) continue;
    xx.push(dot(off, x));
    zz.push(dot(off, z));
  }
  if (!xx.length) throw Error("Empty section");
  return [xx, zz].map((s) => Math.round(1000 * (Math.max(...s) - Math.min(...s))));
}
function surface(m: GalleryModel, part: string) {
  for (const mesh of m.meshes) {
    const r = mesh.surfaces?.find((s) => s.part === part);
    if (r)
      return {
        positions: mesh.positions,
        indices: mesh.indices.subarray(r.firstIndex, r.firstIndex + r.indexCount),
      };
    if (!mesh.surfaces && mesh.part === part) return mesh;
  }
  throw Error("Missing " + part);
}
it.each([0, 1] as const)(
  "keeps the source calf volume at both Studio endpoints (%s)",
  async (femininity) => {
    const p = {
      ...defaults,
      asymmetry: 0,
      femininity,
      top: "tank",
      bottom: "shorts",
      shoes: "none",
    } as const;
    const model = await gallery[0]!.build({ ...p, lod: "near" });
    const stock = studioStock(femininity ? "female" : "male", 0);
    const f = frame(p);
    const shin = surface(model, "leftShin");
    // The original and rig have different bind length and stance. Compare
    // fractions between the measured source knee and ankle, not scene Y.
    for (const level of [0.31, 0.42]) {
      const y =
        (f.ankle[1] + ((f.knee[1] - f.ankle[1]) * (level - 0.082)) / (0.515 - 0.082)) / 1000;
      const original = ring(stock, [0, level, 0], [0, 1, 0], (off) => off[0] > 0 && off[0] < 0.27);
      const fitted = ring(shin, [0, y, 0], [0, 1, 0], () => true);
      for (const [axis, target] of original.entries()) {
        expect(
          Math.abs(fitted[axis]! - target),
          "calf axis " + axis + " source y=" + level,
        ).toBeLessThanOrEqual(5);
      }
    }
  },
);
