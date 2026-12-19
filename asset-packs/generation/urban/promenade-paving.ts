import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { ResolveRequest } from "../contracts";
import { assetResult, rejection } from "../resolver/assets";
import { lawnMap } from "./sward";

/** A lateral sample of the continuous public easement, in local metres. */
export type PromenadeCourse = { x: number; edge: number; bank: number; lip: number };

type Profile = Readonly<{
  width: number;
  phase: number;
  rise: number;
  rest: boolean;
  start: boolean;
  end: boolean;
  capStart?: boolean;
  capEnd?: boolean;
}>;

/** @param recipe - Certified 10 m section, world-spanning phase and terminal
 * flags. @returns The same physical profile for paving and planted roots.
 * An internal seam keeps its exact established course; only a terminal bends. */
export function promenadeProfile(recipe: Profile): PromenadeCourse[] {
  const { width, phase, rest, rise, start, end, capStart, capEnd } = recipe;
  const front = 5, bevel = rise === 0.04 ? 0.5 : 0;
  const stations: PromenadeCourse[] = [];
  // Sample the same eight intervals even on Far: each crown, seat and
  // wheel support must keep its actual bearing; only fine turf is optional.
  for (let k = 0; k <= 8; k++) {
    const t = k / 8, x = (t - 0.5) * width;
    const angle = phase + t * 1.84;
    const swing = 2.53 + 0.48 * Math.sin(angle);
    // At ±1/4 width the bay leads back to the footway. It widens
    // only towards the planting strip, never towards the traffic lane.
    const pad = rest ? 3.44 + bevel - Math.max(0, Math.abs(x) - width * 0.2) * 0.86 : 0;
    // An isolated corner must not look like a square decal: draw the
    // heel towards the paving in the final few metres. The transition
    // finishes before the nearest tree pit and never clips a through lane.
    const cut = Math.min(start ? k : 8, end ? 8 - k : 8);
    const tip = Math.min(capStart ? k : 8, capEnd ? 8 - k : 8);
    // A dead end returns into a turning bay instead of drawing a
    // square stripe over the meadow. No footprint or shore expansion.
    const nose = tip === 0 ? 1 : tip === 1 ? 0.16 : 0;
    const lip = front - 0.82 * nose;
    const edge = front - Math.max(swing + bevel, pad, tip === 2 ? 3.38 : 0) + 0.86 * nose;
    const bank = cut === 0 ? edge - 1.08 :
      cut === 1 ? -2.92 + 0.16 * Math.cos(angle) : -4.51 + 0.42 * Math.cos(angle);
    stations.push({ x, edge, bank, lip });
  }
  return stations;
}

/** @param r - A bounded interval on a signed street; +Z is the street edge.
 * @returns Disjoint through paving, soil, and a sloping heel. The walk is
 * flush against the sidewalk throughout; no elevated line crosses a gate.
 * Adjacent intervals sample a common wave at their shared edge. */
export function promenadePaving(r: ResolveRequest) {
  const { width, depth, rise, phase, rest, start, end, capStart, capEnd } = r.params ?? {};
  if (Object.keys(r.params ?? {}).some(k => !["layout","width","depth","rise","phase","rest","start","end","capStart","capEnd"].includes(k)) ||
      r.context?.region !== "russia" || (r.context.era !== undefined && r.context.era !== "modern") ||
      r.strictEra === "medieval" || typeof width !== "number" || depth !== 10 || (rise !== 0.23 && rise !== 0.04) ||
      ((capStart !== undefined || capEnd !== undefined) &&
        (rise !== 0.04 || typeof capStart !== "boolean" || typeof capEnd !== "boolean" ||
          (capStart && !start) || (capEnd && !end))) ||
      typeof start !== "boolean" || typeof end !== "boolean" ||
      typeof rest !== "boolean" || typeof phase !== "number" || !Number.isFinite(width + phase) ||
      width < 7.9 || width > 12.00001)
    return rejection(r, "unsupported", "Invalid public tree-walk course");
  const bevel = rise === 0.04 ? 0.5 : 0;
  const stations = promenadeProfile({width,phase,rest,rise,start,end,
    ...(capStart !== undefined && capEnd !== undefined && {capStart,capEnd})});
  const cover = r.context.snow ?? 0;
  const turf = [0.42 + cover * 0.42, 0.52 + cover * 0.355, 0.32 + cover * 0.58] as const;
  const meshes: GalleryMesh[] = [];
  // Build only upward contact sheets. The two beds share a single unary
  // tangent; there is no hidden rectangle of pavers under the meadow.
  for (const green of [false, true]) {
    const p: number[] = [], uv: number[] = [], indices: number[] = [], normals: number[] = [];
    const stride = green || bevel ? 3 : 2;
    for (const [j, s] of stations.entries()) {
      const point = (z: number, y: number, grade = 0) => {
        p.push(s.x, y, z);
        const size = Math.hypot(grade, 1);
        normals.push(0, 1 / size, -grade / size);
        uv.push(s.x / 3.2, z / 3.2);
      };
      if (green) {
        point(s.edge, rise);
        point(s.bank + 0.92, rise);
        point(s.bank, 0, rise / 0.92);
      } else {
        if (bevel) point(s.lip, 0, -rise / bevel);
        point(s.lip - bevel, rise);
        point(s.edge, rise);
      }
      if (!j) continue;
      for (let i = 0; i < stride - 1; i++) {
        const a = (j - 1) * stride + i, b = a + stride;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    // Close both exposed terminal faces down to grade, not every
    // internal joint. Reuse their parent materials and draw buffers.
    for (const sign of [-1, 1]) {
      if (!(sign < 0 ? start : end)) continue;
      const s = stations[sign < 0 ? 0 : 8];
      if (!s) continue;
      const from = green ? s.edge : s.lip - bevel, to = green ? s.bank + 0.92 : s.edge;
      const a = p.length / 3;
      const face = (y: number, z: number) => {
        p.push(s.x, y, z);
        normals.push(sign, 0, 0);
        uv.push(z / 3.2, y / 3.2);
      };
      face(rise, from); face(0, from); face(rise, to); face(0, to);
      const tri = (b: number, c: number, d: number) =>
        indices.push(a + b, a + (sign > 0 ? c : d), a + (sign > 0 ? d : c));
      tri(0, 1, 2); tri(2, 1, 3);
      if (green) {
        face(0, s.bank);
        tri(2, 3, 4);
      } else if (bevel) {
        face(0, s.lip);
        tri(0, 4, 1);
      }
    }
    const part = parseLocalId(green ? "avenue-lawn" : "avenue-walk", "/paving");
    meshes.push({
      part, material: green ? "garden-soil" : "paving",
      ...(green ? (r.lod < 2 ? { surfaceMap: lawnMap(uv) } : {}) : { stock: "paving" as const }),
      color: green ? turf : [0.53, 0.52, 0.48], roughness: green ? 0.97 : 0.87, metallic: 0,
      positions: new Float32Array(p), normals: new Float32Array(normals), indices: new Uint16Array(indices),
      surfaces: [{ part, slot: part, firstIndex: 0, indexCount: indices.length }],
    });
  }
  return assetResult(r, "base.public-paving", { layout: "promenade", width, depth, rise, phase, rest, start, end,
      ...(capStart !== undefined && capEnd !== undefined && { capStart, capEnd }) },
    meshes, 0, { x: 0, y: 0, z: 0 });
}
