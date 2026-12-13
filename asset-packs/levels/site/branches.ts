import { sitePedestrian, type SiteGeometry } from "@scenurgy/settlement-pack";
import type { Vec3 } from "@scenurgy/contracts";
import { cut, point, radius, tolerance } from "./readback";

type Fan = { at: Vec3; rim: Vec3[] };
type Strip = { from: number; to: number; region: number };

/** @param mesh - A single, fully indexed owner at the actual transferred precision.
 * @param pattern - Exact set of named floor slots for this receiver.
 * @returns Physical module centres and perimeters from the existing fan geometry.
 * Never consult the authoring graph when checking which sockets actually survived. */
export function fans(mesh: SiteGeometry, pattern = /^cell\.(rear|arm\d+)\.floor\.deck$/u) {
  const found = new Map<string, Fan>();
  for (const batch of mesh.batches)
    for (const part of batch.parts) {
      const id = pattern.exec(part.part)?.[1];
      if (!id) continue;
      for (let i = part.firstFace * 3; i < (part.firstFace + part.faceCount) * 3; i += 3) {
        const pivot = point(batch, i),
          a = point(batch, i + 1),
          b = point(batch, i + 2);
        const fan = found.get(id) ?? { at: pivot, rim: [] };
        if (pivot.some((v, k) => fan.at[k] !== v) || a[1] !== pivot[1] || b[1] !== pivot[1]) return;
        // Consecutive sectors must meet at their actual shared vertex.
        const last = fan.rim.at(-1);
        if (last && last.some((v, k) => b[k] !== v)) return;
        if (!last) fan.rim.push(b);
        fan.rim.push(a);
        found.set(id, fan);
      }
    }
  for (const fan of found.values()) {
    const last = fan.rim.pop();
    if (!last || last.some((v, i) => fan.rim[0]?.[i] !== v)) return;
  }
  return found;
}

/** @param fan - Actual indexed floor fan at one endpoint.
 * @returns True for a clipped circular outline, false for a rectangle.
 * The native 48-sided drum retains over half its rim after a single cut;
 * clipped jamb vertices on that polygon remain within 0.3% of its radius.
 * Do not count a mere collection of panels as a round or a square room. */
export function curved({ at, rim }: Fan) {
  if (rim.length === 4) {
    const p = rim[0];
    if (!p) return;
    const x = Math.abs(p[0] - at[0]),
      z = Math.abs(p[2] - at[2]);
    if (
      x >= 2 &&
      z >= 2 &&
      rim.every(
        (q) =>
          Math.abs(Math.abs(q[0] - at[0]) - x) < tolerance &&
          Math.abs(Math.abs(q[2] - at[2]) - z) < tolerance,
      )
    )
      return false;
  }
  if (rim.length < 24) return;
  const distance = rim.map((p) => Math.hypot(p[0] - at[0], p[2] - at[2]));
  const min = Math.min(...distance),
    max = Math.max(...distance);
  return min >= 2 && max - min <= max * 0.003 ? true : undefined;
}

/** @param id - Stable semantic path of this module and its connector.
 * @param a - Landing centre. @param b - End-room centre at the same elevation.
 * @param mesh - Independent transfer. @param source - Portal owner.
 * @param target - Opposing room, or null when another owner receives the outer plane.
 * @returns Each shoulder and the centreline must cross three contiguous,
 * correctly oriented surfaces: landing, sweep, then room. In addition, reject
 * ANY obstacle entering the entire walk prism, not only one of the three rays.
 * Site placement applies a later rigid cardinal rotation to the whole assembly. */
