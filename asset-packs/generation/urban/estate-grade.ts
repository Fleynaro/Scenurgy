import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Asset, Context, PageInput, ResolveRequest, Surface } from "../contracts";
import { owner } from "../core";
import { assetResult, rejection } from "../resolver/assets";
import type { ApronBox, ApronCuts } from "./estate-apron";
import type { Parcel } from "./frontage";
import { corners, offset, relative } from "./metric";
import type { Slot } from "./pockets";

export const estateGradeLayout = "estate-ground-shoulder";
export const estateGradeRole = ":estate-grade:";
export const estateGradeRise = .23;
export const estateGradeToe = .002;
const widths = [.95, .83] as const;
const excluded = ["industrial", "service"] as const;
const endGap = .18;
const taper = .22;
type Side = -1 | 1;
type V = readonly [number, number, number];

const courseOk = (c: Context) =>
  c.region === "russia" && (c.era === undefined || c.era === "modern") &&
  (c.landUse === undefined || c.landUse === "residential" || c.landUse === "mixed") &&
  (c.urbanDetail ?? 1) >= .74 && (c.wetness ?? 0) <= .40 && (c.snow ?? 0) < .24;

/** @param pad - Existing apron footprint in the estate's signed XZ chart.
 * @param cuts - Existing corner cuts; the exposed diagonal stays unmodified.
 * @param out - The side away from the primary resident walk.
 * @param width - Full run needed to descend to the unmodified adjacent grade.
 * @returns A narrow separate reservation starting exactly at the actual slab
 * edge. Never take the access-side edge, a chamfer or an inside safety area. */
export function estateGradeFootprint(pad: ApronBox, cuts: ApronCuts, out: Side, width: number) {
  const startCut = out === 1 ? cuts[3] : cuts[0];
  const endCut = out === 1 ? cuts[2] : cuts[1];
  const start = -pad.depth / 2 + startCut + endGap;
  const end = pad.depth / 2 - endCut - endGap;
  if (!(end - start >= 1.85)) return;
  const depth = Math.min(5.8, end - start);
  return { x: pad.x + out * (pad.width + width) / 2, z: pad.z + (start + end) / 2, width, depth };
}

/** @param lot - Same real lot hosting an already certified play or social apron.
 * @param input - Authored context and land protections for this revision.
 * @param surface - Actual common grade and native water/relief.
 * @param slots - All retained programme, access, buildings and fixture leases.
 * @returns One optional ground connection, or none. Base pavement, planting,
 * swing sweeps and bike handling are never consumed to make it fit. */
export function estateGradeSlot(lot: Parcel, input: PageInput, surface: Surface, slots: readonly Slot[]): Slot | undefined {
  if (!courseOk(lot.context)) return;
  const find = (role: string) => slots.find(s => s.id === lot.id + role);
  const spine = find(":panel-court:walk");
  const play = find(":reserved-court:play-course");
  const patio = find(":reserved-court:amenity:chat-terrace");
  const pad = play ?? patio, role = play ? "play" : "rest";
  if (!spine || !pad || pad.options[0]?.classId !== "public-paving" ||
      pad.options[0]?.params?.rise !== estateGradeRise) return;
  const params = pad.options[0]?.params;
  const { sw, nw, ne, se } = params ?? {};
  const cuts: ApronCuts | undefined = !play ? [0, 0, 0, 0] :
    typeof sw === "number" && typeof nw === "number" && typeof ne === "number" && typeof se === "number"
      ? [sw, nw, ne, se] : undefined;
  if (!cuts) return;
  const frame = (s: Slot) => ({ ...relative(lot.at, lot.yaw, s.at), width: s.width, depth: s.depth });
  const p = frame(pad), spineX = frame(spine).x;
  const side: Side = p.x > spineX ? 1 : -1;
  if (Math.abs(p.x - spineX) <= spine.width / 2) return;
  const original = surface.groundAt(pad.at), home = owner(lot.at);
  if (!Number.isFinite(original)) return;
  const settled = slots.filter(s => s !== pad).map(frame);
  for (const width of widths) {
    const b = estateGradeFootprint(p, cuts, side, width);
    if (!b || Math.abs(b.x) + b.width / 2 > lot.width / 2 - .22 ||
        Math.abs(b.z) + b.depth / 2 > lot.depth / 2 - .22 ||
        settled.some(s => Math.abs(b.x - s.x) < (b.width + s.width) / 2 + .10 &&
          Math.abs(b.z - s.z) < (b.depth + s.depth) / 2 + .10)) continue;
    const at = offset(lot.at, lot.yaw, b.x, b.z), footprint = corners(at, lot.yaw, b.width, b.depth);
    if (input.protectedLand?.(footprint) || input.landUseOverlap?.(footprint, excluded) ||
        footprint.some(v => { const q = owner(v); return q.x !== home.x || q.z !== home.z; })) continue;
    const runs = Math.ceil(b.depth / .55);
    let approved = true;
    for (let i = 0; i <= runs && approved; i++) for (const across of [-.5, -.25, 0, .25, .5]) {
      const v = offset(at, lot.yaw, across * b.width, (i / runs - .5) * b.depth);
      if (!courseOk(input.contextAt(v)) || surface.waterAt(v) !== undefined || surface.wetDistance(v) < 2 ||
          !(Math.abs(surface.groundAt(v) - original) <= 1e-3) ||
          !(Math.abs(surface.urbanReliefAt?.(v) ?? 0) <= 1e-4) ||
          !(Math.abs(surface.urbanLiftAt?.(v) ?? 0) <= 1e-3)) { approved = false; break; }
    }
    if (approved) return { id: lot.id + estateGradeRole + role, at, y: original, width: b.width, depth: b.depth,
      tightCrop: true, options: [{ classId: "public-paving",
        params: { layout: estateGradeLayout, width: b.width, depth: b.depth, side, role, rise: estateGradeRise } }] };
  }
  return undefined;
}

