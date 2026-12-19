import { parseLocalId } from "@scenurgy/contracts";
import type { ResolveRequest, XZ } from "../contracts";
import { assetResult, rejection } from "../resolver/assets";
import { accessCourses, type AccessCurve } from "./quay-access-paving";
import { bayKeys, fitSpineBays, parkRestAllowed, readSpineBays, spineBayParams, type SpineBays } from "./park-spine-bays";

export const parkLayout = "park-walk";
export const spineLayout = "park-spine";
export const spineWidths = [2.4, 3.2] as const;
export type SpineWidth = (typeof spineWidths)[number];
const keys = ["ax", "az", "bx", "bz", "cx", "cz", "dx", "dz"] as const;
const grade = 0.23;
const soil = 0.075;

/** @param curve - The two exact public pavement mouths and their normals.
 * @param side - Optional bay on this side of the clear path.
 * @param peak - Rest bay station, away from the joins. @returns Replayable
 * courses with a 1.92 m unobstructed through band and no abrupt kerb step.
 * Lower the aggregate toward the surrounding soil midway. */
export function parkCourses(curve: AccessCurve, side: -1 | 0 | 1, peak: number) {
  const ordered = accessCourses(curve);
  return ordered.map((q, i) => {
    // A proper seat has a level footing. Flatten its three approach
    // courses together; the planner still checks every adjoining slope.
    const t = (side && Math.abs(i - peak) <= 1 ? peak : i) / (ordered.length - 1);
    const s = Math.max(0, 1 - Math.abs(i - peak) / 2.95);
    const mouth = 2.25 * s * s * (3 - 2 * s);
    const widen = (p: XZ, sign: number): XZ => side === sign
      ? { x: p.x + mouth * q.side.x * sign, z: p.z + mouth * q.side.z * sign } : p;
    return {
      ...q,
      y: grade - (grade - soil) * Math.sin(Math.PI * t) ** 2,
      left: widen(q.left, -1),
      right: widen(q.right, 1),
    };
  });
}

/** @param curve - Two opposing authored footways, represented at their native lips.
 * @param width - 2.4 m for a turning walk or 3.2 m for direct wider passage.
 * @param bays - Optional surveyed rest recesses outside the clear band.
 * @returns A full block of signed courses. The centre drains into the
 * surrounding ground, but the public mouths retain the original kerb height. */
export function parkSpineCourses(curve: AccessCurve, width: SpineWidth, bays?: SpineBays) {
  const rows = accessCourses(curve,{stations:24,half:width/2,minimum:30,maximum:68}).map((row,i) => ({
    ...row, y: grade - (grade - soil) * Math.sin(Math.PI * i / 24) ** 2,
  }));
  return bays ? fitSpineBays(rows,bays) : rows;
}

/** @returns Relative geometry settings for the single park lease. */
export function parkParams(at: XZ, curve: AccessCurve, side: -1 | 0 | 1, peak: number) {
  const data = curve.flatMap(p => [p.x - at.x, p.z - at.z]);
  return { layout: parkLayout, side, parkStation: peak,
    ...Object.fromEntries(keys.map((k, i) => [k, data[i] ?? 0])) };
}

/** @param at - Neutral stock pivot. @param curve - Surveyed geometry in
 * world metres. @param width - Chosen access width before page clipping.
 * @param bays - Certified optional seating pad addresses.
 * @returns Reproducible long-route parameters (not borrowed short-path data). */
export function spineParams(at: XZ, curve: AccessCurve, width: SpineWidth, bays?: SpineBays) {
  const data = curve.flatMap(p => [p.x - at.x,p.z - at.z]);
  return {layout:spineLayout, width, ...Object.fromEntries(keys.map((k,i)=>[k,data[i]??0])),
    ...(bays ? spineBayParams(bays) : {})};
}

/** @returns Actual gravel deck and its shallow bearing edge. No artificial
 * landscape dividers, kerb colliders or special vehicle spawn points. */
