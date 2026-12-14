import { sitePedestrian, type SiteItem } from "../../../site/model";
import { excavation, column, type Triangle } from "../cavern-check";
import { clear } from "../karst-check";
import { passageClaims } from "../karst-claims";
import type { SiteGeometry, SitePoint } from "../stream";
import { supported } from "../descent/ribbon";
import { openSheet } from "../descent/sheet";
import {
  apron,
  collar,
  throughParcel,
  type ThroughDemand,
  type ThroughEdition,
  twoCourts,
} from "./route";

const half = sitePedestrian.radius + sitePedestrian.skinMetres + sitePedestrian.lateralMarginM;
const crown = sitePedestrian.height + sitePedestrian.skinMetres;

/** @param floor - Real wearing surface triangles between both sills.
 * @param q - Metric constraints, not the producer's path.
 * @returns Sort positions by their measured longitudinal coordinates.
 * A sill ends in two toes; an inner section has two additional vertices
 * defining its level bed. Alternating bends must physically reach both
 * sides of the authorised corridor, not merely carry bend labels. */
function readBends(floor: readonly Triangle[], q: ThroughDemand) {
  const rows = new Map<number, Set<number>>();
  for (const triangle of floor)
    for (const [x, , z] of triangle) {
      let row = rows.get(z);
      if (!row) rows.set(z, (row = new Set()));
      row.add(x);
    }
  const waves = (rows.size - 3) / 4;
  if (!Number.isInteger(waves) || waves < 2 || waves > 4) return;
  const rail: SitePoint[] = [];
  for (const [z, points] of [...rows].sort(([a], [b]) => b - a)) {
    const xs = [...points].sort((a, b) => a - b);
    const end = rail.length === 0 || rail.length === rows.size - 1;
    if (points.size !== (end ? 2 : 4)) return;
    const x = end ? 0 : (Number(xs[1]) + Number(xs[2])) / 2;
    if (!end && Number(xs[2]) - Number(xs[1]) < q.bedMm / 1000) return;
    const previous = rail.at(-1);
    if (previous && Math.abs(x - previous[0]) > ((previous[2] - z) * Math.PI) / 4 + 0.00002) return;
    rail.push([x, -q.fallMm / 1000, z]);
  }
  const side = Math.sign(Number(rail[2]?.[0]));
  if (!side || (q.bank === "west" && side > 0) || (q.bank === "east" && side < 0)) return;
  const bow = q.bowMm / 1000;
  for (let i = 0; i <= waves * 4; i++) {
    const x = Number(rail[i + 1]?.[0]),
      target = side * (-1) ** Math.floor(i / 4);
    if (
      i % 4 === 0
        ? Math.abs(x) > 0.00002
        : i % 4 === 2
          ? Math.abs(x * target - bow) > 0.00002
          : !(x * target > 0 && x * target < bow)
    )
      return;
  }
  return { rail, rows, waves, bank: side > 0 ? ("east" as const) : ("west" as const) };
}

/** Find the shelf from wearing-surface cross-sections, without a seed,
 * builder hint or guessed port. An ordinary equal-pitch bend or a much
 * larger *symmetric* tube is not an alcove. The physical checks below
 * also test the entire walk into the recovered alcove. */
function findBay(rail: readonly SitePoint[], rows: ReadonlyMap<number, Set<number>>) {
  let found;
  for (let i = 1; i < rail.length - 1; i++) {
    const p = rail[i],
      a = rail[i - 1],
      b = rail[i + 1];
    if (!p || !a || !b) return;
    // The first and last rows are the two unchanged sill edges; odd
    // shoulders in the swept rail lie at even indices in the reader.
    if (i % 2 === 0) {
      const bias = Math.abs((a[2] - p[2]) / (a[2] - b[2]) - 0.5);
      if (!(bias >= 0.0649 && bias <= 0.1501)) return;
    }
    if (i % 4 !== 3) continue;
    const set = rows.get(p[2]);
    if (!set) return;
    const [x, y, z] = p;
    const left = x - Math.min(...set),
      right = Math.max(...set) - x;
    const inside = x > 0 ? left : right,
      outside = x > 0 ? right : left;
    if (inside < 4.8 || inside - outside < 1.85 || inside + outside < 7.05) continue;
    if (found) return;
    found = { from: p, to: [x - Math.sign(x) * 2.5, y, z] as SitePoint, inside, outside };
  }
  return found;
}

/** @param item - Resolved dry lease. @param g - Actual local draw and cook.
 * @param q - Versioned provider envelope. @param edition - An opposed
 * approach requires a bed through the entire return court, not just its
 * interior standing position. @returns Either the physical
 * light-to-light path or the first refusal. No route seed, owner-reported
 * polyline or hinted index range participates in this measurement. */
