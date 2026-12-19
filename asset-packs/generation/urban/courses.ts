import {
  apartmentCourse,
  commercialCourse,
  houseCourse,
  industrialCourse,
  housingTier,
} from "@scenurgy/buildings-pack/architecture";
import type { Apartment } from "@scenurgy/buildings-pack/apartments/parameters";
import type { Commercial } from "@scenurgy/buildings-pack/commercial/parameters";
import type { House } from "@scenurgy/buildings-pack/houses/parameters";
import type { Industrial } from "@scenurgy/buildings-pack/industrial/parameters";
import type { Values } from "../contracts";

/** The skyline is a single trapezoid per side. Angle-dependent returns,
 * pinned doors, balconies and internal partitions stay on native stock.
 * These values describe its regular bay, not an authoritative collision. */
type Course = { sill: number; head: number; fraction: number; pitch: number };

/** @param course - Height of bottom/top in metres and width as bay share.
 * @param rise - Floor-to-floor height, including slab.
 * @returns Integer exactly representable by Float32. Quantising only here
 * limits the vertical difference to half of 1/255 of one storey. */
function encode(course: Course, rise: number) {
  const byte = (t: number) => Math.round(255 * Math.min(1, Math.max(0, t)));
  return (byte(course.fraction) << 16) | (byte(course.sill / rise) << 8) | byte(course.head / rise);
}

/** @param p - Decoded native recipe (not a free-form set of city hints).
 * @returns One upper course, the public ground course and its quieter
 * return. Compute once per building, not per vertex or per floor. */
export function courses(p: Values) {
  const width = Number(p.width),
    depth = Number(p.depth),
    floors = Number(p.floors);
  const rise = Number(p.storeyHeight);
  const perimeter = 2 * (width + depth) * floors;
  let upper: Course, ground: Course, back: Course, house: House | undefined;
  let ends = 0,
    limit = Infinity,
    plinth = 0;
  if ("aperturePitch" in p) {
    // A lift bay is a real opening on the façade, not a second blank
    // commercial ground floor. Use the supplier's own clear dimensions.
    const pitch = Number(p.aperturePitch), sill = Number(p.apertureSill);
    upper = ground = back = {
      pitch, sill, head: sill + Number(p.apertureHeight),
      fraction: Number(p.apertureWidth) / pitch,
    };
    plinth = Number(p.raisedBase);
  } else if ("sections" in p) {
    const a = p as Apartment;
    const tier = housingTier(perimeter / 3);
    upper = apartmentCourse(a, tier, false, false);
    ground = apartmentCourse(a, tier, true, true);
    back = apartmentCourse(a, tier, true, false);
    ends = 0.18;
  } else if ("towers" in p) {
    const c = p as Commercial;
    const compact = perimeter / 3 > 280,
      modular = perimeter / 3 > 130;
    upper = commercialCourse(c, compact, modular, false, false);
    ground = commercialCourse(c, compact, modular, true, true);
    back = commercialCourse(c, compact, modular, true, false);
    if (compact) limit = 11;
    ends = 0.2;
  } else if ("plinth" in p) {
    house = p as House;
    upper = ground = back = houseCourse(house, perimeter > 140);
    // Native apertures and eaves use the top of the founded wall band,
    // not terrain grade, as the first storey's datum.
    plinth = house.plinth;
    ends = 0.4;
  } else if ("bayPitch" in p) {
    upper = ground = back = industrialCourse(p as Industrial);
  } else return;
  const bays = (span: number) =>
    Math.min(limit, Math.max(1, Math.round((span - ends) / upper.pitch)));
  return {
    width: bays(width),
    depth: bays(depth),
    upper: encode(upper, rise),
    ground: encode(ground, rise),
    back: encode(back, rise),
    glass: Number(p.glassColour ?? 0x36536b),
    house,
    plinth,
    baseV: plinth ? -plinth / rise : 0,
  };
}
