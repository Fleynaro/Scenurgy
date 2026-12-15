import type {
  GalleryBuildContext,
  GalleryBuilder,
  GalleryModel,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import {
  buildGalleryProvider,
  galleryArticulation,
  type GalleryFinish,
  type GalleryJoint,
} from "@scenurgy/asset-sdk/gallery-provider";
import { levels } from "../../shared/carrier-gallery";
import { platedAlloy } from "../../shared/plated-alloy";
import { front, mul, tau } from "../../shared/sheet-metal";
import { linkTriFighter } from "./builder";
import { origin, scale, sector } from "./drawing";
import { engineAxis } from "./drives";
import { paint, spokes, triSymbols, type Finish } from "./identity";
import { decodeTriParameters, triDefaults, triFields, type TriControls as P } from "./parameters";

const ratings = { glow: 2.6, ring: 0.86, eye: 1.15, star: 2.95 };
/** @param p - Intrinsic colour, polish and weathering, never scene light.
 * @returns Oxidised alloy and dielectric paint; hot and cold states use
 * separate ratings so a cold inspection can still be turned on at runtime. */
export function triFinishes(p: P) {
  const wear = p.wear / 100,
    shine = p.polish / 100;
  const enamel = (rgb: number): GalleryFinish => ({
    stock: "enamel",
    stockStrength: 0.75,
    rgb,
    metallic: 0.14,
    roughness: 0.62 - 0.31 * shine,
    weathering: wear,
    weatheringScale: 0.37,
    clearFinish: shine * 0.48,
  });
  const alloy = (rgb: number): GalleryFinish => ({
    ...platedAlloy(rgb, shine, wear * 0.68),
    stock: "metal",
    stockStrength: 0.61,
    weatheringScale: 0.4,
  });
  const lamp = (rgb: number, value: number, max: number) => ({
    rgb: value > 0 ? rgb : 0x292225,
    roughness: 0.22,
    emission: (max * value) / 100,
  });
  const coats: Record<Finish, GalleryFinish> = {
    armour: enamel(p.enamel),
    fascia: enamel(p.fascia),
    rim: alloy(p.rim),
    joint: alloy(p.joint),
    pale: enamel(p.pale),
    trim: alloy(p.trim),
    iron: alloy(0x48444a),
    copper: alloy(0x88695b),
    eye: lamp(p.eyeColor, p.eyeLight, ratings.eye),
    star: lamp(p.eyeColor, p.eyeLight, ratings.star),
    glow: lamp(p.glowColor, p.driveLight, ratings.glow),
    ring: lamp(p.glowColor, p.driveLight, ratings.ring),
  };
  return Object.fromEntries(
    Object.entries(coats).map(([id, value]) => [paint(id as Finish), value]),
  );
}
/** @returns Local inspection catalog only. World manifests are not repinned. */
export async function triInspectionManifest() {
  const { starWarsManifest } = await import("../../../worker-assets");
  return {
    ...starWarsManifest,
    version: "1.18.0-trifighter.1",
    symbols: [...starWarsManifest.symbols, ...triSymbols],
  };
}
/** @param p - Installed hardware. @param level - Representation number.
 * @returns Actual moving occurrences, never the whole craft. The eyes and
 * raised nose trim ride the face. The three engine axes are parallel but
 * physically offset; each fan has its own pivot. */
function controls(p: P, level: number) {
  const fullTurn = { initial: 0, durationTicks: 106, endpointLabels: ["0°", "360°"] } as const;
  const joints: GalleryJoint[] = [
    {
      ...fullTurn,
      id: "roll",
      label: "Rotate facial mask",
      motions: [{ root: "brow", kind: "hinge", axis: front, pivot: origin, radians: tau }],
    },
    {
      ...fullTurn,
      id: "rotor",
      label: "Gyroscope",
      motions: [{ root: "gyro", kind: "hinge", axis: front, pivot: origin, radians: tau }],
    },
  ];
  if (level < 2)
    joints.push({
      ...fullTurn,
      id: "fans",
      label: "Three drive rotors",
      durationTicks: 68,
      motions: spokes.flatMap((id) => {
        const pivot = mul(engineAxis(p, sector(id))(-303), scale(p));
        return Array.from({ length: p.fans }, (_, i) => ({
          root: id + ".drive.vane" + String(i),
          kind: "hinge" as const,
          axis: front,
          pivot,
          radians: tau,
        }));
      }),
    });
  return galleryArticulation(joints);
}
/** @param values - Complete gallery form, excluding the host's damage flag.
 * @param context - Independent geometry budget. @returns Validated worker
 * result with two separate light buses. Nothing is re-built on a live edit. */
async function build(values: GalleryValues, context?: GalleryBuildContext): Promise<GalleryModel> {
  const { lod = "near", ...raw } = values,
    p = decodeTriParameters(raw);
  const level = levels.findIndex((row) => row.value === lod);
  if (level < 0) throw RangeError("Invalid Tri-Fighter representation");
  const motion = controls(p, level);
  const model = await buildGalleryProvider(
    await triInspectionManifest(),
    linkTriFighter,
    p,
    level,
    p.detailSeed,
    triFinishes(p),
    undefined,
    "standard",
    (construction) => {
      motion.capture(construction);
    },
    context?.geometryQuality,
  );
  return {
    ...motion.publish(model),
    emissionControls: [
      {
        kind: "emission",
        id: "power",
        path: ["engines"],
        label: "Engine power",
        durationTicks: 32,
        initial: p.driveLight / 100,
        coldReflectance: 0.04,
        ratings: [
          { material: paint("glow"), emission: ratings.glow, rgb: p.glowColor },
          { material: paint("ring"), emission: ratings.ring, rgb: p.glowColor },
        ],
        parts: spokes.flatMap((id) => [id + ".drive.eye", id + ".drive.ring"]),
      },
      {
        kind: "emission",
        id: "power",
        path: ["mask"],
        label: "Optical lenses",
        durationTicks: 22,
        initial: p.eyeLight / 100,
        coldReflectance: 0.05,
        ratings: [
          { material: paint("eye"), emission: ratings.eye, rgb: p.eyeColor },
          ...(level < 2
            ? [{ material: paint("star"), emission: ratings.star, rgb: p.eyeColor }]
            : []),
        ],
        parts: ["mask.port", "mask.starboard"].flatMap((id) => [
          id + ".eye",
          ...(level < 2 ? [id + ".glint"] : []),
        ]),
      },
    ],
  };
}
/** @param name - Inspector title. @param description - Visible differences.
 * @param patch - All choices remain editable. @returns Full user controls. */
const preset = (name: string, description: string, patch: Partial<P> = {}) => ({
  name,
  description,
  values: { ...triDefaults, ...patch, lod: "near" },
});
export const triGallery = {
  id: "droid-tri-fighter",
  name: "Droid Tri-Fighter",
  category: "Vehicles",
  featured: true,
  description:
    "Autonomous spherical core in three split crescents, with a turning mask and recessed amber drives.",
  tags: [
    "Star Wars",
    "Separatist",
    "Droid Tri Fighter",
    "Tri-Fighter",
    "Spacecraft",
    "Starfighter",
    "CIS",
  ],
  fields: [
    ...triFields,
    {
      key: "lod",
      kind: "select",
      label: "Geometry detail",
      group: "Representation",
      options: levels,
    },
  ],
  presets: [
    preset(
      "Separatist · Coruscant",
      "Blue-violet armour, pale teeth and three raked orange drive wells.",
    ),
    preset("Patrol · Indigo", "Longer tips, strong contrast and a close crown.", {
      enamel: 0x243b6a,
      fascia: 0x4b5469,
      rim: 0xc2bfab,
      glowColor: 0xff9548,
      reach: 111,
      opening: 7,
      teeth: 5,
      wear: 19,
      radial: 105,
      combs: 6,
      detailSeed: 430,
    }),
    preset("Foundry · Cold", "Unlit stock with exposed brushed-metal shoulders and no markings.", {
      enamel: 0x949ea8,
      fascia: 0xb8b7b5,
      teeth: 0,
      roundels: false,
      eyeLight: 0,
      driveLight: 0,
      wear: 5,
      polish: 82,
      scallop: 18,
      width: 116,
      pitch: 111,
      bore: 111,
    }),
    preset("Salvage · Ochre", "Short worn arms, exposed ribbing, no outboard pulse trim.", {
      length: 4.85,
      enamel: 0x915330,
      fascia: 0xb69d76,
      reach: 88,
      radial: 92,
      opening: 14,
      combs: 12,
      wear: 83,
      polish: 12,
      teeth: 2,
      fins: false,
      brow: false,
      lancets: false,
      detailSeed: 1293,
    }),
  ],
  geometryQuality: true,
  build,
  buildGeometry: build,
} satisfies GalleryBuilder;
