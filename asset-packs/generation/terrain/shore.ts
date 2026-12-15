import type { Area, PageInput, XZ } from "../contracts";
import { dice } from "../core/index";
import type { LandSurface } from "./fields";

export type Bay = {
  x: number;
  z: number;
  u: number;
  v: number;
  nx: number;
  nz: number;
  wing: number;
  pitch: number;
  sourceId: string;
  index: number;
  k: number;
  station: number;
  hub: string;
};

/** @param ring - Author's polygon. @returns A private, placement-only
 * polyline. Dropping a redundant vertex at admission precision is a numerical convenience,
 * never a change to the area, crossing, height or wet/dry calculation. */
function trace(ring: readonly XZ[]) {
  const out: XZ[] = [];
  for (const p of ring) {
    const a = out.at(-2),
      b = out.at(-1);
    if (a && b) {
      const u = b.x - a.x,
        v = b.z - a.z,
        dx = p.x - b.x,
        dz = p.z - b.z;
      if (
        u * dx + v * dz > 0 &&
        Math.abs(u * dz - v * dx) <= 0.0015 * Math.hypot(u + dx, v + dz)
      )
        out.pop();
    }
    out.push(p);
  }
  return out;
}

/** @param input - Current sector window and accepted features.
 * @param field - Physical coast after authored land reclamation.
 * @param towns - Literal urban sources. @returns Shore-normal frames.
 * Long faces divide into bays directly. Hand-drawn short strokes accumulate
 * a single arclength clock; a string of 5 m edits can host a full station.
 * Only visit centres that can affect this owner, even on a 1000 km coast. */
export function* bays(
  input: PageInput,
  field: LandSurface,
  towns: readonly Area[],
): Generator<Bay> {
  const { bounds, map } = input,
    c = {
      x: (bounds.min.x + bounds.max.x) / 2,
      z: (bounds.min.z + bounds.max.z) / 2,
    };
  const reach = Math.hypot(bounds.max.x - c.x, bounds.max.z - c.z) + 112;
  for (const source of map.features) {
    // A town may be set back from its true island shore. Sample the
    // land/water contact, not the hidden edge of its zoning polygon.
    // The developed() check still excludes wilderness and empty coasts.
    if (
      source.kind !== "area" ||
      (source.role !== "sea" &&
        source.role !== "land" &&
        !towns.includes(source))
    )
      continue;
    const tracePoints = trace(source.points);
    let station = 0,
      until = 23.5;
    for (const [index, a] of tracePoints.entries()) {
      const b = tracePoints[(index + 1) % tracePoints.length];
      if (!b) continue;
      const dx = b.x - a.x,
        dz = b.z - a.z,
        length = Math.hypot(dx, dz);
      if (length === 0) continue;
      const short = length < 28;
      const count = short
        ? Number(until < length)
        : Math.max(1, Math.round(length / 47));
      const start = until;
      until = short ? until + 47 * count - length : 23.5;
      if (!count) continue;
      const pitch = short ? 47 : length / count,
        u = dx / length,
        v = dz / length;
      const nearU = (c.x - a.x) * u + (c.z - a.z) * v;
      const first = Math.max(0, Math.floor((nearU - reach) / pitch)),
        last = Math.min(count, Math.ceil((nearU + reach) / pitch));
      station += count;
      if (Math.abs((c.x - a.x) * v - (c.z - a.z) * u) > reach) continue;
      for (let k = first; k < last; k++) {
        input.signal?.throwIfAborted();
        const hub = JSON.stringify(["strand", source.id, index, k]);
        const t = short
          ? start
          : (k + 0.46 + 0.08 * dice(map.seed, hub + ":along")) * pitch;
        const x = a.x + t * u,
          z = a.z + t * v;
        if (Math.abs(field.seaDistance({ x, z })) > 0.07) continue;
        const factor =
          field.seaDistance({ x: x - v * 3, z: z + u * 3 }) > 0 ? 1 : -1;
        // Reject an entire tight or exposed bank before resolving
        // furniture AND ramps. Never drop only the last item of a hub.
        // The independent quay walk still follows the full developed edge.
        const dry = field.landscape.shoreline?.at({
          x: x - v * factor * 11,
          z: z + u * factor * 11,
        });
        if (dry && dry.rock + dry.marsh > 0.54) continue;
        yield {
          x,
          z,
          u,
          v,
          nx: -v * factor,
          nz: u * factor,
          wing: dice(map.seed, hub + ":mirror") < 0.5 ? -1 : 1,
          pitch,
          sourceId: source.id,
          index,
          k,
          station: station - count + k,
          hub,
        };
      }
    }
  }
}

/** @param frame - Water contact point, alongshore basis and dry normal.
 * @param side - Metres along the frontage. @param d - Metres inland.
 * @returns Absolute point on this local transect. */
export const offset = (frame: Bay, side: number, d: number) => ({
  x: frame.x + side * frame.u + d * frame.nx,
  z: frame.z + side * frame.v + d * frame.nz,
});
