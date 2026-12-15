import type { Area, Bounds, VectorMap, XZ } from "../contracts";
import { boundsOf, pointInPolygon, segmentDistance } from "../core";

type Zone = Readonly<{ area: Area; box: Bounds; strength: number }>;
type BankSample = Readonly<{
  river: number;
  lake: number;
  sea: number;
  road: number;
}>;

const ramp = (value: number, start: number, end: number): number => {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
};

/**
 * An engineered bank is a bounded, explicitly drawn work, not a climatic
 * inference. Use only Context-area claims, never a world or a whole river
 * setting. Other river reaches, coasts, lakes and legacy maps stay natural.
 */
export function riverfrontFor(map: VectorMap) {
  if (map.mode !== "exterior" || map.context?.era === "medieval") return undefined;
  const zones: Zone[] = [];
  for (const area of map.features) {
    if (area.kind !== "area" || area.role !== "context" || area.id.startsWith("~auto:")) continue;
    const strength = area.context?.riverfront;
    if (typeof strength !== "number" || area.context?.era === "medieval") continue;
    zones.push({ area, strength, box: boundsOf(area.points) });
  }
  if (!zones.some((z) => z.strength > 0)) return undefined;
  return (point: XZ, bank: BankSample): number => {
    const { river, lake, sea, road } = bank;
    if (river <= 0 || river >= 28 || lake < river + 8 || sea < 65 || road <= 3) return 0;
    // Signed polygon bounds are filtered before touching source edges.
    // Reversed loops and cropped owners evaluate the same world station.
    let level = 0,
      priority = -Infinity,
      cleared = false;
    for (const { area, box, strength } of zones) {
      const rank = area.priority ?? 0;
      if (
        rank < priority ||
        point.x <= box.min.x ||
        point.x >= box.max.x ||
        point.z <= box.min.z ||
        point.z >= box.max.z ||
        !pointInPolygon(point, area.points)
      )
        continue;
      if (rank > priority) {
        priority = rank;
        level = 0;
        cleared = false;
      }
      if (strength <= 0) {
        cleared = true;
        continue;
      }
      let inset = Infinity,
        before = area.points.at(-1)!;
      for (const next of area.points) {
        inset = Math.min(inset, segmentDistance(point, before, next));
        before = next;
      }
      level = Math.max(level, strength * ramp(inset, 0, 13));
    }
    return cleared ? 0 : level * ramp(road, 3, 13);
  };
}

/**
 * A lower, paved shelf behind the native flood edge. The +/-6 m affine
 * contact contains every 4 m terrain triangle cut by river stage, so no
 * shape here can move the rendered waterline. Do not raise terrain over a
 * road, change the upper street datum, or cut a deep pocket into a hill.
 */
export function terraceHeight(height: number, river: number, strength: number): number {
  if (river <= 6 || river >= 18 || strength <= 0) return height;
  const slab = Math.max(3.75, height - 1.25);
  const work = (1 - ramp(river, 11.5, 18)) * strength;
  return height + (slab - height) * work;
}

/** Mineral facing, dry lower terrace and a green upper shoulder. Pigment
 * only: no second paving over the native contact, lighting or texture set.
 * The 64 m survey can omit such a narrow strip rather than inventing it. */
export function terracePigment(river: number, strength: number) {
  const walk = ramp(river, 3, 7) * (1 - ramp(river, 11, 16));
  const turf = ramp(river, 16, 24);
  const stone = 1 - walk - turf;
  return {
    mix: strength * ramp(river, 0, 4) * (1 - ramp(river, 23, 28)),
    rgb: [
      0.287 * stone + 0.52 * walk + 0.112 * turf,
      0.272 * stone + 0.466 * walk + 0.208 * turf,
      0.257 * stone + 0.402 * walk + 0.079 * turf,
    ],
  };
}
