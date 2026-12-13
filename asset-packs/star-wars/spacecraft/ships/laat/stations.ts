import { ContractFault, type Vec3 } from "@scenurgy/contracts";
import { decodeLaatParameters, type LaatParameters } from "./parameters";
import { sideCentre } from "./blisters";
import { shift } from "./round";

/** Quantities are in the unscaled 17.69 m drawing. Slide limits keep the
 * largest headrest clear of the aft bulkhead and both spherical shells. */
export const stationRanges = {
  forwardSlide: { min: -5, max: 5, step: 1 },
  upperSlide: { min: -5, max: 5, step: 1 },
  podSlide: { min: -4, max: 4, step: 1 },
  bolsterWidth: { min: 46, max: 56, step: 1 },
  panelArc: { min: 16, max: 48, step: 1 },
  canopyOpacity: { min: 5, max: 66, step: 1 },
  podOpacity: { min: 5, max: 55, step: 1 },
  displayPower: { min: 0, max: 100, step: 1 },
} as const;

/** Independent, continuous overrides. No shared "interior style" switch. */
export const stationDefaults = {
  forwardSlide: 0,
  upperSlide: 0,
  podSlide: 0,
  bolsterWidth: 52,
  panelArc: 34,
  canopyOpacity: 19,
  podOpacity: 17,
  displayPower: 68,
};
export type InspectionControls = LaatParameters & Readonly<typeof stationDefaults>;

/** @param data - Sparse editor assignment or replay record.
 * @returns A complete bounded drawing. Hand every non-cabin key to the v1
 * decoder rather than silently ignoring misspellings or future controls. */
export function decodeInspection(data: unknown): InspectionControls {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    throw new ContractFault("InvalidRequirement", "/laatCabin", "Expected transport controls");
  const additions = { ...stationDefaults };
  const inherited = Object.create(null) as Record<string, unknown>;
  for (const [name, value] of Object.entries(data)) {
    if (!Object.hasOwn(stationRanges, name)) {
      inherited[name] = value;
      continue;
    }
    const key = name as keyof typeof stationRanges;
    const { min, max } = stationRanges[key];
    if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max)
      throw new ContractFault(
        "InvalidRequirement",
        "/laatCabin/" + name,
        "Invalid station dimension",
      );
    additions[key] = value;
  }
  return { ...decodeLaatParameters(inherited), ...additions };
}

/** The same +Z frame is used on both sides: mirror the mount, not the
 * console text, the eye direction or the handedness of a seated transform. */
export interface Station {
  /** Physical address retained at all three LODs. */
  readonly name: "forward" | "upper" | "port" | "starboard";
  /** Is the viewing window a sphere rather than a dorsal arch? */
  readonly pod: boolean;
  /** Pad top, the local origin for all soft trim. */
  readonly seat: Vec3;
  /** Unobstructed sample point under the selected pane. */
  readonly eye: Vec3;
  /** Fixed frame datum. Sliding a seat cannot move its instrument panel. */
  readonly mount: Vec3;
}

/** @param p - Admission-checked seat travel.
 * @returns Exactly two tandem stations and, only when fitted, two bubbles. */
export function stations(p: InspectionControls): Station[] {
  const list: Station[] = [];
  function add(name: Station["name"], mount: Vec3, cm: number, pod = false) {
    const seat = shift(mount, [0, 0, cm / 100]);
    list.push({
      name,
      pod,
      seat,
      mount,
      eye: shift(seat, [0, pod ? 0.73 : name === "upper" ? 0.858 : 0.76, 0.025]),
    });
  }
  add("forward", [0, 3.43, 5.245], p.forwardSlide);
  add("upper", [0, 4.075, 3.048], p.upperSlide);
  if (p.sidePods)
    for (const side of [-1, 1])
      add(
        side < 0 ? "port" : "starboard",
        shift(sideCentre(side), [0, -0.266, -0.081]),
        p.podSlide,
        true,
      );
  return list;
}

/** @param v - Reference dimensions or position.
 * @param scale - Actual length divided by drawing length.
 * @returns Local metres in the same scale as Skin. */
export const metric = (v: Vec3, scale: number): Vec3 => [v[0] * scale, v[1] * scale, v[2] * scale];
