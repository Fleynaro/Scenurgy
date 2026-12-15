import type { XZ } from "../contracts";
import { fade, noise, type Knot } from "./fields";

type Suitability = Pick<
  Knot,
  "field" | "forest" | "road" | "wet" | "sea" | "urbanity" | "settlement"
>;
// Linear crop pigments. Crop identity belongs to an entire parcel, never
// to an individual terrain vertex, chunk, camera or world preset.
const stocks = [
  [0.41, 0.315, 0.086], // ripening grain
  [0.067, 0.168, 0.035], // young cover
  [0.237, 0.117, 0.054], // turned loam
  [0.234, 0.283, 0.064], // forage
  [0.41, 0.273, 0.144], // stubble
  [0.103, 0.222, 0.09], // sheltered pasture
] as const;
const hedge = [0.043, 0.104, 0.035] as const;

/** @param seed - Stable map seed. @param p - Absolute ground address.
 * @param mask - Native setbacks; an intersecting wood, stream or village
 * remains legible. @param coverage - Explicit field cultivation, zero by default.
 * @returns A land-use sample, not a texture or a new terrain mesh. Rows share
 * a slowly warped bearing; adjacent holdings stagger their shorter ends.
 * The two meshes on a boundary can recover exactly the same headland. */
export function cultivation(seed: number, p: XZ, mask: Suitability, coverage = 0) {
  if (
    coverage <= 0 ||
    mask.field >= 0 ||
    mask.forest <= 0 ||
    mask.road < 2.3 ||
    mask.wet < 5 ||
    mask.sea < 34 ||
    mask.urbanity > 0.32 ||
    mask.settlement <= 0
  )
    return;
  const { x, z } = p;
  const skew = ((seed & 255) - 127) / 408;
  const along = x + skew * z + 18 * noise(seed ^ 811, x, z, 241);
  const cross = z - skew * x + 12 * noise(seed ^ 487, x, z, 195);
  // Each lane has its own real-world depth and setback. The inter-lane
  // hedge is shared even if adjacent rows have different parcel widths.
  const lane = Math.floor((cross + 23) / 102);
  const turn = noise(seed ^ 863, lane, 0, 1);
  const pitch = 151 + 53 * turn;
  const station = (along + turn * 184 + 31) / pitch;
  const plot = Math.floor(station);
  const tone = noise(seed ^ 551, plot, lane, 1);
  const row = cross + 23 - lane * 102;
  const verge = Math.min(row, 102 - row, Math.abs(station - Math.round(station)) * pitch);
  const bank = fade(verge - 1.8, 3.5);
  const mix =
    coverage *
    (1 - fade(-mask.field, 8)) *
    (1 - fade(mask.forest, 8)) *
    (1 - fade(mask.wet - 5, 10)) *
    (1 - fade(mask.road - 2.3, 4)) *
    (1 - fade(mask.settlement, 8));
  const index = (plot + 2 * lane + Math.floor(1.5 * (1 + tone))) % stocks.length;
  const crop = stocks[index < 0 ? index + stocks.length : index] ?? stocks[0];
  return { foliage: bank, mix, crop, phase: (turn < 0 ? along : cross) * 0.39 + tone * 11, tone };
}

/** @param zone - Local cultivation sample. @param channel - RGB component.
 * @param pitch - Actual mesh sample spacing; do not alias harvest bands into
 * the 64 m outer survey. @returns Dry material before slope, wetness and snow. */
export function tilled(
  zone: NonNullable<ReturnType<typeof cultivation>>,
  channel: number,
  pitch: number,
) {
  const strip = pitch > 6 ? 0 : Math.sin(zone.phase) * 0.079;
  return (
    Number(zone.crop[channel]) * (1 - zone.foliage) * (1 + 0.085 * zone.tone + strip) +
    Number(hedge[channel]) * zone.foliage
  );
}
