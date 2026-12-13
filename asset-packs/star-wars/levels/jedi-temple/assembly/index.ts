import { type GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildTempleAssembly } from "./builder";
import { templeControls, templeFields, type TempleSettings } from "./controls";

export { buildTempleAssembly };
export { verifyTempleAssembly } from "./verify";
export { templeControls, templeFields, type TempleSettings };
export {
  templeBudget,
  matePose,
  matchTempleDoors,
  reserveTempleModules,
  type TempleModule,
  type TempleDoor,
  type TempleJoin,
} from "./fitting";

/** Examples only supply field values; they do not select branches of a layout algorithm. */
function preset(name: string, description: string, edits: Partial<TempleSettings>) {
  const values = templeControls(1, { cutaway: true, ...edits });
  return {
    name,
    description,
    values: Object.fromEntries(
      templeFields.map((f) => [f.key, values[f.key as keyof TempleSettings]]),
    ),
  };
}
export const templeAssemblyCard: GalleryBuilder = {
  id: "jedi-temple-assembly",
  name: "Jedi Temple · Connected interior",
  category: "Levels",
  tags: ["Jedi Temple", "Coruscant", "Levels", "architecture", "connected", "stairs", "LAAT/i"],
  heavy: true,
  description:
    "Cross the stacked halls, climb to the Council, visit the Archives and walk to the rear hangar.",
  fields: templeFields,
  presetSheet: { url: new URL("./presets.jpg", import.meta.url).href, columns: 3, aspect: 16 / 9 },
  presets: [
    preset("Jedi Temple", "Two linked courts, raised galleries and an occupied flight deck.", {}),
    preset("Evening audience", "A wide audience hall, warm light and a longer Council ascent.", {
      hallWidth: 44,
      hallDepth: 44,
      lights: 6,
      west: false,
      towerFlights: 8,
      wingLength: 29,
      stairWidth: 5.5,
      lamp: 0xffb371,
      textile: 0x903632,
      crystal: 0xfbb170,
      returnLength: 25,
    }),
    preset("Study wings", "Compact courts, fewer chairs, green archives, empty hangar.", {
      hallWidth: 35,
      hallDepth: 36,
      lights: 3,
      stars: 360,
      readers: 4,
      stacks: 1,
      west: false,
      east: false,
      towerFlights: 5,
      wingLength: 23,
      delegates: 8,
      crystal: 0x71f1b0,
      textile: 0x277464,
      banners: 0,
      galleryBays: 5,
    }),
  ],
  async build(values) {
    const { meshes, facts } = await buildTempleAssembly(
      values.lod as 0 | 1 | 2,
      values as Partial<TempleSettings>,
    );
    return { meshes, facts };
  },
};
export const jediAssemblyBuilders = [
  { id: templeAssemblyCard.id, build: buildTempleAssembly, card: templeAssemblyCard },
] as const;
export function jediAssemblyCards(manifest: {
  readonly namespace: string;
  readonly version: string;
}): GalleryBuilder[] {
  if (!manifest.namespace || !manifest.version) throw RangeError("Missing Temple pack identity");
  return [templeAssemblyCard];
}
