import type { Context, XZ } from "../contracts";
import { fade, noise, type Knot } from "./fields";

/** @param seed - Terrain seed. @param p - Same survey used for the land shade.
 * @param context - Local urban detail and global climate, if authored.
 * @returns A continuous, signed, non-uniform habitat rather than new
 * reservations. Street and parcel claims always outrank volunteer planting. */
export function verges(
  seed: number,
  p: XZ & Pick<Knot, "road" | "sea" | "wet" | "urban" | "settlement">,
  context?: Context,
): number {
  if (
    p.road < 2.5 ||
    p.wet < 2 ||
    p.sea < 22.7 ||
    context?.era === "medieval" ||
    context?.density === 0
  )
    return 0;
  const shore = fade(p.sea - 35, 13);
  const town = fade(Math.min(p.urban, p.settlement), 5);
  if (!town) return 0;
  const seedbed =
    noise(seed ^ 3153, p.x, p.z, 19) + 0.46 * noise(seed ^ 187, p.x, p.z, 7);
  return (
    town *
    (context?.urbanDetail ?? 1) *
    (1 - fade(p.road - 2.5, 5)) *
    Math.max(0.8 * shore, fade(0.24 - seedbed, 0.49))
  );
}

/** @param seed - Shared terrain seed. @param p - World, never page, metres.
 * @param snow - Authorial seasonal cover. @returns Fraction of stalks above
 * the snow line. Exposed patches recede monotonically with rising cover. */
export function exposed(seed: number, p: XZ, snow = 0) {
  if (!snow) return 1;
  if (snow >= 1) return 0;
  const drift =
    0.55 * noise(seed ^ 1857, p.x, p.z, 13) +
    0.45 * noise(seed ^ 1589, p.x, p.z, 5);
  return fade(snow - 0.36 - drift * 0.32, 0.42);
}
