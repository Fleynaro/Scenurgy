import { parseLocalId } from "@scenurgy/contracts";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { ResolveRequest } from "../contracts";
import { assetResult, rejection } from "../resolver/assets";

export const restLayout = "panel-court-rest";
export const spineWidth = 2.75;
export const restDepth = 2.8;
export const restWidth = 5.7;
const neck = spineWidth / 2;
type Side = -1 | 1;
const clamp = (t: number) => Math.min(1, Math.max(t, 0));

/** @param t - From the exact spine joint to the rounded stop.
 * @param side - A direction opening onto unused yard.
 * @param opening - Initial length constrained by the measured end wall.
 * @returns Paved interval in local metres. The long, soft bend throws
 * seating to one side without choking the accessible throat. */
export function restProfile(t: number, side: Side, opening: number) {
  const leave = clamp((t - opening) / 0.31);
  const bulb = Math.sin(Math.PI * t) * leave * leave * (3 - 2 * leave);
  const inner = neck * (1 - 0.85 * t ** 5);
  const outer = Math.max(0.36, inner + 1.34 * bulb);
  return side === 1 ? [-inner, outer] as const : [-outer, inner] as const;
}

/** @returns A short sweep reached from the native lane, not a replacement
 * for it. Opposite edges have independent curvature. No cover mesh or
 * furniture shadow is baked into the floor; retained soil is actual land. */
export function panelRest(r: ResolveRequest) {
  const { width, depth, rise, side, opening } = r.params ?? {};
  if (r.strictEra === "medieval" || r.context?.region !== "russia" ||
      (r.context.era !== undefined && r.context.era !== "modern") ||
      width !== restWidth || depth !== restDepth || rise !== 0.23 ||
      (side !== -1 && side !== 1) || typeof opening !== "number" ||
      !Number.isFinite(opening) || opening < 0 || opening > 0.7 ||
      Object.keys(r.params ?? {}).some((k) => !["width", "depth", "rise", "side", "opening", "layout"].includes(k)))
    return rejection(r, "conflict", "Panel court rest must meet the approved neighbourhood walk");
  const deck = rise;
  const positions: number[] = [], normals: number[] = [], indices: number[] = [];
  // Same silhouette at each LOD so doors and fixed furniture stay put.
  // Intersections of the two tracks render as a butt joint, not a decal.
  const rows = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    const [a, b] = restProfile(t, side, opening);
    const z = depth * (0.5 - t);
    positions.push(a, rise, z, b, rise, z);
    normals.push(0, 1, 0, 0, 1, 0);
    if (i) indices.push(2 * i - 2, 2 * i - 1, 2 * i,
      2 * i - 1, 2 * i + 1, 2 * i);
    return { a, b, z };
  });
  function seal(a: number, p: number, b: number, q: number) {
    const start = positions.length / 3;
    const dx = b - a, dz = q - p, n = Math.hypot(dx, dz);
    positions.push(a, deck, p, b, deck, q, a, -0.125, p, b, -0.125, q);
    for (let i = 0; i < 4; i++) normals.push(dz / n, 0, -dx / n);
    indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2);
  }
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1], b = rows[i];
    if (!a || !b) continue;
    seal(a.a, a.z, b.a, b.z);
    seal(b.b, b.z, a.b, a.z);
  }
  const end = rows.at(-1);
  if (end) seal(end.a, end.z, end.b, end.z);
  const part = parseLocalId("rest-sweep", "/paving");
  const snow = r.context.snow ?? 0, wet = r.context.wetness ?? 0;
  const tone = 0.52 - 0.1 * wet + 0.16 * snow;
  const mesh: GalleryMesh = {
    part, material: "yard-path", stock: "asphalt",
    color: [tone + 0.032, tone + 0.021, tone],
    roughness: 0.95 - 0.13 * wet, metallic: 0,
    positions: new Float32Array(positions), normals: new Float32Array(normals),
    indices: new Uint16Array(indices),
    surfaces: [{ part, slot: part, firstIndex: 0, indexCount: indices.length }],
  };
  return assetResult(r, "base.public-paving",
    { layout: restLayout, width, depth, rise, side, opening }, [mesh], 0, { x: 0, y: 0, z: 0 });
}