export function parkPaving(r: ResolveRequest) {
  const ctx = r.context, side = r.params?.side, peak = r.params?.parkStation;
  const spine = r.params?.layout === spineLayout;
  const width = r.params?.width;
  const bays = spine ? readSpineBays(r.params ?? {}) : undefined;
  if (ctx?.region !== "russia" || (ctx.era !== undefined && ctx.era !== "modern") ||
      (ctx.parkPaths ?? 0) <= 0 || ctx.urbanDetail === 0 || r.strictEra === "medieval" ||
      (spine ? (width !== 2.4 && width !== 3.2) || !bays ||
        ((bays.first !== 0 || bays.second !== 0) && !parkRestAllowed(ctx))
        : (side !== -1 && side !== 0 && side !== 1) || (peak !== 5 && peak !== 6 && peak !== 7)) ||
      Object.keys(r.params ?? {}).some(k => k !== "layout" &&
        !(spine ? k === "width" || bayKeys.some(key => key === k) : k === "side" || k === "parkStation") &&
        !keys.some(a => a === k)))
    return rejection(r, "unsupported", "Park walk needs a surveyed public park");
  const coords = keys.map(k => Number(r.params?.[k]));
  if (coords.some((n, i) => typeof r.params?.[keys[i] ?? "ax"] !== "number" ||
      !Number.isFinite(n) || Math.abs(n) > (spine ? 42 : 25)))
    return rejection(r, "unsupported", "Invalid park walk dimensions");
  const curve: AccessCurve = [
    { x: coords[0] ?? 0, z: coords[1] ?? 0 }, { x: coords[2] ?? 0, z: coords[3] ?? 0 },
    { x: coords[4] ?? 0, z: coords[5] ?? 0 }, { x: coords[6] ?? 0, z: coords[7] ?? 0 },
  ];
  const long = spine && (width === 2.4 || width === 3.2);
  const old = !spine && (side === -1 || side === 0 || side === 1) &&
    (peak === 5 || peak === 6 || peak === 7);
  const params = long ? spineParams({x:0,z:0},curve,width,bays)
    : old ? parkParams({x:0,z:0},curve,side,peak) : undefined;
  const sections = long ? parkSpineCourses(curve,width,bays)
    : old ? parkCourses(curve,side,peak) : [];
  if (!params || !sections.length) return rejection(r, "conflict", "A park walk cannot make this bend");
  const p: number[] = [], n: number[] = [], tris: number[] = [];
  for (const [i, q] of sections.entries()) {
    p.push(q.left.x, q.y, q.left.z, q.right.x, q.y, q.right.z,
      q.left.x, q.y, q.left.z, q.left.x, -0.10, q.left.z,
      q.right.x, -0.10, q.right.z, q.right.x, q.y, q.right.z);
    n.push(0, 1, 0, 0, 1, 0, -q.side.x, 0, -q.side.z, -q.side.x, 0, -q.side.z,
      q.side.x, 0, q.side.z, q.side.x, 0, q.side.z);
    if (!i) continue;
    for (const k of [0, 2, 4]) {
      const a = (i - 1) * 6 + k, b = a + 6;
      if (!k) tris.push(a, b, a + 1, a + 1, b, b + 1);
      else tris.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const label = parseLocalId(long ? "park-spine-aggregate" : "park-aggregate", "/paving");
  const weather = 0.2 * (ctx.snow ?? 0) - 0.10 * (ctx.wetness ?? 0);
  const pigment = 0.50 + weather;
  return assetResult(r, "base.public-paving", params, [{
    part: label, material: "park-path", stock: "gravel", color: [pigment, pigment - 0.055, pigment - 0.118],
    roughness: 0.93, metallic: 0, positions: new Float32Array(p), normals: new Float32Array(n),
    indices: new Uint16Array(tris),
    surfaces: [{ part: label, slot: label, firstIndex: 0, indexCount: tris.length }],
  }], 0, {x:0,y:0,z:0});
}