export function inspectThrough(
  item: SiteItem,
  g: SiteGeometry,
  q: ThroughDemand,
  edition?: ThroughEdition,
) {
  const opposed = twoCourts(edition);
  const step = g.coverage.cellSize;
  const parcel = throughParcel(q);
  if (
    item.form !== "through:Passage" ||
    item.floors !== 1 ||
    item.bay ||
    item.joint ||
    !(step >= 1 && step <= 10) ||
    item.width < 5 ||
    item.depth < 9 ||
    ![item.width, item.depth].every((v) => v < 48 && v % 2 === 1) ||
    item.width * step < parcel.widthM ||
    item.depth * step < parcel.depthM
  )
    return { kind: "Refused" as const, reason: "Parcel" };
  const read = excavation(item, g, 8192);
  if (!read) return { kind: "Refused" as const, reason: "Seam" };
  const { faces, depth } = read;
  const groups = passageClaims(g, faces);
  if (!groups || groups.size !== 13 || !groups.has("traverse:vault"))
    return { kind: "Refused" as const, reason: "Claims" };
  const mid = apron / 2,
    run = (2 * depth - apron) / 4;
  for (const side of ["entry", "exit"]) {
    const prefix = side + ":";
    if (!groups.has(prefix + "vault")) return { kind: "Refused" as const, reason: "Claims" };
    const arch = groups.get(prefix + "arch") ?? [];
    if (opposed) {
      // A single old planar lip cannot impersonate a weathered one.
      // Bound every vertex, hence the complete linear interpolation;
      // exterior daylight is not a sparse set of vertical centre rays.
      const direction = side === "entry" ? 1 : -1;
      let projection = 0;
      for (const tri of arch)
        for (const [, y, z] of tri) {
          const edge = direction * (z - mid) - run;
          if (edge < -0.00002 || edge > (1.35 * run) / 16 + 0.00002)
            return { kind: "Refused" as const, reason: "Lip" };
          if (y > 0) projection = Math.max(projection, edge);
        }
      if (projection < 0.08) return { kind: "Refused" as const, reason: "Lip" };
    }
    const reverse = ([x, y, z]: SitePoint): SitePoint => [-x, y, -z];
    if (
      !openSheet(
        side === "entry"
          ? arch
          : arch.map(([a, b, c]): Triangle => [reverse(a), reverse(b), reverse(c)]),
        true,
      )
    )
      return { kind: "Refused" as const, reason: "Arch" };
    for (const part of ["approach:floor", "mantle:floor", "floor"])
      if (!openSheet(groups.get(prefix + part) ?? [], false))
        return { kind: "Refused" as const, reason: prefix + part };
  }
  const floor = groups.get("traverse:floor") ?? [];
  if (!openSheet(floor, false) || !openSheet(groups.get("landing:floor") ?? [], false))
    return { kind: "Refused" as const, reason: "Sheet" };
  const bends = readBends(floor, q);
  if (!bends) return { kind: "Refused" as const, reason: "Bends" };
  const gate = (-4.7 * q.fallMm) / 4940;
  const { rail, waves, bank } = bends;
  if (
    Math.abs(Number(rail[0]?.[2]) - mid - run + collar) > 0.00002 ||
    Math.abs(Number(rail.at(-1)?.[2]) - mid + run - collar) > 0.00002
  )
    return { kind: "Refused" as const, reason: "Sill" };
  const route: SitePoint[] = [
    [0, 0, depth],
    [0, gate, mid + run],
    ...rail,
    [0, gate, mid - run],
    [0, 0, -depth + apron],
    [0, 0, opposed ? -depth : -depth + mid],
  ];
  const bay = edition === "alcove/v1" ? findBay(rail, bends.rows) : undefined;
  if (edition === "alcove/v1" && !bay) return { kind: "Refused" as const, reason: "Alcove" };
  let headroom = Infinity,
    grade = 0;
  for (let leg = 1; leg < route.length + (bay ? 1 : 0); leg++) {
    const spur = leg === route.length;
    const a = spur ? bay?.from : route[leg - 1],
      b = spur ? bay?.to : route[leg];
    if (!a || !b) throw Error("Missing section");
    const dx = b[0] - a[0],
      dz = b[2] - a[2],
      length = Math.hypot(dx, dz);
    grade = Math.max(grade, Math.abs(a[1] - b[1]) / length);
    if ((!spur && dz >= 0) || grade > q.gradePermille / 1000 + 1e-6)
      return { kind: "Refused" as const, reason: "Grade", leg };
    // Clip the full ribbon and upright body slab before sampling. Missing
    // triangles or a cap between adjacent samples cannot pass these tests.
    if (!supported(groups, a, b, q.bedMm / 2000))
      return { kind: "Refused" as const, reason: "Bed", leg };
    if (!clear(faces, a, b)) return { kind: "Refused" as const, reason: "Body", leg };
    const steps = Math.ceil(length / 0.6);
    for (let k = 0; k <= steps; k++)
      for (const d of [-half, 0, half]) {
        const t = k / steps,
          x = a[0] + t * dx + (d * dz) / length,
          z = a[2] + t * dz - (d * dx) / length,
          y = a[1] + t * (b[1] - a[1]);
        const at = column(faces, x, z, y + 0.9);
        const distance = Math.abs(z - mid) - run;
        if (Math.abs(at.floor - y) > 0.008)
          return { kind: "Refused" as const, reason: "Floor", leg };
        if (distance < -0.25 && (!Number.isFinite(at.ceiling) || at.top - at.ceiling < 0.3))
          return { kind: "Refused" as const, reason: "Cover", leg };
        // The common Nature profile can recess a lintel outward by up
        // to 1.35 of its 16 approach metres. Require sky beyond its
        // scaled envelope rather than flattening the original opening.
        if (distance > (1.35 * run) / 16 + 0.0001 && Number.isFinite(at.ceiling))
          return { kind: "Refused" as const, reason: "Sky", leg };
        headroom = Math.min(headroom, at.ceiling - at.floor);
        if (headroom < crown) return { kind: "Refused" as const, reason: "Headroom", leg };
      }
  }
  return { kind: "Measured" as const, route, bank, waves, grade, headroom, ...(bay && { bay }) };
}
