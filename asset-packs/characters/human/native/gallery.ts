import type {
  GalleryBuilder,
  GalleryField,
  GalleryPreset,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import { withHeadControl } from "../../equipment/controls";
import { palette, finish } from "../materials";
import { parameters } from "../parameters";
import { speciesDefaults, mixDefaults, type Species } from "../../species/parameters";
import { speciesPalette } from "../../species/materials";
import { nativeFields, nativeInput } from "./mix";
import { forms } from "./specializations";
import { portraits } from "./examples";

/** @param base - A job-local standard or Species appearance.
 * @returns A less chalk-white sclera for the wider native eye opening.
 * Pigment is stable under lighting and does not affect legacy cards. */
function optics(base: ReturnType<typeof palette>) {
  return { ...base, [finish("sclera")]: { rgb: 0xcbbdb0, roughness: 0.36 } };
}

// Unsupported cuts stay on the production card. Avoid displaying dead
// sliders or silently rendering the old procedural body as a substitute.
const omitted = new Set([
  "gloves",
  "gloveColor",
  "neckwear",
  "shirtColor",
  "tieColor",
  "shoes",
  "shoeColor",
  "trimColor",
  "fit",
  "beard",
  "moustache",
  "beardLength",
  "facePaint",
  "paintSide",
  "paintScale",
  "paintHeight",
  "paintColor",
  "accentColor",
]);

/** @param fields - Shared controls from the Human editor.
 * @returns An independent, lazy native topology experiment. */
export function nativeCard(fields: readonly GalleryField[]): GalleryBuilder {
  const controls = [...fields, ...nativeFields]
    .filter((field) => !omitted.has(field.key))
    .map((field) => {
      if (field.kind === "select" && (field.key === "top" || field.key === "bottom")) {
        const cuts = field.key === "top" ? ["tank", "tee", "longSleeve"] : ["shorts", "trousers"];
        return { ...field, options: field.options.filter((o) => cuts.includes(o.value)) };
      }
      if (field.key === "topColor" || field.key === "bottomColor") {
        const { visibleWhen, ...control } = field;
        if (visibleWhen) return control;
      }
      if (field.key === "hairColor")
        return {
          ...field,
          visibleWhen: [
            {
              hair: [
                "buzz",
                "fade",
                "undercut",
                "quiff",
                "fringe",
                "crop",
                "swept",
                "bob",
                "long",
                "waves",
                "braid",
                "ponytail",
                "bun",
                "curly",
              ],
            },
          ],
        };
      return field;
    });
  const example = (name: string, description: string, patch: Partial<Species>): GalleryPreset => {
    const input: GalleryValues = {
      lod: "near",
      ...speciesDefaults,
      asymmetry: 0,
      bottom: "shorts",
      ...patch,
    };
    return {
      name,
      description,
      values: Object.fromEntries(
        controls.map(({ key }) => {
          const value = input[key];
          if (value === undefined) throw Error("Uninitialized native field " + key);
          return [key, value];
        }),
      ),
    };
  };
  return {
    id: "human-native",
    name: "Human · Studio mesh",
    category: "Characters",
    description:
      "Experimental native Studio topology. Edit faces, blend humanoid profiles, and test Scenurgy motion. Fitted sportswear only.",
    tags: ["Human", "Studio", "Anatomy", "Native", "Rig", "Человек", "Персонаж"],
    fields: controls,
    rigged: true,
    heavy: true,
    featured: true,
    presets: [
      example("Studio · male", "Original male frame in a close-fit tee.", {
        femininity: 0,
        hair: "crop",
        topColor: 0x375169,
        bottomColor: 0x242d39,
        eyeColor: 0x476259,
      }),
      example("Studio · female", "Original female frame, pulled back hair.", {
        femininity: 1,
        hair: "bun",
        hairColor: 0x392320,
        browColor: 0x4c3124,
        topColor: 0x784647,
        bottomColor: 0x303549,
        eyeColor: 0x593625,
      }),
      example("Distance runner", "Lean frame and shorter hair.", {
        femininity: 0.4,
        height: 1.81,
        fat: 0.11,
        muscle: 0.52,
        top: "tank",
        hair: "curly",
        hairColor: 0x221812,
        skinColor: 0x865441,
        eyeColor: 0x472f21,
        topColor: 0xa85f30,
      }),
      example("Soft build", "Soft tissue and local cheek edits.", {
        femininity: 0.88,
        height: 1.64,
        fat: 0.82,
        muscle: 0.21,
        cheeks: 0.8,
        jawWidth: 0.43,
        hair: "bob",
        hairColor: 0x713923,
        top: "longSleeve",
        bottom: "trousers",
      }),
      example("Sprinter", "More defined upper arms and legs.", {
        femininity: 0.08,
        muscle: 0.86,
        armSize: 0.67,
        calfSize: 0.62,
        thighSize: 0.68,
        hair: "fade",
        top: "tank",
        skinColor: 0xa1684e,
        topColor: 0x854432,
      }),
      ...portraits.map((row) => example(...row)),
      ...forms.map((row) => example(...row)),
    ],
    async build(values) {
      const { lod, ...input } = values,
        level = ["near", "mid", "far"].indexOf(String(lod));
      if (level < 0) throw Error("Invalid native detail");
      const raw = nativeInput({ ...input, shoes: "none" });
      const mixed = nativeFields.some(
        ({ key }) =>
          raw[key as keyof typeof mixDefaults] !== mixDefaults[key as keyof typeof mixDefaults],
      );
      const [{ buildGalleryProvider }, { linkNative, linkNativeSpecies }] = await Promise.all([
        import("@scenurgy/asset-sdk/gallery-provider"),
        import("./index"),
      ]);
      if (mixed)
        return withHeadControl(
          await buildGalleryProvider(
            { namespace: "characters", version: "0.0.2" },
            linkNativeSpecies,
            raw,
            level,
            1,
            optics(speciesPalette(raw, level)),
            undefined,
            "assembly",
          ),
        );
      const p = parameters(
        Object.fromEntries(Object.entries(raw).filter(([key]) => !Object.hasOwn(mixDefaults, key))),
      );
      return withHeadControl(
        await buildGalleryProvider(
          { namespace: "characters", version: "0.0.1" },
          linkNative,
          p,
          level,
          1,
          optics(palette(p, level)),
        ),
      );
    },
  };
}
