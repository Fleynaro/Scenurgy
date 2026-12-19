import type { V } from "@scenurgy/buildings-pack/houses/draft";
import type { Skyscrapers } from "./parameters";

/** Coordinates are metres. Lateral clearance includes the swing of a rotating
 * floor, not only the bounding box of its first floor. */
export function site(p: Skyscrapers) {
  const excursion = Math.min(1, (Math.abs(p.twist) + p.rock) / 45);
  const span = Math.hypot(p.width, p.depth),
    enlargement = 1 + Math.max(0, p.waist),
    w =
      (p.width + excursion * (span - p.width)) * enlargement +
      p.width * (2 * p.shift + p.setback * Math.abs(p.bias)),
    depth = (p.depth + excursion * (span - p.depth)) * enlargement;
  const shafts = Array.from({ length: p.towers }, (_, index) => {
    const scale = index ? p.companion : 1,
      factor = [1, p.secondary, p.tertiary][index] ?? 1;
    const podium = Math.min(p.podium, p.height * 0.32);
    const available = Math.max(8, p.height * factor - podium),
      crown = Math.min(p.crown * scale, available * 0.22),
      height = available - crown;
    // Avoid fractional or tiny residual storeys on short companions.
    const bands =
      [p.floors, p.secondaryFloors, p.tertiaryFloors][index] || Math.round(factor * p.floors);
    const floors = Math.max(3, Math.min(bands, Math.floor(height / 2.4)));
    return {
      id: "shaft" + String(index),
      index,
      scale,
      width: w * scale,
      depth: depth * scale,
      x: 0,
      z: index === 0 ? 0 : (index === 1 ? -1 : 1) * p.stagger,
      hand: index === 1 && p.mirror ? -1 : 1,
      height,
      crown,
      podium,
      floors,
      tiers: Math.min(p.tiers, Math.max(1, Math.floor(floors / 2))),
    };
  });
  const total = shafts.reduce((sum, s) => sum + s.width, 0) + p.gap * (p.towers - 1);
  let edge = -total / 2;
  for (const s of shafts) {
    s.x = edge + s.width / 2;
    edge += s.width + p.gap;
  }
  const back = Math.min(...shafts.map((s) => s.z - s.depth / 2)),
    front = Math.max(...shafts.map((s) => s.z + s.depth / 2));
  return {
    shafts,
    width: total + 2 * p.projection,
    depth: front - back + 2 * p.projection,
    z: (back + front) / 2,
    height: Math.min(p.podium, p.height * 0.32),
  };
}
/** Shared dimensions per shaft. No appearance selectors. */
export type Shaft = ReturnType<typeof site>["shafts"][number];
/** @returns One continuous segment of the loft. Shoulder offsets deliberately
 * change only at sealed transfer decks; twist applies over the entire shaft. */
export function block(p: Skyscrapers, s: Shaft, k: number) {
  // Reserve two storeys per block before the nonlinear redistribution.
  const boundary = (i: number) =>
    2 * i + Math.round((s.floors - 2 * s.tiers) * (i / s.tiers) ** (1 - p.deckBias));
  const level = k / Math.max(1, s.tiers - 1),
    sign = k % 2 ? 1 : -1,
    first = boundary(k),
    end = boundary(k + 1),
    bottom = s.podium + (s.height * first) / s.floors,
    top = s.podium + (s.height * end) / s.floors,
    // Extend the base through its predecessor's sloping roof. A new block
    // resting on the nominal high edge would float over the lower eave.
    overlap = k
      ? (((first - boundary(k - 1)) * s.height) / s.floors) * Math.abs(p.slope) * p.repeatSlope
      : 0,
    scale = s.scale * (1 - level * p.setback),
    w = (p.width * scale) / 2,
    d = (p.depth * scale) / 2,
    x = s.x + (s.hand * s.scale * p.width * (level * p.setback * p.bias + sign * p.shift)) / 2,
    fall = p.slope * s.hand * (k === s.tiers - 1 ? 1 : p.repeatSlope),
    // No atrium appears behind the glazed crown or the return corners.
    recess = Math.min(2.45, w * 0.16, d * 0.18) * p.oval * (1 - p.roundness);
  function plate(floor: number) {
    const t = floor / s.floors,
      local = (floor - first) / (end - first),
      yaw = (s.hand * (p.twist * t + sign * p.rock) * Math.PI) / 180,
      cos = Math.cos(yaw),
      sin = Math.sin(yaw),
      size = (1 - p.taper * t) * (1 + p.waist * Math.sin(Math.PI * t)),
      y = bottom + (top - bottom) * local - Math.max(0, 1 - 2 * local) * overlap;
    /** Side zero faces +Z; each side includes its clockwise quarter-turn. The
     * same chart, evaluated at four heights, forms glass, sill, fascia and roof. */
    function point(side: number, run: number, pad = 0, indent = true): V {
      const a = (side * Math.PI) / 2,
        round = p.roundness;
      const phi = (Math.max(0, run - 1) * Math.PI) / 2;
      const u = run <= 1 ? (run * 2 - 1) * (1 - round) : 1 - round + Math.sin(phi) * round;
      const v = run <= 1 ? 1 : 1 - round + Math.cos(phi) * round;
      const faceX = u * Math.cos(a) + v * Math.sin(a),
        faceZ = v * Math.cos(a) - u * Math.sin(a);
      const narrow = 1 - p.pinch * (1 - faceZ) * 0.5;
      const ox = faceX * (w * size + pad) * narrow;
      const dz =
        side === 0 && run <= 1 && indent && p.oval
          ? recess *
            Math.min(
              1,
              Math.max(
                0,
                6 * (1 - ((2 * run - 1) / p.oval) ** 2 - ((2 * t - 1) / p.ovalHeight) ** 2),
              ),
            )
          : 0;
      const oz = faceZ * (d * size + pad) - dz;
      // A flush planar sawcut remains continuous at all four corner joints.
      const drop =
        Math.max(0, (local - 0.62) / 0.38) *
        (top - bottom) *
        Math.abs(fall) *
        (0.5 + 0.5 * Math.sign(fall) * faceX);
      return [x + cos * ox + sin * oz, y - drop, s.z + cos * oz - sin * ox];
    }
    return { point, y };
  }
  return {
    s,
    first,
    end,
    bottom,
    top,
    /** Signed roof gradient fraction and intersection depth of the preceding shoulder. */
    fall,
    overlap,
    x,
    w,
    d,
    id: s.id + ".stage" + String(k),
    plate,
    recess,
    final: k === s.tiers - 1,
  };
}
export type Block = ReturnType<typeof block>;
/** @returns Exact linear interpolation on a straight span. */
export function mix(a: V, b: V, t: number): V {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
