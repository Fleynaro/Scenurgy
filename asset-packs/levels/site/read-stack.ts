import { stairProbe } from "./read-steps";
import type { Vec3 } from "@scenurgy/contracts";
import type { SiteOpenStack } from "@scenurgy/settlement-pack/fit-out";
import { sitePedestrian, type SiteGeometry } from "@scenurgy/settlement-pack";
import type { Slot } from "./stack-fit-out";
import { cut, point, radius, tolerance as tol } from "./readback";

export interface Lane {
  readonly x: number;
  readonly X: number;
  readonly z: number;
  readonly Z: number;
  readonly y: number;
  readonly grade: number;
  readonly cross: boolean;
  readonly strips: { axis: number; spans: { from: number; to: number }[] }[];
}

interface Plate {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly y: number;
  readonly grade: number;
  readonly up: boolean;
  remaining: number;
  area: number;
}

/** @param h - Original SDK body, not serialized layout metadata.
 * @param slot - The one permitted band containing the actual landing axis.
 * @returns Obligations for the walkable area and all walk sections. The
 * reader never invokes a gallery build, reconstructs a skin or trusts room
 * counts supplied by a renderer. Every plate must have the required winding,
 * height, span and projected area. Each doorway needs two real piers. */
function obligations(h: SiteOpenStack, slot: Slot) {
  const lanes: Lane[] = [];
  const plates = new Map<string, Plate>(),
    doors = new Map<
      string,
      { z: number; x: number; width: number; y: number; side: number; faces: number }
    >();
  const { axis, side, inner: a, outer: b, halfRun: d, span, head } = slot;
  const X = h.halfWidth,
    Z = h.halfDepth,
    mid = (Z + d) / 2;
  const lane = addLane.bind(null, lanes);
  const portal = (key: string, sign: number, x: number, z: number, width: number, y: number) => {
    for (const [j, part] of ["jamb.left", "transom", "jamb.right"].entries()) {
      doors.set(key + part + ".wall", {
        x,
        z,
        width,
        y: j === 1 ? y + head : y,
        side: (j - 1) * sign,
        faces: 0,
      });
    }
  };
  const outer = h.approach.at(-1)?.[2];
  if (outer === undefined || !Number.isFinite(outer) || outer <= Z)
    throw RangeError("No exterior landing");
  for (const [i, [y, clear]] of h.storeys.entries()) {
    const id = (key: string) => (i ? "f" + String(i) + "." + key : key);
    const panel = (room: string, x: number, z: number, width: number, depth: number) => {
      for (const up of [true, false]) {
        const name =
          slot.steps && i && up && room === "in" + String(i)
            ? "stride." + String(i - 1) + ".tread." + String(slot.steps)
            : slot.steps && up && room === "out" + String(i) && i + 1 < h.storeys.length
              ? "stride." + String(i) + ".origin"
              : "cell." + room + (up ? ".floor.deck" : ".ceiling.wall");
        plates.set(name, {
          x,
          z,
          width,
          depth,
          up,
          y: up ? y : y + clear,
          grade: 0,
          remaining: name === "cell.core.floor.deck" ? 2 : 4,
          area: 0,
        });
      }
    };
    panel(id("core"), 0, 0, 2 * a, 2 * d);
    panel(id("wing"), (-side * (X + a)) / 2, 0, X - a, 2 * Z);
    panel(id("aisle"), (side * (X + b)) / 2, 0, X - b, 2 * Z);
    lane(0, -mid, i ? mid : outer, y);
    const next = h.storeys[i + 1];
    if (next && !slot.steps) {
      const grade = (y - next[0]) / (2 * d);
      if (grade >= 0 || Math.abs(grade) > sitePedestrian.maxGrade)
        throw RangeError("Unwalkable grade");
      const centre = (next[0] + y) / 2;
      lane(axis, -d, d, centre, grade);
      const rise: Plate = {
        x: axis,
        z: 0,
        width: span - 0.58,
        depth: 2 * d,
        y: centre,
        grade,
        up: true,
        area: 0,
        remaining: 2 * Math.ceil((2 * d) / 1.76),
      };
      plates.set("link.rise" + String(i), rise);
    }
    for (const sign of [-1, 1]) {
      const front = sign > 0,
        landing = (front ? "out" : "in") + String(i);
      panel(id(front ? "front" : "rear"), 0, sign * mid, 2 * a, Z - d);
      panel(landing, axis, sign * mid, span, Z - d);
      portal(
        "cell." + id("core") + ".socket." + (front ? "front." : "rear."),
        -sign,
        0,
        sign * d,
        2.05,
        y,
      );
      if (front ? !next : !i) continue;
      lane(sign * mid, 0, axis, y, 0, true);
      lane(axis, sign * d, sign * mid, y);
      const name = "cell." + landing + ".socket.rise" + String(front ? i : i - 1) + ".";
      portal(name, sign, axis, sign * d, span - 0.58, y);
    }
  }
  return { lanes, plates, doors };
}

