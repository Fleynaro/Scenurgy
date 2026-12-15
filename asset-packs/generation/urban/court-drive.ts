import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { ResolveRequest } from "../contracts";
import { assetResult, rejection } from "../resolver/assets";
import { lawnMap } from "./sward";
import { clearWalk } from "./pockets";

/** @param r - Side strip partitioned out of a registered return.
 * @returns A 3.8 m entrance, traversable pedestrian table, gentle S-bend
 * around two verges and a full-depth 5.6 m × 6.4 m service head. The entire
 * profile meets adjacent door landings without a step in either direction.
 * This is a short reversing court, not a through road or a turning circle. */
export function serviceDrive(r: ResolveRequest) {
  const { width, depth, side, rise, apron } = r.params ?? {};
  if (r.strictEra === "medieval" || r.context?.era === "medieval" ||
    width !== 5.6 || rise !== 0.23 || typeof depth !== "number" || typeof apron !== "number" ||
    !Number.isFinite(depth + apron) || depth < 26 || depth > 45 || apron < 3 || apron > 7 ||
    (side !== 1 && side !== -1) ||
    Object.keys(r.params ?? {}).some((k) => !["layout", "width", "depth", "side", "rise", "apron"].includes(k)))
    return rejection(r, "conflict", "Service court requires a surveyed vehicle crossing");
  const meshes: GalleryMesh[] = [];
  const h = width / 2, back = -depth / 2, end = -back, threshold = end - apron;
  const snow = r.context?.snow ?? 0;
  const deckRise = rise;
  type Batch = { p: number[]; i: number[] };
  const batch = (): Batch => ({ p: [], i: [] });
  const drive = batch(), walk = batch(), green = batch(), head = batch();
  function tile(b: Batch, a: number, z: number, l: number, u: number, left = l, right = u) {
    const i = b.p.length / 3;
    b.p.push(l, deckRise, a, left, deckRise, z, right, deckRise, z, u, deckRise, a);
    b.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  // The last 6.4 m sit directly alongside the footpath from the wing.
  // Widen the last 2 m as a funnel, not a perpendicular dead end line.
  tile(head, back, back + 6.4, -h, h);
  const rows = r.lod === 2 ? 4 : 8;
  for (let i = 0; i < rows; i++) {
    const half = (t: number) => 1.9 - 0.19 * Math.sin(Math.PI * t);
    const x = (t: number) => side * 0.62 * Math.sin(Math.PI * t) ** 2;
    const z = (t: number) => back + 6.4 + (threshold - back - 6.4) * t;
    const t = i / rows, u = (i + 1) / rows;
    const a = z(t), b = z(u);
    const l = i ? x(t) - half(t) : -h + 0.04;
    const v = i ? x(t) + half(t) : h - 0.04;
    tile(drive, a, b, l, v, x(u) - half(u), x(u) + half(u));
    tile(green, a, b, -h, l, -h, x(u) - half(u));
    tile(green, a, b, v, h, x(u) + half(u), h);
  }
  tile(walk, threshold, threshold + clearWalk, -h, h);
  tile(drive, threshold + clearWalk, end, -1.9, 1.9);
  tile(walk, threshold + clearWalk, end, -h, -1.9);
  tile(walk, threshold + clearWalk, end, 1.9, h);
  // Four materials total, independent of curve tessellation. No decals,
  // no grass alpha on the driving surface, no doubled triangles below it.
  function finish(b: Batch, name: string, paint: readonly [number, number, number]) {
    const part = parseLocalId(name, "/paving");
    const uv: number[] = [];
    const normals = new Float32Array(b.p.length);
    for (let i = 0; i < b.p.length; i += 3) {
      normals[i + 1] = 1;
      uv.push(Number(b.p[i]) / 3.2, Number(b.p[i + 2]) / 3.2);
    }
    meshes.push({
      part, material: name,
      ...(b === green ? r.lod === 2 ? {} : { surfaceMap: lawnMap(uv) } :
        { stock: b === walk ? "paving" as const : "asphalt" as const }),
      color: paint, metallic: 0, roughness: 0.9, positions: new Float32Array(b.p), normals,
      indices: new Uint32Array(b.i),
      surfaces: [{ part, slot: part, firstIndex: 0, indexCount: b.i.length }],
    });
  }
  const wet = r.context?.wetness ?? 0;
  const tone = 0.53 + snow * 0.18 - wet * 0.13;
  finish(drive, "service-lane", [tone, tone - 0.01, tone - 0.03]);
  finish(head, "service-bay", [tone - 0.04, tone - 0.05, tone - 0.06]);
  finish(walk, "service-table", [0.63, 0.62, 0.59]);
  finish(green, "service-verge", [0.3 + 0.5 * snow, 0.43 + 0.4 * snow, 0.23 + 0.63 * snow]);
  return assetResult(r, "base.public-paving", {
    layout: "service-drive", width, depth, side, rise, apron,
  }, meshes, 0, { x: 0, y: 0, z: 0 });
}
