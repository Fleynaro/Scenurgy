import type { Industrial } from "../parameters";

/** Resolved silhouette. No profile depends on the seed, hall address or requested LOD. */
type Form = Exclude<Industrial["roof"], "auto">;

/** @param p - Admitted hall use and independent style intensities.
 * @returns A pinned shape unchanged, otherwise an architectural preference. Uses with
 * specialist daylighting or clearance needs suggest a starting shape. The strongest
 * style above the half dial can override that suggestion, never an explicit pin. */
export function roofForm(p: Industrial): Form {
  if (p.roof !== "auto") return p.roof;
  const preferences: readonly (readonly [number, Form])[] = [
    [Math.max(p.vernacular, p.medieval, p.gothic), "gable"],
    [Math.max(p.victorian, p.steampunk), "monitor"],
    [Math.max(p.artDeco, p.streamline), "barrel"],
    [Math.max(p.constructivist, p.soviet), "sawtooth"],
    [Math.max(p.modern, p.brutalist, p.bauhaus), "flat"],
    [Math.max(p.highTech, p.sustainable), "butterfly"],
    [Math.max(p.scifi, p.cyberpunk), "dome"],
  ];
  const preferred = preferences.reduce((a, b) => (b[0] > a[0] ? b : a));
  if (preferred[0] > 0.5) return preferred[1];
  if (p.purpose === "hangar" || p.purpose === "station") return "barrel";
  if (p.purpose === "mill" || p.purpose === "factory") return "sawtooth";
  if (p.purpose === "forge" || p.purpose === "foundry") return "monitor";
  if (p.purpose === "depot" || p.purpose === "shipyard") return "folded";
  if (p.purpose === "utility" || p.purpose === "refinery") return "cone";
  if (p.purpose === "power" || p.purpose === "laboratory" || p.purpose === "logistics")
    return "flat";
  return "gable";
}

/** One planar interval of a continuous, piecewise-linear roof section. The local
 * coordinate u runs across the span, v follows the ridge. All lengths are metres. */
export interface Run {
  /** Stable slope or light address relative to this roof. */ readonly key: string;
  /** Left horizontal limit of the strip in the centred frame. */ readonly a: number;
  /** Right limit, strictly greater than a. */ readonly b: number;
  /** Underside elevation at a, measured from grade. */ readonly low: number;
  /** Underside elevation at b. The strip can slope down or up. */ readonly high: number;
  /** Glazing replaces both skins and therefore never has an opaque liner. */ readonly glass: boolean;
}

/** @param r - Supporting strip. @param u - Transverse horizontal distance from centre.
 * @returns Height of the lining. Shared vertical cuts give a mitre independent of slope. */
export function height(r: Run, u: number): number {
  return r.low + ((u - r.a) / (r.b - r.a)) * (r.high - r.low);
}

/** @param p - Fitted roof settings. @param span - Horizontal clear run in metres.
 * @returns A section rise in metres. The 12–46% range describes the rise over a full
 * span. Gothic framing adds up to 9 percentage points. Limit the effective run to
 * 48 m so a very long turned shed does not grow a hundred-metre high clerestory. */
export function rise(p: Industrial, span: number): number {
  return Math.min(span, 48) * (0.12 + 0.34 * p.pitch + 0.09 * p.gothic);
}

/** @param p - Section controls.
 * @param form - A profile that can be swept along a straight axis.
 * @param half - Half-span of the expanded eaves in metres.
 * @param y - Lowest underside elevation, above the wall plate.
 * @returns Ordered exact strip boundaries. Both gables and all the roof rails sample
 * this same list. Aperture sizes and ridge stations survive even at the far level. */
export function section(
  p: Industrial,
  form: Exclude<Form, "cone" | "dome">,
  half: number,
  y: number,
): Run[] {
  const count = form === "folded" || form === "flat" || form === "sawtooth" ? p.roofBays : 1;
  const width = (2 * half) / count;
  const h = rise(p, width);
  const runs: Run[] = [];
  let a = -half,
    low = y + (form === "butterfly" ? 0.6 * h : 0);
  for (let bay = 0; bay < count; bay++) {
    const key = "b" + String(bay);
    /** @param t - Endpoint as a fraction of this bay.
     * @param lift - Relative elevation in multiples of the chosen rise.
     * @param name - Logical component. A bent panel may span several chords.
     * @param glass - Substitute a transmissive unit for the complete roof thickness. */
    function to(t: number, lift: number, name: string, glass = false) {
      const b = (bay + t) * width - half,
        high = y + lift * h;
      runs.push({ a, b, low, high, key: key + "." + name, glass });
      a = b;
      low = high;
    }
    // Five centimetres of glass in a huge factory is implausible. A positive
    // setting starts at a useful clear fraction and expands continuously.
    const light = p.skylights === 0 ? 0 : 0.12 + 0.52 * p.skylights;
    /** @param end - Last station of the plane as a fraction of this bay.
     * @param lift - Its elevation relative to h.
     * @param name - Slope address.
     * Split at two equal margins, interpolating both coordinates so that the
     * light is exactly in the slope. Zero glass leaves one uninterrupted sheet. */
    function plane(end: number, lift: number, name: string) {
      if (light) {
        const u = (a + half) / width - bay,
          v = (low - y) / h;
        for (const side of [-1, 1]) {
          const t = (1 + side * light) / 2;
          to(u + (end - u) * t, v + (lift - v) * t, name + (side < 0 ? "" : ".pane"), side > 0);
        }
      }
      to(end, lift, name);
    }
    if (form === "barrel") {
      // A segmental arch is a circular arc in normalized space, stretched to
      // the required span and rise. Limiting its spring angle to 70° gives
      // nonvertical seats even for the steepest setting. The two crown
      // chords share the glass slot. Ten more chords form the haunches.
      const arc = (70 * Math.PI) / 180,
        crown = arc * light * 0.5;
      const step = (arc - crown) / 5;
      for (let i = -4; i <= 5; i++) {
        if (i === 1 && crown) {
          to(0.5, 1, "crown", true);
          to(
            (1 + Math.sin(crown) / Math.sin(arc)) / 2,
            (Math.cos(crown) - Math.cos(arc)) / (1 - Math.cos(arc)),
            "crown",
            true,
          );
        }
        const angle = i <= 0 ? -crown + i * step : crown + i * step;
        to(
          (1 + Math.sin(angle) / Math.sin(arc)) / 2,
          (Math.cos(angle) - Math.cos(arc)) / (1 - Math.cos(arc)),
          i <= 0 ? "left" : "right",
        );
      }
    } else if (form === "monitor") {
      // Broad 30% shoulders lead to a raised ventilating cap. Each narrow
      // slanted cheek carries actual glazing, independent of the wall system.
      to(0.3, 0.38, "left");
      plane(0.37, 0.83, "west");
      to(0.5, 1, "capL");
      to(0.63, 0.83, "capR");
      plane(0.7, 0.38, "east");
      to(1, 0, "right");
    } else if (form === "sawtooth") {
      // The long opaque collector and short north face have a 4:1 run
      // ratio. Tilt the light instead of using a zero-width vertical strip.
      to(0.8, 1, "collector");
      plane(1, 0, "north");
    } else if (form === "butterfly") {
      plane(0.5, 0, "left");
      plane(1, 0.6, "right");
    } else if (form === "flat" || form === "shed") {
      plane(1, form === "flat" ? 0 : 0.58, "field");
    } else {
      // A folded plate is a row of gables. One light per bay leaves the
      // opposite face uninterrupted for the through ridge flashing.
      to(0.5, 1, "left");
      plane(1, 0, "right");
    }
  }
  return runs;
}
