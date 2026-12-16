import {
  galleryPracticals,
  type GalleryBuilder,
  type GalleryBuildContext,
  type GalleryGeometryQuality,
  type GalleryStage,
  type GalleryTextureQuality,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { galleryArticulation } from "@scenurgy/asset-sdk/gallery-provider";
import type { Vec3 } from "@scenurgy/contracts";
import { fabricate } from "../../../shared/deck-vehicle/fabricate";
import type { Level } from "../../../shared/deck-vehicle/controls";
import { family } from "./identity";
import { decode, defaults, fields, type AatControls, type Recipe } from "./parameters";
export { aatSymbols } from "./identity";
export { defaults as aatDefaults, decode as decodeAat, type AatControls } from "./parameters";

/** @param patch - Independent geometry and finish edits, never a style flag.
 * @param quality - Pigment resolution. @param geometry - Local inspection
 * budget. @returns New material batches, static shell contact, and an
 * independently controllable lid. This is a Models asset, not a game host. */
export async function buildAat(
  patch: Partial<AatControls> = {},
  quality: GalleryTextureQuality = "standard",
  geometry: GalleryGeometryQuality = "standard",
) {
  const params = decode(patch);
  const level = (geometry === "eco" ? Math.max(1, params.lod) : params.lod) as Level;
  const p: Recipe = { ...params, padLength: 1, padWidth: 1, standHeight: 0, lod: level };
  // The geometry library is intentionally cold on catalog enumeration.
  const [{ survey, exterior, local }, { access, pivot }, { cabin }, { finishing }, { fascia }] =
    await Promise.all([
      import("./shell"),
      import("./hatch"),
      import("./interior"),
      import("./finish"),
      import("./fascia"),
    ]);
  const stock = await survey(level);
  const stretch: Vec3 = [p.width, p.height, p.length];
  const scaled = ([x, y, z]: Vec3): Vec3 => [
    x * p.width * p.scale,
    y * p.height * p.scale,
    z * p.length * p.scale,
  ];
  // Source envelope, rounded outward by less than a millimetre for
  // width and length. Height includes the two independent roof silhouettes.
  const nominal: Vec3 = [7.8, 4.634, 9.769];
  const base = await fabricate(
    "aat",
    [0, 0, 0],
    0,
    p,
    family,
    {
      size: [nominal[0] * p.width, nominal[1] * p.height, nominal[2] * p.length],
      stretch,
      nominal,
    },
    (m) => {
      exterior(m, stock);
      fascia(m, geometry);
      access(m, geometry);
      cabin(m, geometry);
    },
  );
  const joint = galleryArticulation([
    {
      id: "roof-hatch",
      label: "Roof hatch",
      initial: 0,
      durationTicks: Math.round(60 * p.seconds),
      endpointLabels: ["Closed", "Open"],
      motions: [
        {
          root: "aat.roof.lid",
          kind: "hinge",
          axis: [1, 0, 0],
          pivot: scaled(pivot),
          radians: (p.lidAngle * Math.PI) / 180,
        },
      ],
    },
  ]);
  joint.capture(base.construction);
  // Keep source material ranges when the viewer splits the moving
  // roof from its fixed neighbours. The stock deck exporter provides
  // the slot and owner; add the actual typed substance, not a tint guess.
  const types = new Map(base.construction.parts.map((r) => [r.id, r.type]));
  const slots = new Map(base.construction.slots.map((r) => [r.id, r]));
  const coat = finishing(p, quality);
  const meshes = base.meshes.flatMap((draw) => {
    if (!draw.surfaces) throw Error("Unlabelled AAT mesh");
    const surfaces = draw.surfaces.map((r) => {
      const slot = slots.get(r.slot);
      if (!slot || slot.part !== r.part) throw Error("Mismatched AAT surface");
      const partType = types.get(slot.part);
      if (!partType) throw Error("Missing AAT part");
      return { ...r, partType, substance: slot.substance };
    });
    return coat({ ...draw, surfaces });
  });
  const lamps = galleryPracticals({ meshes }, family.key("finish.light"), 1.06 * p.scale, [
    scaled(local(0, 3.47, -4.56)),
    scaled(local(-0.32, 2.644, -1.456)),
  ]);
  const stage: GalleryStage = {
    profile: "deck",
    lights: lamps,
    ...(p.section
      ? {
          camera: [
            ...scaled(local(7.6, 3.92, -2.48)),
            ...scaled(local(0, 2.63, -3.04)),
            0.724,
          ] as const,
        }
      : {}),
  };
  const facts = { ...base.facts, Draws: meshes.length };
  const projected = joint.publish({ meshes, stage, facts });
  return {
    ...base,
    facts,
    meshes,
    stage,
    ...(projected.mechanisms ? { mechanisms: projected.mechanisms } : {}),
  };
}

/** @param name - Editable example. @param description - Visual intent.
 * @param patch - Same controls as user edits. @returns A full recipe. */
const preset = (name: string, description: string, patch: Partial<AatControls> = {}) => ({
  name,
  description,
  values: { ...defaults, ...patch },
});
/** @param values - Complete Models recipe. @param quality - Texel budget.
 * @param context - Device geometry ceiling. @returns An inspectable vehicle. */
const inspect = (
  values: GalleryValues,
  quality: GalleryTextureQuality,
  context?: GalleryBuildContext,
) => buildAat(values as Partial<AatControls>, quality, context?.geometryQuality);
export const aatGallery: GalleryBuilder = {
  id: "aat",
  name: "AAT · Trade Federation",
  category: "Vehicles",
  description:
    "Two-level cabin and opening roof hatch. Adapted exterior: -Star Wars- AAT by ARKON MAREK (ARKON-83), CC BY 4.0. New procedural finishes.",
  tags: [
    "Star Wars",
    "AAT",
    "Trade Federation",
    "Naboo",
    "vehicle",
    "hatch",
    "люк",
    "ААТ",
    "ARKON-83",
  ],
  fields,
  geometryQuality: true,
  heavy: true,
  presets: [
    preset("Naboo ochre", "Warm enamel, deep bronze skirt and cool interior."),
    preset("Cabin section", "Inspect the upper observer seat and lower crew deck from the side.", {
      section: 1,
    }),
    preset("Blue slate", "Wider blue shell, pale trim and amber instruments.", {
      seed: 207,
      width: 1.08,
      height: 1.05,
      shellTint: 0x677f96,
      trimTint: 0xbcbebd,
      jointTint: 0x273139,
      lightTint: 0xffad60,
      wear: 0.24,
      ribs: 8,
      lamps: 4,
    }),
    preset("Dust and oxide", "Weathered shell, shorter lower body, deep rust trim.", {
      seed: 980,
      wear: 0.91,
      dirt: 0.87,
      gloss: 0.12,
      length: 0.93,
      trimTint: 0x884429,
      shellTint: 0xb59872,
      armrests: 0,
      lidAngle: 98,
      seconds: 1.7,
    }),
  ],
  build: (v) => inspect(v, "standard"),
  buildGeometry: (v, c) => inspect(v, "standard", c),
  buildInspection: inspect,
};