/** @param lane - Horizontal corridor or straight incline.
 * @param vertices - Source-local projected triangle. @param upward - Signed double area.
 * @param support - Only named native plates or the host's threshold may carry a walk.
 * @returns Whether this triangle leaves a clear walker prism. Clip in
 * longitudinal coordinates so an adjacent flat foot cannot block the incline
 * (and a crossing sheet at the jamb cannot hide outside a centre sample). */
export function measure(lane: Lane, vertices: Vec3[], upward: number, support: boolean) {
  const lo = lane.cross ? lane.x : lane.z,
    hi = lane.cross ? lane.X : lane.Z;
  let min = Infinity,
    max = -Infinity;
  for (const [i, p] of vertices.entries()) {
    const q = vertices[(i + 1) % 3];
    if (!q) return false;
    const u = lane.cross ? p[0] : p[2],
      v = lane.cross ? q[0] : q[2];
    const a = p[1] - lane.y - p[2] * lane.grade;
    if (u >= lo - tol && u <= hi + tol) {
      min = Math.min(min, a);
      max = Math.max(max, a);
    }
    if (u !== v) {
      for (const bound of [lo, hi]) {
        if (bound < Math.min(u, v) || bound > Math.max(u, v)) continue;
        const t = (bound - u) / (v - u),
          delta = p[1] + t * (q[1] - p[1]) - lane.y - bound * lane.grade;
        min = Math.min(min, delta);
        max = Math.max(max, delta);
      }
    }
  }
  if (
    max > tol &&
    min < sitePedestrian.height + sitePedestrian.skinMetres + Math.abs(lane.grade) * radius
  )
    return false;
  if (upward <= 0 || min < -tol || max > tol) return true;
  const tri = lane.cross ? vertices.map(([x, y, z]): Vec3 => [z, y, x]) : vertices;
  for (const strip of lane.strips) {
    const section = cut(strip.axis, tri);
    if (!section) continue;
    const from = Math.max(lo, section.from),
      to = Math.min(hi, section.to);
    if (to - from <= tol) continue;
    if (!support) return false;
    strip.spans.push({ from, to });
  }
  return true;
}

/** @param h - Contracted exterior including actual approach slots.
 * @param bands - Physically usable voids only. @param mesh - Indexed, typed local stock.
 * @returns True only for an unbroken sequence of flat approaches, turns,
 * sloped decks and landings. Full-height wall and ceiling checks still
 * run on the distant representation where decorative surfaces are fewer. */
