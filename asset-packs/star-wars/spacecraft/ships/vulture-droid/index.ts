import type { GalleryBuilder, GalleryEmissionControl, GalleryGeometryQuality as Quality } from "@scenurgy/asset-sdk";
import { withStance } from "./stance";
import { neck } from "./hardware";
import type { Vec3 } from "@scenurgy/contracts";
import { card, type Level } from "../../../shared/deck-vehicle/controls";
import { fabricate } from "../../../shared/deck-vehicle/fabricate";
import { droid } from "./identity";
import { droidControls, decodeVultureDroid, type VultureDroidControls } from "./parameters";
import { airfoil, head } from "./airfoil";
import { lobes } from "./lobes";

export { vultureDroidSymbols } from "./identity";
export { vultureDroidDefaults, decodeVultureDroid, type VultureDroidControls } from "./parameters";

/** A parked visual object, not a behavioural droid. Every child uses the
 * same local +Y up, +Z nose frame, then a single placement transform. */
export class VultureDroidBuilder {
  /** @param id - Stable occurrence prefix. @param at - Deck datum in metres.
   * @param yaw - +Y radians. @param lod - Requested geometry detail.
   * @param patch - Independent geometry and finish controls.
   * @param quality - Render-only geometry budget. The fixed deck contact
   * and every articulation datum are independent of this choice. */
  build(
    id: string,
    at: Vec3,
    yaw = 0,
    lod: Level = 0,
    patch: Partial<VultureDroidControls> = {},
    quality: Quality = "standard",
  ) {
    const p = decodeVultureDroid({ ...patch, lod });
    return fabricate(
      id,
      at,
      yaw,
      p,
      droid,
      { size: [p.span, p.height + p.standHeight, p.length], nominal: [5.75, 1.86, 6.96] },
      (m) => {
        lobes(m, quality);
        airfoil(m, quality);
        neck(m);
        head(m, quality);
      },
    );
  }
}
const vehicle = new VultureDroidBuilder();
export const placeVultureDroid = vehicle.build.bind(vehicle);
export const buildVultureDroid = (lod: Level = 0, overrides: Partial<VultureDroidControls> = {}) =>
  placeVultureDroid("vulture", [0, 0, 0], 0, lod, overrides);

/** @param lod - Distance representation. @param patch - Editor recipe.
 * @param quality - Optional close inspection budget.
 * @returns Mounted actuator only on the standalone card. This keeps the
 * decorative Invisible Hand occurrence a static, namespaced deck build. */
async function inspect(
  lod: Level,
  patch: Partial<VultureDroidControls>,
  quality: Quality = "standard",
) {
  const p = decodeVultureDroid({ ...patch, lod });
  const model = withStance(await placeVultureDroid("vulture", [0, 0, 0], 0, lod, p, quality), p);
  const power: GalleryEmissionControl = {
    kind: "emission", id: "power", path: ["engines"], label: "Engine power",
    durationTicks: 32, initial: 0.16, coldReflectance: 0.042,
    parts: ["vulture.body.drive.port.light", "vulture.body.drive.starboard.light"],
    ratings: [{ material: droid.key("finish.light"), emission: 3.25, rgb: p.lightTint }],
  };
  return { ...model, emissionControls: [...(model.emissionControls ?? []), power] };
}

const gallery = card<VultureDroidControls>(
  {
    id: "vulture-droid",
    name: "Vulture Droid · Droid Starfighter",
    description:
      "Transform the four split wings into planted legs and raise the sensor head on a nested mast.",
    tags: [
      "Star Wars",
      "Vulture Droid",
      "Trade Federation",
      "Invisible Hand",
      "Separatist",
      "Spacecraft",
      "Walker",
    ],
  },
  droidControls,
  [
    [
      "Separatist blue",
      "Indigo split shells, silver pennants and a chequered transverse foil.",
      {
        shellTint: 0x395489,
        trimTint: 0xb4c4da,
        jointTint: 0x495062,
        strutTint: 0x727d92,
        lightTint: 0xff244c,
        markings: 3,
      },
    ],
    [
      "Trade Federation",
      "Sand lacquer with dark copper bands and a warm, plain crown.",
      {
        shellTint: 0xb18c5e,
        trimTint: 0x45352b,
        jointTint: 0x94836d,
        strutTint: 0x857561,
        lightTint: 0xff3042,
        markings: 0,
        gloss: 0.55,
        wear: 0.38,
        lip: 0.16,
        bodyStripe: 0.34,
      },
    ],
    ["Invisible Hand", "Burnished bronze with a low, unmarked split wing.", {}],
    [
      "Slate patrol",
      "Deep blue split shells with silver panel breaks, narrower gap.",
      {
        shellTint: 0x546e88,
        trimTint: 0x9baab0,
        jointTint: 0x283644,
        lightTint: 0xe25128,
        cleft: 0.2,
        lip: 0.17,
        wear: 0.22,
      },
    ],
    [
      "Pale ochre",
      "Cool nacre wing and wide chocolate midline on low supports.",
      {
        shellTint: 0xd4b66a,
        jointTint: 0x7d7164,
        strutTint: 0x9e917b,
        markings: 2,
        trimTint: 0x534439,
        bodyStripe: 0.43,
        span: 6.3,
        wear: 0.36,
        standHeight: 0.37,
      },
    ],
    [
      "Inspection cradle",
      "Open negative space between unusually wide lobes and tall plinths.",
      {
        lobeWidth: 1.09,
        cleft: 0.44,
        height: 2.28,
        standHeight: 1.22,
        headWidth: 1.1,
        crown: 0.61,
        variation: 0.73,
      },
    ],
  ],
  inspect,
);

export const vultureDroidGallery: GalleryBuilder = {
  ...gallery,
  geometryQuality: true,
  buildGeometry(values, { geometryQuality }) {
    const p = decodeVultureDroid(values as Partial<VultureDroidControls>);
    return inspect(p.lod as Level, p, geometryQuality);
  },
};
