import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Controls } from "../../shared/contract";
import { substances, symbol, type Finish } from "./identity";

/** Ranges give default, closed interval, editor increment and label.
 * Distances are metres, pigments are sRGB integers. Do not encode styles
 * or operating modes in the control payload. */
type Spec = readonly [number, number, number, number, string] | readonly [boolean, string];
type Schema = Readonly<Record<string, Spec>>;
type Values<S extends Schema> = {
  readonly [K in keyof S]: S[K] extends readonly [boolean, string] ? boolean : number;
};

const bore = {
  diameter: [1.55, 1.2, 2.1, 0.01, "Clear bore diameter (m)"],
} as const;
const capsule = {
  depth: [1.75, 0.75, 3.5, 0.01, "Clear cabin depth (m)"],
  wallThickness: [0.07, 0.04, 0.13, 0.01, "Pressure wall (m)"],
  ribCount: [3, 0, 8, 1, "Transverse frames"],
  ribWidth: [0.052, 0.02, 0.08, 0.001, "Frame depth (m)"],
  lightPairs: [2, 0, 5, 1, "Interior light pairs"],
  lightSpread: [0.76, 0.25, 1.3, 0.01, "Light spread (rad)"],
  treadCount: [7, 0, 18, 1, "Deck inlays"],
} as const;
const mechanism = {
  openFraction: [0, 0, 1, 0.01, "Retract leaves"],
  withCapsule: [true, "Attach cabin"],
  lipWidth: [0.105, 0.07, 0.14, 0.001, "Face rim (m)"],
  collarProjection: [0.104, 0.07, 0.12, 0.001, "Collar projection (m)"],
  leafThickness: [0.028, 0.018, 0.04, 0.001, "Sliding panel (m)"],
  markerOffset: [0.29, 0.24, 0.29, 0.001, "Marker offset (m)"],
  markerWidth: [0.052, 0.018, 0.06, 0.001, "Marker width (m)"],
  markerArc: [182, 90, 210, 1, "Marker sweep (degrees)"],
  hingeWidth: [0.27, 0.18, 0.44, 0.01, "Top clevis (m)"],
  bracketCount: [3, 1, 5, 1, "Lower bracket straps"],
  fastenerPairs: [5, 0, 10, 1, "Face pin pairs"],
  showMarker: [true, "Show locating stripe"],
  markerEmission: [0.72, 0, 2, 0.01, "Locating arc glow"],
} as const;
const surface = {
  polish: [0.58, 0, 1, 0.01, "Alloy polish"],
  wear: [0.38, 0, 1, 0.01, "Weathering"],
  emission: [0.92, 0, 2, 0.01, "Light emission"],
} as const;
const pigments = {
  shell: 0x5b7082,
  skin: 0x364958,
  shadow: 0x17232e,
  edge: 0xb2c7d0,
  trim: 0x778998,
  // The lit reference distinguishes a warm yellow-green crescent from
  // painted deck markers. Do not increase brightness of the door panel.
  marker: 0xc9d82b,
  indicator: 0x6fdf7b,
  standby: 0xe58c2e,
  lamp: 0x9ee4ff,
};
const interiorPigments = {
  shell: pigments.shell,
  shadow: pigments.shadow,
  edge: pigments.edge,
  trim: pigments.trim,
  lamp: pigments.lamp,
};
export type EscapePodInteriorControls = Values<typeof bore & typeof capsule & typeof surface> &
  typeof interiorPigments;
export type EscapePodControls = Values<typeof mechanism> &
  EscapePodInteriorControls &
  typeof pigments;
export function podSettings(hatch: boolean) {
  const defaults: Record<string, number | boolean> = {},
    fields: GalleryField[] = [];
  const section = (group: string, defs: Schema) => {
    for (const [key, rule] of Object.entries(defs)) {
      defaults[key] = rule[0];
      if (rule.length === 2) fields.push({ kind: "toggle", key, label: rule[1], group });
      else {
        const [, min, max, step, label] = rule;
        fields.push({ kind: "range", key, min, max, step, label, group });
      }
    }
  };
  section("Installation", bore);
  if (hatch) section("Door", mechanism);
  section("Capsule", capsule);
  section("Materials", surface);
  const paint = hatch ? pigments : interiorPigments;
  for (const [key, rgb] of Object.entries(paint)) {
    defaults[key] = rgb;
    fields.push({
      kind: "range",
      key,
      min: 0,
      max: 0xffffff,
      step: 1,
      display: "color",
      group: "Materials",
      label: key + " colour",
    });
  }
  return {
    fields,
    settings(raw: unknown, fresh = false) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw))
        throw TypeError("Expected escape pod controls");
      // Saved recipes are complete: changing a default cannot mutate an old save.
      const values = fresh ? { ...defaults, ...raw } : raw;
      // Slider ticks are not physical detents. Preserve intermediate poses
      // supplied by a sequencer (e.g. 1/3) exactly in the pinned recipe;
      // still enforce the normal field set and all other editor increments.
      if (hatch && Object.hasOwn(values, "openFraction")) {
        const f: unknown = Reflect.get(values, "openFraction");
        if (typeof f !== "number" || !Number.isFinite(f) || f < 0 || f > 1)
          throw RangeError("Invalid escape pod stroke");
        const rest = checkedGalleryValues({ fields }, { ...values, openFraction: 0 }) as Controls;
        return { ...rest, openFraction: f };
      }
      return checkedGalleryValues({ fields }, values) as Controls;
    },
    finishes(p: Controls) {
      const result: Record<string, GalleryFinish> = {};
      for (const key of Object.keys(paint) as Finish[]) {
        const alloy = substances[key] === "alloy",
          light = substances[key] === "diffuser";
        result[symbol("finish." + key)] = {
          rgb: Number(p[key]),
          metallic: alloy ? (key === "edge" ? 0.69 : 0.36) : 0,
          roughness: alloy ? 0.88 - 0.58 * Number(p.polish) : light ? 0.3 : 0.7,
          weathering: light ? 0 : Number(p.wear) * (alloy ? 1 : 0.3),
          weatheringScale: 2.7,
          clearFinish: alloy ? Number(p.polish) * 0.47 : 0,
          // The viewer scales the linear albedo; this is not a point light.
          ...(light ? { emission: Number(key === "marker" ? p.markerEmission : p.emission) } : {}),
        };
      }
      return result;
    },
  };
}
