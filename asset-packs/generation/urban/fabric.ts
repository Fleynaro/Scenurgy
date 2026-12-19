import { dice, pointInPolygon } from "../core";
import type { District, SurveyInput } from "./district";
import type { Area, Surface, VectorMap } from "../contracts";
import { address, interpolate, relative, sweep, occupies } from "./metric";

/** @param map - Bounded corridor inventory. @param zone - Candidate city.
 * @returns Whether the editor already provides this city's service, even
 * if the two controls spanning the whole city lie outside its boundary. */
export function hasService(map: VectorMap, zone: Area) {
  return map.features.some(
    (f) =>
      f.kind === "line" &&
      f.role === "tram" &&
      f.points.some((q, i) => {
        const p = f.points[i - 1];
        return p && occupies(zone.points, sweep(p, q, 0));
      }),
  );
}

/** @param d - Intrinsic district with a single polar coordinate frame.
 * @param input - The same authored sketch, irrespective of camera position.
 * @param surface - Wet setbacks and optional terrain relief.
 * @returns Local street hierarchy and a continuous cross-town alignment.
 *
 * Cells remain durable parcel addresses, not a requirement to pave every
 * edge. A residential superblock omits short secondary through links; the
 * next row still has a way out. Major arteries and interchange sockets are
 * never removed. A diagonally aligned boulevard reuses real intersections,
 * so accesses and right-of-way still refer to the same signed nodes.
 */
export function fabric(d: District, input: SurveyInput, surface: Surface) {
  if (d.pitch < 60 || d.radius < 285 || d.density === 0) return;
  const seed = input.map.seed;
  const local = input.surveyAt?.(d.center);
  const map = local?.map ?? input.map;
  if (hasService(map, d.zone)) return;
  const land = local?.surface ?? surface;
  const rand = (id: string) => dice(seed, address(d.zone.id, "fabric", id));
  const bounds = d.radius / d.pitch;
  // The same source window scores competing diagonals. A strip through
  // water, industrial reserve or a steep hill is not a shortcut. Prefer a
  // line linking several centres of activity over one through empty land.
  const targets = map.features.flatMap((f) => {
    if (f.kind !== "area" || f.role !== "district") return [];
    const a = f.points[0],
      b = f.points[Math.floor(f.points.length / 2)];
    if (!a || !b) return [];
    const p = relative(d.center, d.yaw, interpolate(a, b, 0.5));
    return [{ x: p.x / d.pitch, z: p.z / d.pitch, demand: f.context?.density ?? 0.8 }];
  });
  const next = d.preserveCore ? [-5, 5] : [-3, -1, 1, 3];
  let best = -Infinity,
    step = 0,
    shift = 0;
  for (const dir of [-1, 1])
    for (const k of next) {
      let score = 1.4 * rand(String(dir) + ":" + String(k));
      for (const node of targets) {
        const gap = Math.abs(node.x * dir + k - node.z);
        if (gap < 2) score += (2 - gap) * (node.demand > 0 ? node.demand : -4);
      }
      for (let i = -3; i <= 3; i++) {
        const x = i - (dir * k) / 2;
        const p = d.at(x, x * dir + k);
        if (!pointInPolygon(p, d.zone.points)) continue;
        const wet = land.wetDistance(p);
        score += wet < 24 ? -2 : wet < 115 ? 1.5 : 0.3;
        score -= Math.abs(land.urbanLiftAt?.(p) ?? 0) * 0.3;
      }
      if (score > best) {
        best = score;
        step = dir;
        shift = k;
      }
    }
  const diagonal = best > 0 && bounds >= 4.35 && d.density > 0.55;
  // Adjacent bands favour different through directions. A T-junction
  // pattern is coherent for several blocks, not rolled separately per arm.
  const bands = new Map<string, number>();
  const inner = (i: number, j: number) => Math.abs(i) <= 3 && Math.abs(j) <= 2;
  function link(i: number, j: number, horizontal: boolean) {
    const along = horizontal ? i : j,
      row = horizontal ? j : i;
    if (row % 4 === 0) return 2;
    if (inner(i, j) && inner(i + Number(horizontal), j + Number(!horizontal)))
      return row % 2 === 0 && d.density >= 0.65 ? 2 : 1;
    const bi = Math.floor(i / 4),
      bj = Math.floor(j / 4);
    const id = String(bi) + ":" + String(bj);
    let u = bands.get(id);
    if (u === undefined) {
      u = rand("zone:" + id);
      bands.set(id, u);
    }
    // A whole residential lane can be filtered, but there is always
    // a parallel collector at either end. Only one orientation can lose
    // a segment in any given band, and collectors cannot lose a segment.
    if (
      row % 2 !== 0 &&
      (horizontal ? u < 0.39 : u > 0.61) &&
      (((along + 4) % 4) + 4) % 4 === (u < 0.2 || u > 0.8 ? 1 : 2)
    )
      return 0;
    if (
      diagonal &&
      row % 2 !== 0 &&
      (j === i * step + shift ||
        j + Number(!horizontal) === (i + Number(horizontal)) * step + shift)
    )
      return 0;
    return row % 2 === 0 && d.density >= 0.65 ? 2 : 1;
  }
  return {
    link,
    // The full alignment lets the district admit one continuous wider
    // carriageway before the active observer clips the edge list.
    avenue: diagonal ? { step, shift } : undefined,
    diagonal: (i: number, j: number) => (diagonal && j === i * step + shift ? step : 0),
  };
}
