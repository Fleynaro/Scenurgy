import type { SiteDeckStack } from "@scenurgy/settlement-pack/fit-out";
import { unitName, type CellGate } from "./private-doors";
import { sitePedestrian, siteRangeBehavior, type SiteGeometry } from "@scenurgy/settlement-pack";
import type { Vec3 } from "@scenurgy/contracts";
import type { Slot } from "./stack-fit-out";
import { addLane, connected, measure, type Lane } from "./read-stack";
import { stairProbe } from "./read-steps";
import { point, radius, tolerance as tol } from "./readback";

/** A required rectangular primary face. Its render-only reverse,
 * trim and lights do not satisfy the structural obligation. */
interface Panel {
  min: Vec3;
  max: Vec3;
  corners: number;
  facing: number;
}

/** @param h - Signed deck and bearing contract. @param well - Admitted strip.
 * @param gates - Installed portal obligations, never claims from geometry.
 * @returns Obligations in the physical host frame. There is an actual path
 * from outside to BOTH banks on EVERY floor: a central hall and a second
 * aisle around the well, joined by through landings at either end. */
function evidence(h: SiteDeckStack, well: Slot, gates?: ReadonlyMap<string, CellGate>) {
  const { head, axis, span, halfRun: d, outer, side } = well;
  const panels = new Map<string, Panel>();
  const lanes: Lane[] = [];
  const mid = (d + h.halfDepth) / 2,
    wall = side > 0 ? h.banks[1] : h.banks[0];
  const outside = (wall + side * outer) / 2;
  const street = h.approach.at(-1)?.[2];
  if (street === undefined || !(street > h.halfDepth)) throw RangeError("Missing approach");
  const stops = [-h.halfDepth, ...h.stations, h.halfDepth];
  for (const [i, [y, clear]] of h.storeys.entries()) {
    const name = "common.f" + String(i) + ".";
    const panel = (
      key: string,
      x: number,
      X: number,
      z: number,
      Z: number,
      facing: number,
      base = y,
    ) => {
      // Structural and optical counterparts must face opposite ways. An
      // immediately following reversed draw is not a second support face.
      for (const back of [false, true])
        panels.set((back ? "outer." : "") + name + key + ".wall", {
          min: [x, base, z],
          max: [X, y + clear, Z],
          corners: 0,
          facing: back ? -facing : facing,
        });
    };
    const door = (
      via: string,
      x: number,
      z: number,
      lo: number,
      hi: number,
      width: number,
      sign: number,
      across: boolean,
    ) => {
      const centre = across ? x : z,
        l = centre - width / 2,
        r = centre + width / 2;
      const strip = (part: string, a: number, b: number, base = y) => {
        const key = "socket." + via + "." + part;
        if (across) panel(key, a, b, z, z, -sign, base);
        else panel(key, x, x, a, b, sign, base);
      };
      strip(sign === 1 ? "jamb.left" : "jamb.right", lo, l);
      strip(sign === 1 ? "jamb.right" : "jamb.left", r, hi);
      strip("transom", l, r, y + head);
    };
    addLane(lanes, 0, -mid, i ? mid : street, y);
    addLane(lanes, outside, -mid, mid, y);
    for (const [bank, x] of h.banks.entries()) {
      const sign = Math.sign(x),
        end = sign * h.halfWidth;
      for (let j = 0; j < stops.length - 1; j++) {
        const a = stops[j],
          b = stops[j + 1];
        if (a === undefined || b === undefined) throw RangeError("Missing station");
        const z = (a + b) / 2,
          id = "b" + String(bank) + "u" + String(j);
        door(id, x, z, a, b, 1.68, -sign, false);
        if (j) panel(id + ".divider", Math.min(x, end), Math.max(x, end), a, a, sign);
        // Only an independently verified closed leaf may end an approach
        // short of the wall. Preserve every other approach and floor strip.
        const setting = gates?.get(unitName(i, bank, j));
        const stop = setting && !setting.open ? x - sign * 0.56 : (x + end) / 2;
        addLane(lanes, z, sign === side ? outside : 0, stop, y, 0, true);
        if (setting?.open) {
          // The central metre must stay free through a 480 mm recess, not
          // just the 674 mm capsule path. Use overlapping measured strips
          // with the ordinary walker radius, even on a reflected bank.
          for (const shoulder of [-1, 1])
            addLane(lanes, z + shoulder * (0.5 - radius), x - 0.24, x + 0.24, y, 0, true);
        }
      }
    }
    for (const [j, x] of [axis - span / 2, axis + span / 2].entries())
      panel("flank" + String(j), x, x, -d, d, -1);
    const next = h.storeys[i + 1];
    if (next && !well.steps) {
      const grade = (y - next[0]) / (2 * d);
      addLane(lanes, axis, -d, d, (y + next[0]) / 2, grade);
    }
    for (const sign of [-1, 1]) {
      const front = sign > 0,
        z = sign * d;
      addLane(lanes, sign * mid, 0, outside, y, 0, true);
      if (front ? !next : !i) {
        panel("cap" + (front ? "Front" : "Rear"), axis - span / 2, axis + span / 2, z, z, -sign);
        continue;
      }
      addLane(lanes, axis, z, sign * mid, y);
      door(
        "rise" + String(front ? i : i - 1),
        axis,
        z,
        axis - span / 2,
        axis + span / 2,
        span - 0.58,
        sign,
        true,
      );
    }
  }
  return { lanes, panels };
}