export function reachable(
  id: string,
  a: Vec3,
  b: Vec3,
  mesh: SiteGeometry,
  source = "rear",
  target: string | null = id,
) {
  const dx = b[0] - a[0],
    dz = b[2] - a[2],
    length = Math.hypot(dx, dz);
  if (length < 1 || Math.abs(a[1] - b[1]) > tolerance) return false;
  const alongX = dx / length,
    alongZ = dz / length;
  const transform = (p: Vec3): Vec3 => [
    alongZ * (p[0] - a[0]) - alongX * (p[2] - a[2]),
    p[1] - a[1],
    alongX * (p[0] - a[0]) + alongZ * (p[2] - a[2]),
  ];
  const lines = [-radius, 0, radius].map((x) => ({ x, spans: [] as Strip[] }));
  for (const batch of mesh.batches)
    for (const range of batch.parts) {
      const region =
        range.part === "cell." + source + ".floor.deck"
          ? 0
          : range.part.startsWith("link." + id + ".") && range.part.endsWith(".floor.deck")
            ? 1
            : target !== null && range.part === "cell." + target + ".floor.deck"
              ? 2
              : -1;
      for (let i = 3 * range.firstFace; i < 3 * (range.firstFace + range.faceCount); i += 3) {
        const p = transform(point(batch, i)),
          q = transform(point(batch, i + 1)),
          r = transform(point(batch, i + 2));
        if (
          Math.min(p[0], q[0], r[0]) > radius ||
          Math.max(p[0], q[0], r[0]) < -radius ||
          Math.max(p[2], q[2], r[2]) < 0 ||
          Math.min(p[2], q[2], r[2]) > length
        )
          continue;
        if (region < 0) {
          if (
            Math.max(p[1], q[1], r[1]) > sitePedestrian.stepMetres + tolerance &&
            Math.min(p[1], q[1], r[1]) < sitePedestrian.height + sitePedestrian.skinMetres
          )
            return false;
          continue;
        }
        // Cross product Y must be positive. A mirrored, downward-facing
        // floor does not become walkable merely by covering the right cells.
        if (
          (q[2] - p[2]) * (r[0] - p[0]) <= (q[0] - p[0]) * (r[2] - p[2]) ||
          Math.max(Math.abs(p[1]), Math.abs(q[1]), Math.abs(r[1])) > tolerance
        )
          return false;
        for (const line of lines) {
          const segment = cut(line.x, [p, q, r]);
          if (segment) line.spans.push({ ...segment, region });
        }
      }
    }
  for (const { spans } of lines) {
    let z = 0,
      prior = -1;
    for (const span of spans.sort((a, b) => a.from - b.from || a.to - b.to)) {
      if (span.to <= z + tolerance) continue;
      if (
        span.from > z + tolerance ||
        span.region < prior ||
        span.region > prior + 1 ||
        (span.region !== prior && prior >= 0 && Math.abs(span.from - z) > tolerance)
      )
        return false;
      z = span.to;
      prior = span.region;
    }
    if (prior !== (target === null ? 1 : 2) || z < length - tolerance) return false;
  }
  return true;
}

/** @param degree - Number of required incident walks including the arrival.
 * @param mesh - Measured projection; the arrival is already proved by verifyWing.
 * @returns Independent proof of distinct side connections and mixed terminal shapes. */
export function verifyBranches(degree: 3 | 4, mesh: SiteGeometry) {
  const measured = fans(mesh),
    hub = measured?.get("rear");
  if (!hub || !measured || measured.size !== degree || curved(hub) !== false) return false;
  const axes = new Set<number>();
  let drums = 0;
  for (const [id, fan] of measured) {
    if (id === "rear") continue;
    const kind = curved(fan);
    if (kind === undefined) return false;
    if (kind) drums++;
    const x = fan.at[0] - hub.at[0],
      z = fan.at[2] - hub.at[2];
    const direction =
      Math.abs(z) < tolerance ? Math.sign(x) : Math.abs(x) < tolerance && z < 0 ? 2 : 0;
    if (!direction || axes.has(direction) || !reachable(id, hub.at, fan.at, mesh)) return false;
    axes.add(direction);
  }
  return axes.has(-1) && axes.has(1) && drums > 0 && drums < degree - 1;
}
