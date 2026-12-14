import { sitePedestrian, type SiteItem } from "../../../site/model";
import { excavation, column, type Triangle } from "../cavern-check";
import { clear } from "../karst-check";
import { passageClaims } from "../karst-claims";
import type { SiteGeometry, SitePoint } from "../stream";
import { routeDescent, type DescentDemand, type DescentRoute } from "./route";
import { supported } from "./ribbon";
import { openSheet } from "./sheet";

const half = sitePedestrian.radius + sitePedestrian.skinMetres + sitePedestrian.lateralMarginM;
const crown = sitePedestrian.height + sitePedestrian.skinMetres;

/** @param triangles - Actual closed surfaces in the replacement frame.
 * @returns A bounded, XZ-only broad phase for the many crossing probes.
 * Floor selection stays three dimensional: every layer remains visible
 * in a bucket. No sampled height or declared floor enters this index. */
function projection(triangles: readonly Triangle[]) {
  const grid = new Map<number, Triangle[]>();
  // Reject malicious triangles spanning an entire footprint repeatedly
  // before populating a quadratic number of bucket references.
  let left = 262144;
  const bin = (v: number) => Math.floor(v / 1.5);
  for (const tri of triangles) {
    const [a, b, c] = tri;
    const u = bin(Math.min(a[0], b[0], c[0]) - 0.00005),
      v = bin(Math.max(a[0], b[0], c[0]) + 0.00005);
    const lo = bin(Math.min(a[2], b[2], c[2]) - 0.00005),
      hi = bin(Math.max(a[2], b[2], c[2]) + 0.00005);
    left -= (v - u + 1) * (hi - lo + 1);
    if (left < 0) return;
    for (let x = u; x <= v; x++)
      for (let z = lo; z <= hi; z++) {
        const id = 512 * x + z;
        let bucket = grid.get(id);
        if (!bucket) grid.set(id, (bucket = []));
        bucket.push(tri);
      }
  }
  return (x: number, z: number, eye: number) =>
    column(grid.get(512 * bin(x) + bin(z)) ?? [], x, z, eye);
}

export type DescentReading =
  | {
      readonly kind: "Measured";
      readonly route: readonly SitePoint[];
      readonly slab: number;
      readonly side: 1 | -1;
    }
  | {
      readonly kind: "Refused";
      readonly reason:
        | "Parcel"
        | "Seam"
        | "Claims"
        | "Rim"
        | "Aperture"
        | "Rock"
        | "Grade"
        | "Overlap"
        | "Passage"
        | "Headroom"
        | "Floor";
      readonly leg?: number;
    };

/** @param item - Resolved dry owner. @param g - Actual local draw/cook.
 * @param q - Requested mechanics, supplied by the installed reader.
 * @returns Independent physical witness or first exact failed obligation.
 * No sampler, instance seed, producer graph, hinted triangle index or
 * precomputed height is supplied to this reader. */
