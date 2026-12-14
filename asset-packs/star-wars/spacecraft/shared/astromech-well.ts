import type { GalleryField } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";

/** Interface shared by fighter berths. Dimensions at drawing scale 1 in
 * metres, +Y up, +Z forward. The open well must extend from the upper lip
 * to a real plate at depth. Leave 47 mm of barrel above the rim before
 * the standard R2 bearing (1.09 m minus the 278 mm rotating head). */
export const astromechBay = { halfWidth: 0.435, halfLength: 0.31, depth: 0.765 };
export const astromechDefaults = {
  astromech: true,
  droidAccent: 0x114d9c,
  domeTurn: 0,
  droidSeries: "R2",
  customEnamel: false,
};
export type AstromechControls = Readonly<typeof astromechDefaults>;
const group = "Astromech berth";
export const astromechFields: readonly GalleryField[] = [
  { key: "astromech", label: "Fit independent astromech", kind: "toggle", group },
  {
    key: "droidSeries",
    label: "Resident chassis",
    kind: "select",
    group,
    options: ["R2", "R3", "R4", "R5", "R6", "R7", "R8", "R9"].map((id) => ({
      label: id,
      value: id,
    })),
  },
  { key: "customEnamel", label: "Override droid enamel", kind: "toggle", group },
  {
    key: "droidAccent",
    visibleWhen: [{ customEnamel: [true] }],
    label: "Droid enamel",
    kind: "range",
    group,
    min: 0,
    max: 0xffffff,
    step: 1,
    display: "color",
  },
  {
    key: "domeTurn",
    label: "Dome yaw",
    kind: "range",
    group,
    min: -160,
    max: 160,
    step: 1,
    unit: "°",
  },
];

/** @param lip - Ship-local top centre, in metres after scaling.
 * @param k - Uniform metres per drawing unit.
 * @returns Droid deckMount v1, resolved to the actual floor, never to the dome. */
export function astromechAnchor(lip: Vec3, k: number): Vec3 {
  if (!Number.isFinite(k) || k <= 0 || !lip.every(Number.isFinite))
    throw RangeError("Invalid astromech berth frame");
  return [lip[0], lip[1] - astromechBay.depth * k, lip[2]];
}
