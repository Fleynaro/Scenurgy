import { gradePassage } from "./incision/measure";
import { sitePedestrian, type SiteItem } from "../../site/model";
import type { SiteGeometry, SitePoint } from "./stream";
import { excavation, column, type Triangle } from "./cavern-check";

import { openSheet } from "./descent/sheet";
import { separatedRibs } from "./karst-ribs";
import { passageClaims, terminalClaim } from "./karst-claims";

// 52 axial strips × at most 5 independent lanes × (4×8 + 4) faces,
// 80 closing faces, and <1,250 triangles for the retained dry collar.
const maxFaces = 10752;
const radius = sitePedestrian.radius + sitePedestrian.skinMetres + sitePedestrian.lateralMarginM;
const crown = sitePedestrian.height + sitePedestrian.skinMetres;

/** @param points - Current convex fragment in walk coordinates.
 * @param axis - Forward, vertical or transverse.
 * @param bound - Signed clipping plane. @param positive - Keep the positive half.
 * @returns The part not yet excluded from the clearance prism. Triangles
 * with no individual corner inside can still cross a complete walking route. */
export function clip(
  points: readonly SitePoint[],
  axis: 0 | 1 | 2,
  bound: number,
  positive: boolean,
): SitePoint[] {
  const out: SitePoint[] = [];
  let a = points.at(-1);
  if (!a) return out;
  for (const b of points) {
    const floor = a[axis] - bound,
      ceil = b[axis] - bound;
    if (floor * ceil < 0) {
      const t = floor / (floor - ceil);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
    if (positive ? ceil >= 0 : ceil <= 0) out.push(b);
    a = b;
  }
  return out;
}

/** @param faces - Full, already paired local surfaces. @param a - Measured
 * support at the start. @param b - Support at the next turn or grade break.
 * @returns Whether the directed player-height prism is empty. The floor
 * allowance covers 1.7 cm of cross-fall across a transverse turn and
 * Float32 acquisition, not a licence to step over an unmeasured obstruction. */
export function clear(faces: readonly Triangle[], a: SitePoint, b: SitePoint): boolean {
  const dx = b[0] - a[0],
    dz = b[2] - a[2],
    span = Math.hypot(dx, dz);
  if (span === 0) return true;
  const ux = dx / span,
    uz = dz / span,
    grade = (b[1] - a[1]) / span;
  if (Math.abs(grade) > 0.276) return false;
  const minX = Math.min(a[0], b[0]) - radius,
    maxX = Math.max(a[0], b[0]) + radius,
    minZ = Math.min(a[2], b[2]) - radius,
    maxZ = Math.max(a[2], b[2]) + radius;
  const project = (p: SitePoint): SitePoint => {
    const x = p[0] - a[0],
      z = p[2] - a[2],
      u = x * ux + z * uz;
    return [u, p[1] - a[1] - grade * u, z * ux - x * uz];
  };
  for (const tri of faces) {
    const [p, q, r] = tri;
    if (
      Math.max(p[0], q[0], r[0]) < minX ||
      Math.min(p[0], q[0], r[0]) > maxX ||
      Math.max(p[2], q[2], r[2]) < minZ ||
      Math.min(p[2], q[2], r[2]) > maxZ
    )
      continue;
    const local = [project(p), project(q), project(r)];
    if (local.every((t) => t[1] < 0.018) || local.every((t) => t[1] > crown)) continue;
    let poly = clip(clip(local, 0, 0, true), 0, span, false);
    poly = clip(clip(poly, 2, -radius, true), 2, radius, false);
    poly = clip(clip(poly, 1, 0.018, true), 1, crown, false);
    if (poly.length) return false;
  }
  return true;
}

/** @param slots - Actual construction slots from one owner.
 * @returns Leaf paths only when all providers occupy a complete binary
 * tree. Neither the number of ends nor their local names comes from a seed. */
function topology(slots: ReadonlySet<string>) {
  const base = ["approach", "arch", "vault", "floor", "mantle"];
  const queue = ["r"],
    leaves: string[] = [];
  let used = base.length;
  if (!base.every((t) => slots.has(t))) return;
  for (const path of queue) {
    if (queue.length > 9) return;
    const key = "passage:" + path + ":";
    if (!["floor", "vault", "east", "west"].every((t) => slots.has(key + t))) return;
    used += 4;
    if (slots.has(key + "endwall")) {
      leaves.push(path);
      used++;
    } else queue.push(path + "a", path + "b");
  }
  if (leaves.length < 2 || used !== slots.size) return;
  return leaves.sort();
}

/** @param item - Solved dry parcel. @param geometry - Real local writer output.
 * @param profile - Additional geometric proofs on the new, notched edition.
 * @returns An independently measured set of walking branches, or no offer.
 * The verifier gets no builder seed, node records or authored endpoints.
 * It tests the floor under both shoulders and the unbroken interior roof
 * then clips all nearby faces through the full body of every walking span.
 * Native locomotion still needs the displayed survey, not this local probe. */
export function inspectKarst(
  item: SiteItem,
  geometry: SiteGeometry,
  profile?: "eroded/v1" | "incised/v1",
) {
  const stepM = geometry.coverage.cellSize;
  if (
    ![undefined, "eroded/v1", "incised/v1"].includes(profile) ||
    item.form !== "karst:Karst" ||
    item.floors !== 1 ||
    item.bay ||
    item.joint ||
    !(stepM >= 1 && stepM <= 10) ||
    item.width * stepM < 25 ||
    item.depth * stepM < 35 ||
    item.width < 5 ||
    item.depth < 7 ||
    ![item.width, item.depth].every((v) => Number.isInteger(v) && v < 48 && v % 2 === 1)
  )
    return;
  const mesh = excavation(item, geometry, maxFaces);
  if (!mesh || mesh.width < 9 || mesh.depth < 14) return;
  const { width, depth, faces, slots } = mesh,
    leaves = topology(slots);
  const claims = passageClaims(geometry, faces);
  if (!leaves || !claims) return;
  // The sloping banks share the same mesh as the walkable section.
  // Do not let a folded off-axis shoulder pass a centreline-only test.
  if (profile === "incised/v1")
    for (const [slot, tris] of claims)
      if (slot.endsWith(":floor") && !openSheet(tris, false)) return;
  const threshold = -0.16 * depth;
  const step = (depth + threshold - 0.65) / 13;
  const turn = threshold - 2 * step,
    back = threshold - 11 * step;
  const pitch = (1.56 * width) / leaves.length;
  if (pitch < 3.2 - 1e-6) return;
  // Check actual support, not the declared prescription. The two centreline
  // bends are separated from the ribs by a complete unsplit interval.
  const measure = (x: number, z: number, eye: number, inside: boolean): SitePoint | undefined => {
    const { floor, ceiling, top } = column(faces, x, z, eye);
    if (!Number.isFinite(floor) || ceiling - floor < crown) return;
    if (inside && (!Number.isFinite(ceiling) || top - ceiling < 0.3 || floor > -3.6)) return;
    return [x, floor, z];
  };
  const entry: SitePoint = [0, 0, depth],
    gate = measure(0, 0, -2.85, false),
    neck = measure(0, threshold, -2.85, true),
    junction = measure(0, turn, -2.85, true);
  if (!gate || !neck || !junction || gate[1] > -3.5) return;
  const segment = (a: SitePoint, b: SitePoint) => {
    const dx = b[0] - a[0],
      dz = b[2] - a[2],
      length = Math.hypot(dx, dz);
    if (!length) return true;
    if (!clear(faces, a, b)) return false;
    for (let j = 0; j <= 4; j++) {
      const t = j * 0.25,
        expected = a[1] + (b[1] - a[1]) * t;
      for (const sign of [-1, 0, 1]) {
        const x = a[0] + t * dx - (sign * radius * dz) / length,
          z = a[2] + t * dz + (sign * radius * dx) / length;
        const p = measure(x, z, expected + 0.75, z < threshold * 0.5);
        if (!p || Math.abs(p[1] - expected) > 0.018) return false;
      }
    }
    return true;
  };
  if (!segment(entry, gate) || !segment(gate, neck) || !segment(neck, junction)) return;
  const exits = [];
  for (const [i, path] of leaves.entries()) {
    const x = (leaves.length / 2 - i - 0.5) * pitch;
    const bend = measure(x, turn, -2.85, true),
      end = measure(x, back, -2.85, true);
    if (
      !bend ||
      !end ||
      !segment(junction, bend) ||
      !(profile === "incised/v1"
        ? gradePassage(claims, path, bend, step, clip)
        : segment(bend, end)) ||
      !terminalClaim(claims, path, end, step)
    )
      return;
    exits.push({ path, bend, end });
  }
  if (
    profile &&
    (!openSheet(claims.get("arch") ?? [], true) ||
      !openSheet(claims.get("mantle") ?? [], false) ||
      !openSheet(claims.get("approach") ?? [], false) ||
      !separatedRibs(claims, exits, profile === "incised/v1"))
  )
    return;
  return { entry, gate, neck, junction, exits };
}
