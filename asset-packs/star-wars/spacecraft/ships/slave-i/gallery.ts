import { galleryArticulation } from "../../shared/articulation";
import { hand, sides, frame } from "./surfaces";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildGalleryProvider, type GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { levels } from "../../shared/carrier-gallery";
import { platedAlloy } from "../../shared/plated-alloy";
import { linkFirespray } from "./builder";
import { paint, firespraySymbols, type Finish } from "./identity";
import {
  decodeFiresprayParameters,
  firesprayDefaults,
  firesprayFields,
  type FiresprayControls,
} from "./parameters";

/** @param p - Paint and lighting settings. @returns Object-space weathering
 * and intrinsic finishes. No sky gradients or ambient light in the base colour. */
export function firesprayFinishes(p: FiresprayControls) {
  const wear = p.wear / 100,
    gloss = p.polish / 100;
  const enamel = (rgb: number) => ({
    rgb,
    metallic: 0.19,
    roughness: 0.63 - 0.32 * gloss,
    weathering: wear * 0.63,
    weatheringScale: 18,
    clearFinish: gloss * 0.48,
  });
  const lamp = { metallic: 0.03, roughness: 0.29 };
  const stocks: Record<Finish, GalleryFinish> = {
    sage: enamel(p.sage),
    scarlet: enamel(p.scarlet),
    ivory: enamel(p.ivory),
    gold: enamel(p.gold),
    sand: enamel(p.sand),
    metal: { ...platedAlloy(0xbeb5a9, gloss, wear * 0.5), weatheringScale: 20 },
    dark: { ...platedAlloy(0x716b67, gloss, wear * 0.5), weatheringScale: 20, metallic: 0.55 },
    shadow: { rgb: 0x1d2024, roughness: 0.57, metallic: 0.18 },
    glass: {
      rgb: p.glassColor,
      opacity: p.opacity / 100,
      roughness: 0.104,
      metallic: 0.23,
      clearFinish: 0.94,
    },
    seat: { rgb: p.seatColor, roughness: 0.86 },
    amber: { ...lamp, rgb: 0xffae3e, emission: 0.019 * p.lights },
    red: { ...lamp, rgb: 0xff291a, emission: 0.018 * p.instruments },
    ice: { ...lamp, rgb: 0xd3f4ff, emission: 0.019 * p.lights },
    drive: { ...lamp, rgb: p.exhaust ? p.glowColor : 0x332a25, emission: p.exhaust * 0.038 },
  };
  return Object.fromEntries(Object.entries(stocks).map(([k, v]) => [paint(k as Finish), v]));
}
/** @returns Independent vocabulary for local display and ABI validation. */
export async function firesprayInspectionManifest() {
  const { starWarsManifest } = await import("../../../worker-assets");
  return {
    ...starWarsManifest,
    version: "1.18.0-firespray.1",
    symbols: [...starWarsManifest.symbols, ...firespraySymbols],
  };
}
/** @param name - Caption. @param description - Intent. @param patch - Composable control values.
 * @returns Plain editable assignments; the generator never switches on a preset. */
const preset = (name: string, description: string, patch: Partial<FiresprayControls>) => ({
  name,
  description,
  values: { ...firesprayDefaults, ...patch, lod: "near" },
});
export const firesprayGallery = {
  id: "slave-i",
  name: "Slave I · Firespray-31",
  category: "Vehicles",
  featured: true,
  description:
    "Quarter-turn patrol craft with a recessed boarding ramp, cargo deck, access well and gimballed cockpit.",
  tags: ["Star Wars", "Firespray-31", "Slave I", "Slave 1", "Boba Fett", "Starship"],
  fields: [
    ...firesprayFields,
    {
      key: "lod",
      kind: "select",
      label: "Geometry detail",
      group: "Representation",
      options: levels,
    },
  ],
  presets: [
    preset("Slave I · Pursuit", "Upright airframe with worn sage and red enamel.", {}),
    preset(
      "Boarding · Ramp down",
      "Stationary on the skirt, doors open. The fitted hold connects to the cockpit.",
      { gear: true, door: 100, exhaust: 0 },
    ),
    preset("Kamino · Refit", "Polished blue skirt and cleaner, longer spine.", {
      scarlet: 0x25427e,
      sage: 0xb6bec2,
      gold: 0xe28a3e,
      sand: 0x777e93,
      wear: 24,
      polish: 66,
      stem: 9.16,
      glowColor: 0x8cdcff,
    }),
    preset("Port · Inspection", "Wide doorway and unloaded cargo bay, tall outer vanes.", {
      gear: true,
      cargo: 0,
      door: 100,
      exhaust: 0,
      wingDrop: 1.3,
      width: 2.44,
      lockers: 6,
      lights: 98,
      stem: 7.8,
      tips: false,
    }),
    preset("Courier · Exterior only", "Lightweight shell with no generated compartments.", {
      interior: false,
      scarlet: 0x9f652b,
      sage: 0x77848b,
      panels: false,
      span: 21.8,
      beam: 11.2,
      wear: 37,
    }),
  ],
  async build(values) {
    const { lod = "near", ...controls } = values,
      p = decodeFiresprayParameters(controls);
    // Closed leaves form two telescopes. Their slab and insets travel
    // rigidly at two independent rates inside each fixed host pocket.
    const motion = galleryArticulation(
      p.interior
        ? [
            {
              id: "boarding-hatch",
              label: "Boarding hatch",
              initial: p.door / 100,
              durationTicks: 72,
              motions: sides.flatMap((side) =>
                [0, 1].map((leaf) => ({
                  root: hand(side) + ".entry.leaf" + String(leaf),
                  kind: "translate",
                  delta: frame(p).vector([side * p.width * (leaf ? 0.25 : 0.5), 0, 0]),
                })),
              ),
            },
          ]
        : [],
    );
    const ship = await buildGalleryProvider(
      await firesprayInspectionManifest(),
      linkFirespray,
      p,
      levels.findIndex((l) => l.value === lod),
      31,
      firesprayFinishes(p),
      undefined,
      "standard",
      motion.capture,
    );
    return motion.publish(ship);
  },
} satisfies GalleryBuilder;
