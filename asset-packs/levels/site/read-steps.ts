import type { Vec3 } from "@scenurgy/contracts";
import type { SiteOpenStack, SiteDeckStack } from "@scenurgy/settlement-pack/fit-out";
import { sitePedestrian } from "@scenurgy/settlement-pack";
import type { Slot } from "./stack-fit-out";
import { tolerance as tol, radius } from "./readback";

interface Panel {
  x: number;
  X: number;
  z: number;
  Z: number;
  y: number;
  Y: number;
  landing: boolean;
  seen: number;
}

/** @param p - Host-local rectangle. @param v - Real indexed triangle.
 * @returns Signed top (+Y) or riser (+Z, facing the lower landing).
 * A nonzero area sum alone could hide a duplicated half or a missing
 * quadrant. The upper landing uses a centre fan, all others two halves. */
export function acceptStepFace(p: Panel, v: Vec3[]) {
  const [a, b, c] = v;
  if (!a || !b || !c || p.seen === 15) return false;
  const riser = p.y !== p.Y;
  const dx = b[0] - a[0],
    ex = c[0] - a[0];
  if (
    (riser ? dx * (c[1] - a[1]) - ex * (b[1] - a[1]) : ex * (b[2] - a[2]) - dx * (c[2] - a[2])) <= 0
  )
    return false;
  let mask = 0;
  for (const point of v) {
    const [x, y, z] = point;
    if (p.landing && point === a) {
      if (
        Math.abs(x - (p.x + p.X) / 2) > tol ||
        Math.abs(z - (p.z + p.Z) / 2) > tol ||
        Math.abs(y - p.y) > tol
      )
        return false;
      continue;
    }
    const end = (x: number, l: number, r: number) =>
      Math.abs(x - l) <= tol ? 0 : Math.abs(x - r) <= tol ? 1 : -1;
    const i = end(x, p.x, p.X),
      j = end(y, p.y, p.Y),
      k = end(z, p.z, p.Z);
    if (i < 0 || j < 0 || k < 0) return false;
    const bit = 1 << (i + 2 * (j + k));
    if (mask & bit) return false;
    mask |= bit;
  }
  if (p.landing) {
    const edge = [3, 5, 10, 12].indexOf(mask);
    if (edge < 0 || p.seen & (1 << edge)) return false;
    p.seen |= 1 << edge;
  } else {
    if (p.seen && (p.seen & mask) !== 6 && (p.seen & mask) !== 9) return false;
    p.seen |= mask;
  }
  return true;
}

/** @param slot - Signed well side, width, length and number of rises.
 * @param h - Independently supplied floor heights.
 * @returns A linear read of all actual steps, plus a clearance test on
 * every other triangle near the through lane. The bounding line used to
 * reject collisions does NOT supply support or govern motion. */
export function stairProbe(slot: Slot, h: SiteOpenStack | SiteDeckStack) {
  const { steps: n, axis, halfRun: d, span } = slot;
  if (!n) return;
  const seat = h.ownership === "host-decks" ? h.seat : undefined;
  const suffix = seat ? ".floor" : "";
  const width = span - 0.58,
    going = (2 * d) / n;
  if (!(going >= 0.3 && going <= 0.4 && width > 2 * radius && h.halfDepth - d > going))
    throw RangeError("No clear step");
  const panels = new Map<string, Panel>();
  const runs = h.storeys.slice(1).map(([top], i) => {
    const y = h.storeys[i]?.[0];
    if (y === undefined) throw RangeError("No lower floor");
    const rise = (top - y) / n;
    if (!(rise >= 0.05 && rise <= 0.2)) throw RangeError("Invalid step height");
    const prefix = "stride." + String(i) + ".";
    for (let j = 0; j < n; j++) {
      const low = y + j * rise,
        edge = d - (j + 1) * going;
      const body = {
        x: axis - width / 2,
        X: axis + width / 2,
        y: low,
        z: edge,
        landing: false,
        seen: 0,
      };
      panels.set(prefix + "tread." + String(j), { ...body, Y: low, Z: edge + going });
      panels.set(prefix + "riser." + String(j), { ...body, Y: low + rise, Z: edge });
    }
    panels.set(prefix + "origin" + suffix, {
      x: axis - span / 2,
      X: axis + span / 2,
      y,
      Y: y,
      z: d,
      Z: seat ? Number(seat.ends[i]) : h.halfDepth,
      landing: !seat,
      seen: 0,
    });
    panels.set(prefix + "tread." + String(n) + suffix, {
      x: axis - span / 2,
      X: axis + span / 2,
      y: top,
      Y: top,
      z: seat ? -Number(seat.ends[i + 1]) : -h.halfDepth,
      Z: -d,
      landing: !seat,
      seen: 0,
    });
    // Ascending lift starts one going back and can be caught up to one
    // input tick earlier. Include the horizontal extent of the entire cap.
    const clearance =
      sitePedestrian.height +
      sitePedestrian.skinMetres +
      rise +
      ((radius + sitePedestrian.stepMetres) * rise) / going;
    return { y, top, rise, slope: rise / going, clearance };
  });
  return {
    /** @param part - Verified native semantic slot. @param v - Measured face.
     * @param left - Minimum X. @param right - Maximum X.
     * @param rear - Minimum Z. @param front - Maximum Z.
     * @returns No missing structure or hidden diagonal surface. */
    read(part: string, v: Vec3[], left: number, right: number, rear: number, front: number) {
      const p = panels.get(part);
      if (p) return acceptStepFace(p, v);
      if (part.startsWith("stride.")) return false;
      if (left > axis + radius || right < axis - radius || rear >= d - tol || front <= -d + tol)
        return true;
      // Only a complete host-verified ground sheet may run underneath
      // the first vertical face. Its edge meets, but never overlaps, the
      // lower tread. Do not exempt an arbitrary coplanar obstacle.
      if (
        seat &&
        h.ownership === "host-decks" &&
        part === h.surfaces[0] &&
        front <= d - going + tol &&
        v.every((q) => Math.abs(q[1] - Number(h.storeys[0]?.[0])) <= tol)
      )
        return true;
      for (const { y, top, rise, slope, clearance } of runs) {
        if (
          v.every((point) => point[1] < y - tol) ||
          v.every((point) => point[1] > top + clearance + tol)
        )
          continue;
        let min = Infinity,
          max = -Infinity;
        for (const [, height, z] of v) {
          const delta = height - y + (z - d) * slope;
          min = Math.min(min, delta);
          max = Math.max(max, delta);
        }
        if (max >= -rise - tol && min <= clearance + tol) return false;
      }
      return true;
    },
    /** @returns Every claimed panel has precisely one complete partition. */
    complete: () => [...panels.values()].every((p) => p.seen === 15),
  };
}