export function inspectDescent(item: SiteItem, g: SiteGeometry, q: DescentDemand): DescentReading {
  const step = g.coverage.cellSize;
  if (
    item.form !== (q.talus === undefined ? "fold:Sink" : "rift:Sink") ||
    item.floors !== 1 ||
    item.bay ||
    item.joint ||
    !(step >= 1 && step <= 10) ||
    item.width < 5 ||
    item.depth < 7 ||
    ![item.width, item.depth].every((v) => v < 48 && v % 2 === 1)
  )
    return { kind: "Refused", reason: "Parcel" };
  const read = excavation(item, g, 35000, -10.875);
  if (!read) return { kind: "Refused", reason: "Seam" };
  const { depth, faces, slots } = read;
  const groups = passageClaims(g, faces);
  if (
    !groups ||
    ![
      "approach",
      "arch",
      "vault",
      "floor",
      "mantle",
      "lip:floor",
      "lip:vault",
      "descent:3:endwall",
    ].every((part) => slots.has(part))
  )
    return { kind: "Refused", reason: "Claims" };
  // A counted fragment is one genuine addressed solid, never an uncharged
  // proxy. Its entire projection must stay on one side of the free aisle:
  // testing |x| per corner would accept a triangle spanning both banks.
  if (q.talus !== undefined) {
    let remaining = q.talus;
    for (const [name, group] of groups) {
      if (!name.startsWith("talus:")) continue;
      if (!/^talus:\d+:boulder$/.test(name) || --remaining < 0)
        return { kind: "Refused", reason: "Claims" };
      const side = Math.sign(group[0]?.[0][0] ?? 0);
      for (const tri of group)
        for (const point of tri)
          if (side * point[0] < 1.18) return { kind: "Refused", reason: "Passage" };
    }
  }
  const at = projection(faces);
  if (!at) return { kind: "Refused", reason: "Parcel" };
  // Observe the actual bank. Both widths and signs are ambiguous from
  // the exterior alone; a cold reader must see exactly one lower turn.
  const initial = routeDescent(q, 0);
  if (item.width * step < initial.span || item.depth * step < initial.reach)
    return { kind: "Refused", reason: "Parcel" };
  let selected: DescentRoute | undefined;
  for (const bank of ["west", "east"] as const) {
    if (q.bank !== "either" && q.bank !== bank) continue;
    const plan = routeDescent({ ...q, bank }, 0);
    const corner = plan.route[7];
    if (!corner) continue;
    const actual = at(corner[0], corner[2], corner[1] + 0.9);
    if (!Number.isFinite(actual.ceiling) || Math.abs(actual.floor - corner[1]) > 0.008) continue;
    if (selected) return { kind: "Refused", reason: "Overlap" };
    selected = plan;
  }
  if (!selected) return { kind: "Refused", reason: "Grade" };
  const { high, low, side } = selected;
  const entry = at(0, 0, high + 1);
  if (!Number.isFinite(entry.floor) || entry.floor > high + 0.35)
    return { kind: "Refused", reason: "Rim" };
  // Reuse the physical column reader with X as the height axis. Both
  // hits must be on real inside walls. A broad arch inherited from a
  // different grant, or a wall on only one side, cannot satisfy it.
  if (q.throatMm !== undefined) {
    for (const part of ["floor", "approach", "arch", "mantle"])
      if (!openSheet(groups.get(part) ?? [], part === "arch"))
        return { kind: "Refused", reason: "Rim" };
    const level = 1.1 + (high + entry.floor) / 2;
    const vault = groups.get("vault") ?? [];
    const reach = (sign: number) => {
      const rotate = ([x, y, z]: SitePoint): SitePoint => [z, x * sign, y];
      const cut = vault.map(([a, b, c]): Triangle => [rotate(a), rotate(b), rotate(c)]);
      return column(cut, -0.75, level, 0).ceiling;
    };
    const east = reach(1),
      west = reach(-1);
    if (!(east >= half && west >= half && east + west <= q.throatMm / 1000))
      return { kind: "Refused", reason: "Aperture" };
  }
  const route: SitePoint[] = [
    [0, 0, depth],
    [0, entry.floor, 0],
    [0, high, -1.5],
    ...selected.route,
  ];
  let slab = Infinity;
  for (const x of [-half, 0, half])
    for (const z of [-6 - half, -6, -6 + half]) {
      const upper = at(x, z, high + 0.9),
        lower = at(x, z, low + 0.9);
      if (
        Math.abs(upper.floor - high) > 0.008 ||
        Math.abs(lower.floor - low) > 0.008 ||
        !Number.isFinite(lower.ceiling) ||
        upper.floor - lower.ceiling < 0.45
      )
        return { kind: "Refused", reason: "Rock" };
      slab = Math.min(slab, upper.floor - lower.ceiling);
    }
  // Select each layer twice: physical support and optical slot must agree
  // at the very same XZ, even if an upper label was swapped with a lower.
  for (const [index, h] of [
    [0, high],
    [3, low],
  ] as const) {
    const key = "descent:" + String(index) + ":";
    const floor = column(groups.get(key + "floor") ?? [], 0, -6, h + 0.9).floor;
    const roof = column(groups.get(key + "vault") ?? [], 0, -6, h + 0.9).ceiling;
    const actual = at(0, -6, h + 0.9);
    if (Math.abs(actual.floor - floor) > 0.00002 || Math.abs(actual.ceiling - roof) > 0.00002)
      return { kind: "Refused", reason: "Claims" };
  }
  for (let leg = 1; leg < route.length; leg++) {
    const a = route[leg - 1],
      b = route[leg];
    if (!a || !b) throw Error("Broken grade");
    const dx = b[0] - a[0],
      dz = b[2] - a[2],
      distance = Math.hypot(dx, dz);
    const n = Math.ceil(distance / 0.375);
    if (!clear(faces, a, b)) return { kind: "Refused", reason: "Passage", leg };
    if (!supported(groups, a, b, half)) return { kind: "Refused", reason: "Floor", leg };
    for (let k = 0; k <= n; k++)
      for (const shoulder of [-half, 0, half]) {
        const t = k / n,
          y = a[1] + t * (b[1] - a[1]);
        const x = a[0] + dx * t + (shoulder * dz) / distance,
          z = a[2] + dz * t - (shoulder * dx) / distance;
        const actual = at(x, z, y + 0.9);
        if (Math.abs(actual.floor - y) > 0.008) return { kind: "Refused", reason: "Floor", leg };
        if (
          actual.ceiling - actual.floor < crown ||
          (z < -0.8 && (!Number.isFinite(actual.ceiling) || actual.top - actual.ceiling < 0.3))
        )
          return { kind: "Refused", reason: "Headroom", leg };
      }
  }
  return { kind: "Measured", side, slab, route };
}
