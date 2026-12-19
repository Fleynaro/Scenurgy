import { boardCanopy, galleryArticulation } from "../../shared/articulation";
import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryValues,
  type GalleryBuildContext,
} from "@scenurgy/asset-sdk";
import { buildGalleryProvider, type GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import {
  astromechDefaults,
  astromechFields,
  type AstromechControls,
} from "../../shared/astromech-well";
import { withAstromech } from "../../shared/astromech-bay";
import { levels } from "../../shared/carrier-gallery";
import { platedAlloy } from "../../shared/plated-alloy";
import { linkYWing } from "./builder";
import { paint, yWingSymbols, type Finish } from "./identity";
import {
  decodeYWingParameters,
  yWingDefaults,
  yWingFields,
  type YWingControls,
} from "./parameters";
import { frame } from "./frame";
import { mul } from "../../shared/sheet-metal";

/** @param p - Independent livery and circuit controls.
 * @returns Intrinsic stocks. Bare conductors use the existing plated alloy
 * response; coloured enamel remains a dielectric with restrained clearcoat.
 * Only apertures and indicator lenses emit. No sky or lamp light in pigment. */
export function yWingFinishes(p: YWingControls) {
  const wear = p.wear / 100,
    gloss = p.polish / 100;
  const enamel = {
    metallic: 0.14,
    roughness: 0.69 - 0.42 * gloss,
    weathering: wear,
    weatheringScale: 12,
    clearFinish: 0.42 * gloss,
  };
  const lamp = { emission: p.panelLights * 0.022, roughness: 0.19, metallic: 0.08 };
  const coats: Record<Finish, GalleryFinish> = {
    // The cockpit is millipattered die-cast metal and matte grip rubber. These
    // are separate object-space materials, not baked panel art or floodlights.
    stationCasting: {
      stock: "metal",
      stockStrength: 0.33,
      rgb: 0x596068,
      metallic: 0.49,
      roughness: 0.48,
      weathering: 0.18 + wear * 0.37,
      weatheringScale: 42,
    },
    bellows: {
      rgb: 0x252728,
      roughness: 0.79,
      metallic: 0.02,
      weathering: 0.27,
      weatheringScale: 75,
    },
    smokedGlass: { rgb: 0x2a211e, roughness: 0.22, metallic: 0.16, clearFinish: 0.72 },

    ivory: { ...enamel, rgb: p.enamel },
    accent: { ...enamel, rgb: p.squadron },
    blue: { ...enamel, rgb: p.capColor },
    shell: { ...enamel, rgb: p.shellColor, metallic: 0.43 },
    steel: platedAlloy(0xa5a39d, gloss, wear),
    graphite: { rgb: 0x393d42, metallic: 0.45, roughness: 0.594, weathering: wear },
    cast: { ...enamel, rgb: p.frameColor, metallic: 0.38 },
    copper: platedAlloy(0xb26c45, gloss, wear),
    dark: { rgb: 0x15181e, roughness: 0.579, metallic: 0.17 },
    pad: { rgb: p.cushion, roughness: 0.797 },
    glass: {
      rgb: p.glassColor,
      opacity: p.opacity / 100,
      roughness: 0.134,
      metallic: 0.09,
      clearFinish: 0.75,
    },
    red: { ...lamp, rgb: 0xd81217 },
    amber: { ...lamp, rgb: 0xff9a33 },
    display: { ...lamp, rgb: 0x419dac },
    exhaust: {
      rgb: p.power > 0 ? p.glowColor : 0x231a1b,
      emission: p.power * 0.039,
      roughness: 0.4,
    },
  };
  return Object.fromEntries(
    Object.entries(coats).map(([id, value]) => [paint(id as Finish), value]),
  );
}
/** @returns Inspection metadata only. Separate from the retained World install. */
export async function yWingInspectionManifest() {
  const { starWarsManifest } = await import("../../../worker-assets");
  return {
    ...starWarsManifest,
    version: "1.18.0-ywing.1",
    symbols: [...starWarsManifest.symbols, ...yWingSymbols],
  };
}
const example = (
  name: string,
  description: string,
  patch: Partial<YWingControls & AstromechControls>,
) => ({
  name,
  description,
  values: { ...yWingDefaults, ...astromechDefaults, ...patch, lod: "near" },
});
export const yWingGallery = {
  id: "y-wing",
  name: "BTL-A4 Y-wing starfighter",
  category: "Vehicles",
  description:
    "Single-seat command pod, removable astromech, exposed machinery and twin open rail nacelles.",
  tags: ["Star Wars", "Rebel Alliance", "Y-wing", "BTL-A4", "Starfighter", "Astromech"],
  featured: true,
  fields: [
    ...yWingFields,
    ...astromechFields,
    {
      key: "lod",
      kind: "select",
      label: "Geometry detail",
      group: "Representation",
      options: levels,
    },
  ],
  presets: [
    example(
      "Gold · Patrol",
      "Golden shoulder stripes, weathered conduits and an independent R2-D2 in the well.",
      {},
    ),
    example("Gold · Boarding", "Raised canopy, three grounded shoes and idle drives.", {
      gear: true,
      canopy: 80,
      power: 0,
      domeTurn: 36,
    }),
    example("Blue · Refit", "Narrower enamel pod with its astromech lifted out.", {
      gear: true,
      canopy: 49,
      astromech: false,
      squadron: 0x286299,
      span: 6.45,
      noseWidth: 3.29,
      rails: 3,
      fragments: false,
      wear: 23,
      polish: 62,
      power: 0,
    }),
    example("Copper · Recon", "Compact span, copper wings, wide coils and custom astromech trim.", {
      squadron: 0xb55836,
      capColor: 0x6c4039,
      span: 6.6,
      rails: 5,
      ringSize: 93,
      vanes: false,
      customEnamel: true,
      droidAccent: 0xc95c35,
      domeTurn: -31,
    }),
    example(
      "Gold Leader - live flight deck",
      "Fitted instruments, control column and throttle; signals come from SpaceSim.",
      { detailedCockpit: true },
    ),
  ],
  /** @param values - Inspector edits. @returns Validated aircraft plus the separate optional child. */
  build: (values) => buildShip(values),
  buildGeometry: buildShip,
} satisfies GalleryBuilder;

/** @param values - Authored card values, including the separate resident.
 * @param context - Viewer-only curve/detail budget; never changes the
 * sealed airframe or the astromech, material tier, seed or distance LOD. */
async function buildShip(values: GalleryValues, context?: GalleryBuildContext) {
  const { lod = "near", ...raw } = values,
    resident = { ...astromechDefaults },
    aircraft: Record<string, number | boolean | string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (Object.hasOwn(resident, key)) Object.assign(resident, { [key]: value });
    else aircraft[key] = value;
  }
  checkedGalleryValues({ fields: astromechFields }, resident);
  // An empty refit should admit the full chassis through the aperture.
  if (!resident.astromech) aircraft.retainer = false;
  const p = decodeYWingParameters(aircraft),
    f = frame(p),
    level = levels.findIndex((e) => e.value === lod);
  const motion = galleryArticulation([
    boardCanopy("canopy", "Canopy", mul(f.hinge, f.k), [1, 0, 0], p.canopy, 80, -1),
  ]);
  const ship = await buildGalleryProvider(
    await yWingInspectionManifest(),
    linkYWing,
    p,
    level,
    416,
    yWingFinishes(p),
    undefined,
    "standard",
    (construction) => {
      motion.capture(construction);
    },
    context?.geometryQuality,
  );
  const equipped = await withAstromech(motion.publish(ship), resident, mul(f.lip, f.k), f.k, level);
  return p.detailedCockpit && p.interior && level < 2
    ? {
        ...equipped,
        cameraLocations: [
          {
            id: "live-cockpit",
            label: "Pilot: instrument panel",
            description: "The fitted flight deck from the actual pilot eye.",
            eye: mul(f.eye, f.k),
            target: mul(f.at(0, 0.236, 5.08), f.k),
            fov: 0.86,
            owners: ["live.screen.target"],
          },
        ],
      }
    : equipped;
}
