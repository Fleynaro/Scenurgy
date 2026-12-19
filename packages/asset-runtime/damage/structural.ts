import type { Vec3 } from "@scenurgy/contracts";

/** Upright closed prisms in one metric frame. Yaw turns local +Z towards +X. */
export interface StockBox {
  /** Centre along X, metres. */ readonly x: number;
  /** Centre along Z, metres. */ readonly z: number;
  /** Lower face, metres. */ readonly yMin: number;
  /** Upper face, metres. */ readonly yMax: number;
  /** Local X radius in metres. */ readonly halfWidth: number;
  /** Local Z radius in metres. */ readonly halfLength: number;
  /** Rotation about Y in radians. */ readonly yaw: number;
}

/** One finite game impulse, independent of rendering and storage units. */
export interface Breach {
  /** Contact in the same frame as the stock. */ readonly point: Vec3;
  /** Nominal radius in metres before stock resistance. */ readonly radius: number;
}

/** @param b - Closed stock. @param point - Query in the same frame.
 * @returns Horizontal offset in the member axes, including arbitrary parcel yaw. */
function local(b: StockBox, point: Vec3) {
  const x = point[0] - b.x,
    z = point[2] - b.z,
    c = Math.cos(b.yaw),
    s = Math.sin(b.yaw);
  return [x * c - z * s, x * s + z * c] as const;
}

/** @param b - Closed stock. @param point - Sample position in metres.
 * @returns Shortest three-dimensional distance to the material, zero inside. */
export function stockDistance(b: StockBox, point: Vec3) {
  const [x, z] = local(b, point);
  return Math.hypot(
    Math.max(0, Math.abs(x) - b.halfWidth),
    Math.max(0, Math.abs(z) - b.halfLength),
    Math.max(0, point[1] - b.yMax, b.yMin - point[1]),
  );
}

/** @param b - Source stock. @param point - Centre in metres.
 * @param half - Removal radii in the member axes. @param dust - Minimum surviving web, metres.
 * @returns Disjoint, closed remnants. No intersection preserves the exact original object.
 * The two X caps own full depth. Cut Z caps only in the remaining middle,
 * then take the Y caps out of that central column. This partitions volume
 * exactly before any optional paper-thin strips are consumed as dust. */
export function subtractStock<T extends StockBox>(
  b: T,
  point: Vec3,
  half: Vec3,
  dust = 0,
): readonly T[] {
  if (
    ![...point, ...half, dust, b.x, b.z, b.yMin, b.yMax, b.yaw, b.halfWidth, b.halfLength].every(
      Number.isFinite,
    ) ||
    Math.min(...half, b.halfWidth, b.halfLength, b.yMax - b.yMin) <= 0 ||
    dust < 0
  )
    throw RangeError("Invalid structural cut");
  const [x, z] = local(b, point),
    w = b.halfWidth,
    t = b.halfLength;
  const a = Math.max(-w, x - half[0]),
    e = Math.min(w, x + half[0]),
    f = Math.max(-t, z - half[2]),
    g = Math.min(t, z + half[2]),
    l = Math.max(b.yMin, point[1] - half[1]),
    h = Math.min(b.yMax, point[1] + half[1]);
  if (e - a <= 1e-7 || g - f <= 1e-7 || h - l <= 1e-7) return [b];
  const pieces: T[] = [],
    c = Math.cos(b.yaw),
    s = Math.sin(b.yaw);
  /** @param left - Low X. @param right - High X. @param back - Low Z. @param front - High Z.
   * @param yMin - Base. @param yMax - Top. @returns Nothing, rejects numerical slivers. */
  function add(
    left: number,
    right: number,
    back: number,
    front: number,
    yMin: number,
    yMax: number,
  ) {
    const u = (right + left) / 2,
      v = (front + back) / 2;
    if (Math.min(right - left, front - back, yMax - yMin) <= 1e-6) return;
    pieces.push({
      ...b,
      x: b.x + u * c + v * s,
      z: b.z + v * c - u * s,
      yMin,
      yMax,
      halfWidth: (right - left) / 2,
      halfLength: (front - back) / 2,
    });
  }
  if (a + w > dust) add(-w, a, -t, t, b.yMin, b.yMax);
  if (w - e > dust) add(e, w, -t, t, b.yMin, b.yMax);
  if (f + t > dust) add(a, e, -t, f, b.yMin, b.yMax);
  if (t - g > dust) add(a, e, g, t, b.yMin, b.yMax);
  if (l - b.yMin > dust) add(a, e, f, g, b.yMin, l);
  if (b.yMax - h > dust) add(a, e, f, g, h, b.yMax);
  return pieces;
}

/** @param member - Original or previously cut structural member.
 * @param hit - Local blast, at most eight metres in this game profile.
 * @returns Surviving stock. Glass releases as one brittle pane. Thick floor
 * decks absorb more than lightweight partitions. Five horizontal chords
 * approximate a rounded breach without tessellating intact stock.
 */
export function breachStock<T extends StockBox & { readonly role: string; readonly stock: string }>(
  member: T,
  hit: Breach,
): readonly T[] {
  const { point, radius } = hit;
  if (!point.every(Number.isFinite) || !(radius > 0 && radius <= 8))
    throw RangeError("Invalid impact");
  if (member.role === "Foundation" || member.role === "Footing") return [member];
  const glass = member.stock === "glass";
  const plate = member.role === "FloorSlab" || member.role === "RoofDeck";
  const r =
    radius *
    (glass
      ? 1.26
      : plate
        ? 0.57
        : member.role === "Partition"
          ? 1.18
          : member.stock === "metal"
            ? 0.74
            : member.stock === "concrete"
              ? 0.87
              : 1);
  if (stockDistance(member, point) >= r) return [member];
  if (glass) return [];
  const [x, z] = local(member, point);
  // Through-thickness cuts only when the blast reaches the far side. Thin
  // boards and seals should not leave a hairline film over a passage.
  if (plate || member.yMax - member.yMin < 0.44) {
    const dy = Math.max(0, member.yMin - point[1], point[1] - member.yMax);
    const chord = Math.sqrt(r * r - dy * dy);
    return subtractStock(member, point, [chord, r, chord], 0.07);
  }
  const w = member.halfWidth,
    t = member.halfLength;
  const cross = w >= t ? Math.max(0, Math.abs(z) - t) : Math.max(0, Math.abs(x) - w);
  const reach = Math.sqrt(Math.max(0, r * r - cross * cross));
  // Carve one horizontal band at a time. Never split the distant jamb
  // again simply because the neighbouring band meets its edge.
  let pieces: readonly T[] = [member];
  for (const band of [-2, -1, 0, 1, 2]) {
    const y = point[1] + band * 0.4 * reach;
    const chord = reach * Math.sqrt(1 - (band * 0.4) ** 2);
    const half: Vec3 = w >= t ? [chord, reach / 5, r] : [r, reach / 5, chord];
    pieces = pieces.flatMap((b) => subtractStock(b, [point[0], y, point[2]], half, 0.065));
  }
  return pieces;
}
