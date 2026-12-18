import type { Pavement } from "./paving";
import { pavedTop } from "./footway";

/** Metres from the clipped mouth to the first painted zebra stripe.
 * Marking and support must share the same origin at either end. */
export const zebraInset = 0.55;

/** A single lowered kerb on a straight retained urban course, not a new
 * network junction. The outside landing remains level full length. */
export type DriveCut = { readonly station: number; readonly side: -1 | 1 };

/** @param road - Existing contact and material source.
 * @param side - Signed bank in the native section, not the owner's frame.
 * @param start - Close the start of the retained walk.
 * @param end - Close the opposite exposed face.
 * @returns True iff this replaces the full sidewalk course on this side.
 * Shoulder, road lanes and visual wear continue to use their own geometry. */
export function droppedCrossings(road: Pavement, side: DriveCut["side"], start: boolean, end: boolean) {
  const { cuts, skin, p, path, section, refuge } = road;
  const w = side < 0 ? p.walkLeft : p.walkRight;
  // Vehicle accesses are explicitly surveyed on one bank. A pedestrian
  // crossing has two opposed cuts and is eligible on the same level
  // courses as the traffic planner. Never infer it from visible paint.
  const eligible = !path.rise && !path.bend && !path.bank && w >= 1.25 && p.curb === 0.15;
  const zebra = road.footway && eligible ? p.crossing : 0;
  if (!cuts?.length && !zebra && !refuge) return false;
  const centres = (cuts ?? []).filter((c) => c.side === side)
    .map((c) => c.station).sort((a, b) => a - b);
  if (!centres.length && !zebra && !refuge) return false;
  if (!eligible) throw new RangeError("Drive crossing needs a straight level urban footway");
  const tag = side < 0 ? "left" : "right";
  const name = road.id + "." + tag;
  // 3.8 m clear carriageway. Two splayed cheeks fall to road level;
  // the perimeter edge stays 15 cm high and meets the entire driveway.
  const half = 1.9, feather = 1.25;
  const edge = section.half * side;
  const outside = edge + side * w;
  const points: [number, number][] = [[0, p.curb]];
  // The shortest admitted arm has only 0.45 m left beyond the zebra.
  // Keep its cut inside the arm, leaving both socket cross-sections full
  // height, including the sign fixed on the outer 18 cm landing.
  const cheek = 0.41;
  let last = 0;
  if(refuge){
    if(centres.length||zebra)throw new RangeError("Refuge ramp has a conflicting crossing");
    const [a,b]=refuge.crossing;
    points.push([a-cheek,p.curb],[a,0],[b,0],[b+cheek,p.curb]);
    last=b+cheek;
  }
  if (zebra & 1) {
    last = zebraInset + p.crossDepth + cheek;
    points.push([zebraInset - cheek, p.curb], [zebraInset, 0],
      [zebraInset + p.crossDepth, 0], [last, p.curb]);
  }
  const limit = zebra & 2 ? path.length - zebraInset - p.crossDepth - cheek : path.length;
  for (const s of centres) {
    const a = s - half - feather, b = s + half + feather;
    if (!Number.isFinite(s) || a <= last || b >= limit)
      throw new RangeError("Drive crossing would sever a neighbouring street socket");
    points.push([a, p.curb], [s - half, 0], [s + half, 0], [b, p.curb]);
    last = b;
  }
  if (zebra & 2) {
    const station = path.length - zebraInset;
    points.push([limit, p.curb], [station - p.crossDepth, 0],
      [station, 0], [station + cheek, p.curb]);
  }
  points.push([path.length, p.curb]);
  // The owner's terrain post-fit evaluates each real vertex. Preserve the
  // road-side grade knots in a long driveway-bearing course; a single
  // chord from terminal to kerb cut would bridge hills and hollows.
  if (road.footway?.postfit) {
    const survey = points.slice();
    points.length = 0;
    let station = road.step;
    for (const [s, h] of survey) {
      const prev = points.at(-1);
      while (prev && station < s - 1e-4) {
        if (station > prev[0] + 1e-4)
          points.push([station, prev[1] + (h - prev[1]) * (station - prev[0]) / (s - prev[0])]);
        station += road.step;
      }
      points.push([s, h]);
    }
  }
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1], next = points[i];
    if (!prev || !next) continue;
    const [a, low] = prev, [b, high] = next;
    const x0 = Math.min(edge, outside), x1 = Math.max(edge, outside);
    const A = road.point(a, x0, side < 0 ? p.curb : low);
    const B = road.point(b, x0, side < 0 ? p.curb : high);
    const C = road.point(b, x1, side < 0 ? high : p.curb);
    const D = road.point(a, x1, side < 0 ? low : p.curb);
    const a0 = road.point(a, x0), a1 = road.point(a, x1);
    const b0 = road.point(b, x0), b1 = road.point(b, x1);
    // At a splayed cheek exactly one triangle remains. Suppress a
    // collapsed triangle before submitting the collision shell.
    const left = name + (side < 0 ? ".fascia" : ".kerb");
    const right = name + (side < 0 ? ".kerb" : ".fascia");
    if (side < 0 || high) skin.tri(left, "kerb", a0, b0, B, true);
    if (side < 0 || low) skin.tri(left, "kerb", a0, B, A, true);
    if (side > 0 || low) skin.tri(right, "kerb", a1, D, C, true);
    if (side > 0 || high) skin.tri(right, "kerb", a1, C, b1, true);
    if (start && i === 1) skin.quad(name + ".endcap.start", "kerb", a0, A, D, a1, true);
    if (end && i === points.length - 1) skin.quad(name + ".endcap.end", "kerb", b0, b1, C, B, true);
    const level = low === p.curb && high === p.curb;
    if (road.footway && level) {
      skin.contactQuad(A, B, C, D);
      if (side < 0) pavedTop(skin, name + ".sidewalk", road.footway, D, A, B, C);
      else pavedTop(skin, name + ".sidewalk", road.footway, B, C, D, A);
      continue;
    }
    const pedestrian = (zebra & 1 && a < zebraInset + p.crossDepth + cheek) ||
      (zebra & 2 && b > limit) || (refuge && a<refuge.crossing[1]+cheek && b>refuge.crossing[0]-cheek);
    const surface = level ? ".sidewalk" : pedestrian ? ".zebra-ramp" : ".drive-ramp";
    skin.quad(name + surface, "walk", A, B, C, D, true);
    if (skin.lod < 2 && level) {
      const margin = side < 0 ? x1 - 0.12 : x0;
      road.ribbon(tag + ".edging", "kerb", a, b, margin, margin + 0.12, p.curb + 0.002);
      if (!skin.lod)
        for (let k = Math.ceil(a / p.walkPitch); k * p.walkPitch < b; k++) {
          const pos = k * p.walkPitch;
          if (pos > a + 0.009 && pos < b - 0.009)
            road.ribbon(tag + ".joint." + String(k), "joint", pos - 0.009, pos + 0.009, x0, x1,
              p.curb + 0.004);
        }
    }
  }
  return true;
}