export function readStack(h: SiteOpenStack, bands: Slot[], mesh: SiteGeometry) {
  let band: Slot | undefined;
  for (const batch of mesh.batches) {
    const start = batch.parts.find(
      (r) => r.part === (bands[0]?.steps ? "stride.0.origin" : "cell.out0.floor.deck"),
    );
    if (!start) continue;
    const x = point(batch, 3 * start.firstFace)[0];
    band = bands.find((b) => Math.abs(b.axis - x) < tol);
    break;
  }
  if (!band) return false;
  const { lanes, plates, doors } = obligations(h, band);
  const check = stairProbe(band, h);
  const street = new Map(h.approach.map(([name, from, to]) => [name, { from, to, seen: false }]));
  let previous = h.halfDepth;
  for (const [, from, to] of h.approach) {
    if (!Number.isFinite(from + to) || Math.abs(from - previous) > tol || to <= from) return false;
    previous = to;
  }
  for (const batch of mesh.batches) {
    for (const run of batch.parts) {
      const ramp = /^(link\.rise\d+)\.bay\.\d+\.floor\.deck$/u.exec(run.part);
      const plate = plates.get(ramp?.[1] ?? run.part),
        transition = street.get(run.part),
        door = doors.get(run.part);
      for (let i = 3 * run.firstFace; i < 3 * (run.firstFace + run.faceCount); i += 3) {
        const a = point(batch, i),
          b = point(batch, i + 1),
          c = point(batch, i + 2);
        const left = Math.min(a[0], b[0], c[0]),
          right = Math.max(a[0], b[0], c[0]),
          back = Math.min(a[2], b[2], c[2]),
          front = Math.max(a[2], b[2], c[2]);
        const low = Math.min(a[1], b[1], c[1]),
          high = Math.max(a[1], b[1], c[1]);
        const upward = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
        const vertices = [a, b, c];
        if (check && !check.read(run.part, vertices, left, right, back, front)) return false;
        if (check && !plate && run.part.startsWith("stride.")) continue;
        if (plate) {
          const { x, z, width, depth, y, grade, up } = plate;
          if (
            (up ? upward : -upward) <= 0 ||
            left < x - width / 2 - tol ||
            right > x + width / 2 + tol ||
            back < z - depth / 2 - tol ||
            front > z + depth / 2 + tol ||
            vertices.some((p) => Math.abs(p[1] - y - p[2] * grade) > tol)
          )
            return false;
          plate.remaining--;
          plate.area += Math.abs(upward) * 0.5;
        }
        if (door) {
          const x = door.x,
            half = door.width * 0.5;
          if (
            Math.abs(back - door.z) > tol ||
            Math.abs(front - door.z) > tol ||
            Math.abs(low - door.y) > tol ||
            (door.side === 0
              ? Math.abs(left - x + half) > tol || Math.abs(right - x - half) > tol
              : Math.abs((door.side < 0 ? right : left) - x - door.side * half) > tol)
          )
            return false;
          door.faces++;
        }
        const streetFloor =
          !!transition &&
          upward > 0 &&
          Math.abs(low - h.entry.pose.position[1]) < tol &&
          Math.abs(high - low) < tol &&
          right >= -radius &&
          left <= radius &&
          front >= h.halfDepth + tol;
        if (transition && streetFloor) {
          if (back < transition.from - tol || front > transition.to + tol) return false;
          transition.seen = true;
        }
        for (const lane of lanes) {
          if (right < lane.x || left > lane.X || back > lane.Z + tol || front < lane.z - tol)
            continue;
          // Cull unrelated storeys before clipping each edge. A pitched
          // segment is bounded by its two true endpoint elevations.
          const from = lane.y + lane.z * lane.grade,
            to = lane.y + lane.Z * lane.grade;
          if (
            high < Math.min(from, to) - tol ||
            low >
              Math.max(from, to) +
                sitePedestrian.height +
                sitePedestrian.skinMetres +
                Math.abs(lane.grade) * radius
          )
            continue;
          if (!measure(lane, vertices, upward, !!plate?.up || streetFloor)) return false;
        }
      }
    }
  }
  for (const p of plates.values())
    if (p.remaining !== 0 || Math.abs(p.area - p.width * p.depth) > tol * (p.width + p.depth))
      return false;
  for (const door of doors.values()) if (door.faces !== 2) return false;
  for (const s of street.values()) if (!s.seen) return false;
  return (check?.complete() ?? true) && connected(lanes);
}

/** @param lanes - Accumulating proof, not a geometry stream.
 * @param axis - Fixed coordinate. @param from - First station.
 * @param to - Last station. @param y - Height on the centre line at Z=0.
 * @param grade - Signed change per metre along Z.
 * @param cross - Traversal along X instead of Z, at a single height. */
export function addLane(
  lanes: Lane[],
  axis: number,
  from: number,
  to: number,
  y: number,
  grade = 0,
  cross = false,
) {
  const lo = Math.min(from, to),
    hi = Math.max(from, to);
  lanes.push({
    x: cross ? lo : axis - radius,
    X: cross ? hi : axis + radius,
    z: cross ? axis - radius : lo,
    Z: cross ? axis + radius : hi,
    y,
    grade,
    cross,
    strips: [axis - radius, axis, axis + radius].map((axis) => ({ axis, spans: [] })),
  });
}

/** @param lanes - Actual clipped support sections.
 * @returns No missing or overlaid material at centre and either shoulder. */
export function connected(lanes: Lane[]) {
  for (const lane of lanes)
    for (const strip of lane.strips) {
      let at = lane.cross ? lane.x : lane.z;
      for (const segment of strip.spans.sort((a, b) => a.from - b.from)) {
        if (Math.abs(segment.from - at) > tol) return false;
        at = segment.to;
      }
      if (Math.abs(at - (lane.cross ? lane.X : lane.Z)) > tol) return false;
    }
  return true;
}
