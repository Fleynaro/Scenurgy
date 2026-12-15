import { houseFields, type House } from "@scenurgy/buildings-pack/houses/parameters";

/** All axes are optional unit values. Explicit zeros retain their meaning. */
export interface PrivateHouseContext {
  /** Relative finish and elaboration, not number of storeys or plot area. */
  readonly cost?: number;
  /** Bias of the local warm/neutral/cool pigments. */
  readonly warmth?: number;
  /** Loss of colour and low ordinary weather wear, not structural damage. */
  readonly wear?: number;
}
/** Natural plaster/brick/roof paint lots, not image-derived textures. */
const clay = [0xa56f58, 0x9d5844, 0xb28365, 0xb77d5f] as const;
const pale = [0xcbbca4, 0xc7c9bc, 0xc0beb3, 0xd4c4a5] as const;
const lime = [0xd6c6af, 0xd0c4ae, 0xe2d1b2, 0xbcbcac] as const;
const tameRoof = [0x433e3a, 0x59493f, 0x644943, 0x42484e] as const;
const paintedRoof = [0x44675d, 0x454f6b, 0x773e37, 0x546646] as const;
// The target native decoder accepts continuous values, but an editable Models
// card needs the same step grid as the installed slider. Do not quantize any
// explicit author overrides when merging these optional defaults.
const dials = new Map(houseFields.map((f) => [f.key, f]));

/** @param key - Existing native numeric slider. @param value - Proposed soft default.
 * @returns The same control's exact admitted grid point (palette integers already satisfy it). */
function dial(key: keyof House, value: number) {
  const pin = dials.get(key);
  if (pin?.kind !== "range") throw Error("Missing native private-house dial " + key);
  const ticks = Math.round((value - pin.min) / pin.step);
  return Math.min(pin.max, Math.max(pin.min, pin.min + ticks * pin.step));
}

/** @param seed - Local uint32 variation. @param salt - Independent architectural channel.
 * @returns Uniform stateless fraction in [0,1); adding a material does not reroll the roof form. */
function roll(seed: number, salt: number) {
  let h = (seed ^ salt) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** @param value - Reserved semantic axis. @param fallback - Omitted case.
 * @returns Checked unit input, rejecting bad authored values rather than hiding them. */
function unit(value: number | undefined, fallback: number) {
  const n = value ?? fallback;
  if (!Number.isFinite(n) || n < 0 || n > 1)
    throw RangeError("Private house appearance axes must be between 0 and 1");
  return n;
}

/** @param a - sRGB paint lot. @param b - Intrinsic pigment toward which it fades.
 * @param t - Blend amount, independent of sunlight, AO or position.
 * @returns Packed sRGB8 paint without baked illumination. */
function mix(a: number, b: number, t: number) {
  let out = 0;
  for (const k of [0, 8, 16]) {
    const x = (a >>> k) & 255, y = (b >>> k) & 255;
    out |= Math.round(x * (1 - t) + y * t) << k;
  }
  return out;
}

/**
 * Translate a contemporary Russia private-sector finish request into the
 * general Houses recipe. Based on the observed variety in brick/silicate
 * suburbs and plaster houses with selectively coloured hipped/gabled roofs.
 * These are soft style values and must be merged before authored pins.
 * @param context - Independent cost, warmth and wear (unit axes).
 * @param seed - Stable unsigned variation key for this local house.
 * @returns Sparse native pins. No dimensions, height, annex, yard, fences,
 * foundation grade, light, simulator state or renderer fields are generated.
 */
export function privateHousePins(context: PrivateHouseContext, seed: number): Partial<House> {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw RangeError("Private house variation must be uint32");
  const cost = unit(context.cost, 0.52), warmth = unit(context.warmth, 0.53),
    wear = unit(context.wear, 0.27);
  const brick = roll(seed, 17) < 0.68 - cost * 0.21;
  const red = roll(seed, 29) < 0.35 + warmth * 0.43;
  const i = Math.floor(roll(seed, 53) * 4), j = Math.floor(roll(seed, 79) * 4);
  const walls = brick ? (red ? clay[i] : pale[i]) : lime[i];
  const strongRoof = roll(seed, 91) < 0.18 + (1 - cost) * 0.23;
  const roof = strongRoof ? paintedRoof[j] : tameRoof[j];
  const trim = roll(seed, 104) < 0.72 ? 0xe2dccb : 0xbeb9a9;
  // The generally low vernacular intensity keeps traditional lintels and
  // eaves as options without turning a renovated masonry house into Izba.
  return {
    customColours: true,
    cladding: brick ? "brick" : "plaster",
    roof: roll(seed, 113) < 0.29 + cost * 0.44 ? "hip" : "gable",
    pitch: dial("pitch", 0.38 + roll(seed, 131) * (0.30 - cost * 0.08)),
    overhang: dial("overhang", 0.32 + roll(seed, 151) * 0.29),
    modern: dial("modern", 0.46 + cost * 0.23),
    russian: dial("russian", 0.19 + roll(seed, 171) * 0.19),
    glazing: dial("glazing", 0.29 + cost * 0.16 + roll(seed, 197) * 0.14),
    rhythm: dial("rhythm", 0.36 + roll(seed, 218) * 0.26),
    ornament: dial("ornament", 0.17 + cost * 0.23),
    shutters: dial("shutters", 0.04 * (1 - cost) * roll(seed, 229)),
    porch: dial("porch", 0.28 + roll(seed, 241) * 0.35),
    dormer: dial("dormer", roll(seed, 251) < 0.28 + cost * 0.12 ? 0.61 : 0.13),
    chimney: dial("chimney", 0.34 + roll(seed, 271) * 0.52),
    balcony: dial("balcony", roll(seed, 283) < 0.31 + cost * 0.22 ? 0.28 + 0.25 * cost : 0),
    abandonment: dial("abandonment", 0.14 * wear),
    wallColour: mix(walls ?? 0xd0c4ae, 0xb5aa99, wear * 0.32),
    roofColour: mix(roof ?? 0x494440, 0x767066, wear * 0.34),
    beamColour: mix(0x4d4038, 0x75685b, 0.22 * wear),
    trimColour: mix(trim, 0xbdb6a7, 0.38 * wear),
    accentColour: mix(0x827669, 0x6f655a, 0.48 * wear),
  };
}