/** @returns Solid native transition: the load-bearing inclined face plus two
 * short shaped earth ends. The low toe sits 2mm above the surveyed ground
 * to avoid a coplanar render race, without a ledge or an overlay path. */
export function estateGradeGeometry(width: number, depth: number, side: Side, rise: number) {
  const hi = -side * width / 2, lo = side * width / 2, h = depth / 2;
  const a: V = [hi, rise, -h], b: V = [hi, rise, h];
  const c: V = [lo, estateGradeToe, h - taper], d: V = [lo, estateGradeToe, -h + taper];
  const g: V = [hi, -.018, -h], j: V = [hi, -.018, h];
  const td: V = [lo, -.018, -h + taper], tc: V = [lo, -.018, h - taper];
  const positions: number[] = [], normals: number[] = [], indices: number[] = [];
  function quad(points: readonly [V, V, V, V]) {
    const [p, q, r, s] = points, i = positions.length / 3;
    const x = q[0] - p[0], y = q[1] - p[1], z = q[2] - p[2];
    const u = r[0] - p[0], v = r[1] - p[1], w = r[2] - p[2];
    const nx = y * w - z * v, ny = z * u - x * w, nz = x * v - y * u;
    const len = Math.hypot(nx, ny, nz);
    positions.push(...p, ...q, ...r, ...s);
    for (let n = 0; n < 4; n++) normals.push(side * nx / len, side * ny / len, side * nz / len);
    indices.push(...(side === 1 ? [i, i + 1, i + 2, i, i + 2, i + 3] : [i, i + 2, i + 1, i, i + 3, i + 2]));
  }
  quad([a, b, c, d]);
  quad([g, a, d, td]);
  quad([b, j, tc, c]);
  quad([td, d, c, tc]);
  return { positions, normals, indices };
}

/** @param r - Strict finite owner-certified shoulder, never a generic road grade.
 * @returns A bounded bank surface with physical Walker contact, still using
 * the existing public-paving provider; no route, friction or obstacle override. */
export function estateGradePaving(r: ResolveRequest) {
  const { width, depth, side, role, rise } = r.params ?? {};
  if (r.strictEra === "medieval" || !r.context || !courseOk(r.context) ||
      (width !== widths[0] && width !== widths[1]) || typeof depth !== "number" ||
      !Number.isFinite(depth) || depth < 1.85 || depth > 5.8 ||
      (side !== 1 && side !== -1) || (role !== "play" && role !== "rest") || rise !== estateGradeRise ||
      Object.keys(r.params ?? {}).some(k => !["layout", "width", "depth", "side", "role", "rise"].includes(k)))
    return rejection(r, "conflict", "Estate ground transition requires a surveyed dry shoulder");
  const { positions, normals, indices } = estateGradeGeometry(width, depth, side, rise);
  const part = parseLocalId("estate-bearing-shoulder", "/paving");
  const mesh: GalleryMesh = {
    part, material: "estate-compacted-gravel", stock: "gravel",
    color: role === "play" ? [.42, .38, .32] : [.46, .425, .36], metallic: 0, roughness: .97,
    positions: new Float32Array(positions), normals: new Float32Array(normals),
    indices: new Uint16Array(indices),
    surfaces: [{ part, slot: part, firstIndex: 0, indexCount: indices.length }],
  };
  return assetResult(r, "base.public-paving", { layout: estateGradeLayout, width, depth, side, role, rise },
    [mesh], 0, { x: 0, y: 0, z: 0 });
}

/** Keep optional support out of generic fallbacks that might return a flat
 * block or wider strip when a custom catalogue does not know this recipe. */
export function estateGradeStockFits(slot: Slot, asset: Asset) {
  return asset.providerId === "base.public-paving" && asset.params.layout === estateGradeLayout &&
    asset.meshes.length === 1 && asset.meshes[0]?.material === "estate-compacted-gravel" &&
    asset.meshes[0]?.indices.length === 24 && Math.abs(asset.max.y - estateGradeRise) < 1e-5 &&
    Math.abs(asset.min.y + .018) < 1e-5 && Math.abs(asset.max.x - asset.min.x - slot.width) < 1e-5 &&
    Math.abs(asset.max.z - asset.min.z - slot.depth) < 1e-5;
}
