import type { GalleryValues } from "@scenurgy/asset-sdk";

export interface RussianStreetContext {
  readonly region?: string;
  readonly era?: string;
  /** Stable district identity, never chunk, LOD or order of the placements. */
  readonly districtId: string;
  readonly seed: number;
  /** Functional lane context selected by the host, not a sign resolver. */
  readonly role?: "arterial" | "junction" | "local";
  /** The opposite face uses the mirrored figure. Omit if not surveyed. */
  readonly walkDirection?: "default" | "mirrored";
  /** In the placed pole's frame, which side really reaches the carriageway? */
  readonly armSide?: "negative-x" | "positive-x";
}
export interface StreetStyleRequest {
  readonly classId: string;
  readonly params?: GalleryValues;
}

/** Stable bounded 32-bit variation of a procurement district. Adjacent
 * objects share coating and lamp family instead of alternating per prop. */
function sample(seed: number, district: string, key: string) {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  for (const c of district + ":" + key) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** @param place - Effective region/era and known physical placement.
 * @param request - Same public class and authored low-level controls.
 * @returns Optional visual defaults for that class. This function neither
 * adds occurrences nor changes position, semantics, mounts or signal phase.
 * Explicit controls win. All other regions receive the original object.
 *
 * This is fictional street dressing, not regulatory approval or a
 * calculator of where a real sign may be installed. */
export function russianStreets(place: RussianStreetContext, request: StreetStyleRequest) {
  if (place.region !== "russia" || place.era !== "modern") return request;
  const values = request.params ?? {};
  const roll = sample(place.seed, place.districtId, "utility");
  const arterial = place.role === "arterial";
  const rebuilt = roll >= 0.49;
  const steel = rebuilt ? 0xa2aaab : 0x848a8b;
  const weather = rebuilt ? 0.19 : 0.39;
  function result(defaults: GalleryValues): StreetStyleRequest {
    return { ...request, params: { ...defaults, ...values } };
  }
  switch (request.classId) {
    case "traffic-sign": {
      const symbol = values.symbol ?? "crosswalk";
      const plate = {
        metal: steel,
        trim: rebuilt ? 0x798489 : 0x727b7b,
        wear: weather,
        size: arterial ? 0.74 : 0.69,
        clearance: arterial ? 2.2 : 2.05,
      };
      if (symbol === "crosswalk")
        return result({
          ...plate,
          crossingBack: (
            typeof values.conspicuous === "boolean" ? values.conspicuous : arterial || rebuilt
          )
            ? "fluorescent"
            : "plain",
          crossingMirror: place.walkDirection === "mirrored",
          blue: 0x124ea3,
          priority: 0xd6e83a,
          paint: 0xf2f3eb,
        });
      if (symbol === "priority")
        return result({ ...plate, priorityKeyline: true, priority: 0xf2c618 });
      if (symbol === "yield" || symbol === "no-overtaking")
        return result({ ...plate, warning: 0xbb172a, ink: 0x161719, paint: 0xf5f4eb });
      return result(plate);
    }
    case "traffic-signal":
      return result({
        metal: steel,
        trim: rebuilt ? 0x515d64 : 0x485056,
        ink: 0x252b2d,
        paint: 0xd4dad6,
        edging: arterial && rebuilt,
        separate: !rebuilt,
        visor: arterial ? 0.17 : 0.145,
        size: arterial ? 0.76 : 0.7,
        aperture: 0.32,
        radius: arterial ? 0.05 : 0.044,
        clearance: arterial ? 2.35 : 2.2,
        wear: weather,
      });
    case "street-light":
      return result({
        shaft: "metal",
        metal: steel,
        trim: rebuilt ? 0x5e6b6c : 0x676969,
        arms: 1,
        central: false,
        flutes: 0,
        collars: 0,
        bars: 0,
        base: 0.06,
        height: arterial ? (rebuilt ? 8.4 : 7.85) : rebuilt ? 6.45 : 5.95,
        radius: arterial ? 0.11 : 0.087,
        reach: arterial ? 1.07 : 0.73,
        taper: rebuilt ? 0.58 : 0.66,
        bow: rebuilt ? 0.09 : 0.27,
        lift: rebuilt ? 0.15 : 0.22,
        ...(place.armSide && { spread: place.armSide === "negative-x" ? 180 : 0 }),
        braces: false,
        width: 0.26,
        depth: 2.1,
        chamber: 0.1,
        hood: 0.055,
        crest: 0.03,
        light: rebuilt ? 0xffefcf : 0xffd68c,
        wear: weather,
      });
    default:
      return request;
  }
}