/** @param f - Expected structural rectangular span.
 * @param tri - Transferred coordinates. @returns Exactly two triangles,
 * sharing a diagonal, never a duplicate or a shortened partition. */
function fills(f: Panel, tri: Vec3[]) {
  const [a, b, c] = tri;
  if (f.corners === 15 || !a || !b || !c) return false;
  const [u, v] = f.min[0] === f.max[0] ? ([1, 2] as const) : ([0, 1] as const);
  if (((b[u] - a[u]) * (c[v] - a[v]) - (b[v] - a[v]) * (c[u] - a[u])) * f.facing <= 0) return false;
  let seen = 0;
  for (const p of tri) {
    let mask = 0,
      bit = 1;
    for (const axis of [0, 1, 2] as const) {
      if (Math.abs(p[axis] - f.min[axis]) > tol) {
        if (Math.abs(p[axis] - f.max[axis]) > tol) return false;
        mask |= bit;
      }
      if (f.min[axis] !== f.max[axis]) bit *= 2;
    }
    if (seen & (1 << mask)) return false;
    seen |= 1 << mask;
  }
  if (f.corners && (f.corners & seen) !== 6 && (f.corners & seen) !== 9) return false;
  f.corners |= seen;
  return true;
}

/** @param h - Declared bounds and support slots. @param well - Approved cut.
 * @param mesh - Actual one-tier body including host, guest and pavement.
 * @param gates - Optional installed private portals and native slot evidence.
 * @returns Complete flights and clear support paths. Check every nearby
 * triangle, even an unknown slot, against the walker prism. The host checks
 * both slab skins and all reveals; a portal name alone grants no support. */
export function readShared(
  h: SiteDeckStack,
  well: Slot,
  mesh: SiteGeometry,
  gates?: ReadonlyMap<string, CellGate>,
): boolean {
  const { lanes, panels } = evidence(h, well, gates);
  const support = new Set([...h.surfaces, ...h.approach.map(([slot]) => slot)]);
  const { span, halfRun: d, axis } = well;
  const steps = stairProbe(well, h);
  if (steps && h.seat)
    for (let i = 0; i < h.storeys.length - 1; i++) {
      const root = "stride." + String(i) + ".";
      support.add(root + "origin.floor");
      support.add(root + "tread." + String(h.seat.count) + ".floor");
    }
  const rises = steps
    ? []
    : h.storeys.slice(1).map(([top], i) => {
        const bottom = h.storeys[i]?.[0];
        if (bottom === undefined) throw RangeError("Invalid height schedule");
        return { base: (top + bottom) / 2, grade: (bottom - top) / (2 * d), area: 0 };
      });
  for (const batch of mesh.batches)
    for (const run of batch.parts) {
      const panel = panels.get(run.part);
      if (gates && panel) {
        // Primary jambs, dividers and caps must stop a resident. Outer
        // faces are visible from the other side, but never double contact.
        const policy = siteRangeBehavior(batch, run);
        if (!policy.opaque || policy.solid === run.part.startsWith("outer.")) return false;
      }
      const ramp = /^link\.rise(\d+)\.bay\.\d+\.floor\.deck$/u.exec(run.part);
      if (ramp && steps) return false;
      const rise = ramp ? rises[Number(ramp[1])] : undefined;
      const bearing = !!rise || support.has(run.part);
      for (let i = 3 * run.firstFace; i < 3 * (run.firstFace + run.faceCount); i += 3) {
        const a = point(batch, i),
          b = point(batch, i + 1),
          c = point(batch, i + 2),
          tri = [a, b, c];
        const left = Math.min(a[0], b[0], c[0]),
          right = Math.max(a[0], b[0], c[0]),
          rear = Math.min(a[2], b[2], c[2]),
          front = Math.max(a[2], b[2], c[2]),
          low = Math.min(a[1], b[1], c[1]),
          high = Math.max(a[1], b[1], c[1]);
        const upward = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
        if (steps && !steps.read(run.part, tri, left, right, rear, front)) return false;
        if (panel && !fills(panel, tri)) return false;
        if (rise) {
          if (
            upward <= 0 ||
            tri.some(
              ([x, y, z]) =>
                Math.abs(z) > d + tol ||
                Math.abs(x - axis) > (span - 0.58) / 2 + tol ||
                Math.abs(y - rise.base - z * rise.grade) > tol,
            )
          )
            return false;
          rise.area += upward / 2;
        }
        for (const lane of lanes) {
          if (right < lane.x || left > lane.X || rear > lane.Z + tol || front < lane.z - tol)
            continue;
          const from = lane.y + lane.grade * lane.z,
            to = lane.y + lane.grade * lane.Z;
          if (
            high < Math.min(from, to) - tol ||
            low >
              Math.max(from, to) +
                sitePedestrian.height +
                sitePedestrian.skinMetres +
                Math.abs(lane.grade) * radius
          )
            continue;
          if (!measure(lane, tri, upward, bearing)) return false;
        }
      }
    }
  return (
    (steps?.complete() ?? true) &&
    [...panels.values()].every((p) => p.corners === 15) &&
    rises.every((r) => Math.abs(r.area - (span - 0.58) * 2 * d) < tol * (span + 2 * d)) &&
    connected(lanes)
  );
}
