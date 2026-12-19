import { boardCanopy, galleryArticulation, linkedLeaves } from "../../shared/articulation";
import { cabin, frame } from "./frames";
import { mul } from "../../shared/sheet-metal";
import type { GalleryBuilder, GalleryValues, GalleryBuildContext } from "@scenurgy/asset-sdk";
import { buildGalleryProvider, type GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import {
  astromechFields,
  astromechDefaults,
  type AstromechControls,
} from "../../shared/astromech-well";
import { withAstromech } from "../../shared/astromech-bay";
import { xWingAnchors } from "./construction";
import { scale, sides } from "./surfaces";
import { levels } from "../../shared/carrier-gallery";
import { platedAlloy } from "../../shared/plated-alloy";
import { linkXWing } from "./builder";
import { paint, xWingSymbols, type Finish } from "./identity";
import {
  decodeXWingParameters,
  xWingDefaults,
  xWingFields,
  type XWingControls,
} from "./parameters";

/** @param p - Pigment, wear and light controls. @returns Intrinsic PBR stocks.
 * Microwear is sampled in object space. Only the four drive apertures and
 * local instrument indicators emit; there are no highlights in the albedo. */
export function xWingFinishes(p: XWingControls) {
  const wear = p.wear / 100,
    gloss = p.polish / 100;
  const lacquer = {
    metallic: 0.16,
    roughness: 0.59 - 0.3 * gloss,
    weathering: wear,
    weatheringScale: 13,
    clearFinish: gloss * 0.42,
  };
  const indicator = { metallic: 0.04, roughness: 0.24, emission: p.instruments * 0.018 };
  const coats: Record<Finish, GalleryFinish> = {
    // The cockpit is millipattered die-cast metal and matte grip rubber. These
    // are separate object-space materials, not baked panel art or floodlights.
    stationCasting: {
      stock: "metal",
      stockStrength: 0.33,
      rgb: 0x6a6158,
      metallic: 0.49,
      roughness: 0.48,
      weathering: 0.18 + wear * 0.37,
      weatheringScale: 42,
    },
    bellows: {
      rgb: 0x242321,
      roughness: 0.79,
      metallic: 0.02,
      weathering: 0.27,
      weatheringScale: 75,
    },
    smokedGlass: { rgb: 0x192521, roughness: 0.22, metallic: 0.16, clearFinish: 0.72 },

    hull: { rgb: p.bodyColor, ...lacquer },
    plate: { rgb: p.patchColor, ...lacquer, metallic: 0.33 },
    red: { rgb: p.paintColor, ...lacquer },
    gold: { rgb: p.trimColor, ...lacquer },
    iron: platedAlloy(0x6a6661, gloss, wear),
    rim: { rgb: p.frameColor, roughness: 0.46, metallic: 0.44 },
    black: { rgb: 0x141719, roughness: 0.66, metallic: 0.21 },
    seat: { rgb: p.seatColor, roughness: 0.89 },
    glass: {
      rgb: p.glassColor,
      roughness: 0.118,
      clearFinish: 0.92,
      metallic: 0.135,
      opacity: p.opacity / 100,
    },
    glow: {
      rgb: p.exhaust > 0 ? p.glowColor : 0x271f23,
      roughness: 0.24,
      emission: p.exhaust * 0.037,
    },
    cyan: { rgb: 0x43c4d4, ...indicator },
    amber: { rgb: 0xf7ab39, ...indicator },
    redLight: { rgb: 0xf02a16, ...indicator },
  };
  return Object.fromEntries(
    Object.entries(coats).map(([key, value]) => [paint(key as Finish), value]),
  );
}
/** @returns Isolated Models composition, not a silent migration of the
 * installed worker or its save lock. The independent public provider can
 * also be linked by a host with the same vocabulary. */
export async function xWingInspectionManifest() {
  const { starWarsManifest } = await import("../../../worker-assets");
  return {
    ...starWarsManifest,
    version: "1.18.0-xwing.1",
    symbols: [...starWarsManifest.symbols, ...xWingSymbols],
  };
}
const preset = (
  name: string,
  description: string,
  patch: Partial<XWingControls & AstromechControls>,
) => ({
  name,
  description,
  values: { ...xWingDefaults, ...astromechDefaults, ...patch, lod: "near" },
});
export const xWingGallery = {
  id: "x-wing",
  name: "T-65 X-wing starfighter",
  category: "Vehicles",
  description:
    "Four synchronized split S-foils, sliding pilot seat, instrument banks, rear-hinged canopy and telescoping supports.",
  tags: ["Star Wars", "Rebel Alliance", "X-wing", "T-65", "S-foils", "Starfighter"],
  featured: true,
  fields: [
    ...xWingFields,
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
    preset("Red Five · Deployed", "Worn enamel, five squadron bars and extended S-foils.", {}),
    preset("Hangar · Boarding", "Folded wings, three supports, a raised canopy and idle drives.", {
      gear: true,
      opening: 0,
      canopy: 63,
      exhaust: 0,
    }),
    preset(
      "Blue · Cruise",
      "Narrow span, bare service socket, closed canopy and a half-open wing pair.",
      {
        paintColor: 0x245c9b,
        bands: 3,
        wear: 32,
        polish: 71,
        span: 10.7,
        tipChord: 1.78,
        opening: 44,
        astromech: false,
        collar: false,
      },
    ),
    preset(
      "Gold · Maintenance",
      "Parked with deployed foils, high stance and short, unadorned tips.",
      {
        gear: true,
        opening: 82,
        canopy: 71,
        glowColor: 0xffb943,
        exhaust: 0,
        paintColor: 0xebac37,
        bands: 2,
        spires: false,
        stance: 2.05,
        wear: 26,
        span: 12.92,
      },
    ),
    preset(
      "Red Five - live flight deck",
      "Fitted instruments, control column and throttle; signals come from SpaceSim.",
      { detailedCockpit: true },
    ),
  ],
  /** @param values - Editor controls, optionally a sparse assignment.
   * @returns Prepared and SDK-validated geometry for one representation. */
  build: (values) => buildShip(values),
  buildGeometry: buildShip,
} satisfies GalleryBuilder;

/** @param values - Authored airframe and independent droid controls.
 * @param context - Optional per-materialization tessellation budget.
 * @returns One verified ship; geometry quality never enters its recipe. */
async function buildShip(values: GalleryValues, context?: GalleryBuildContext) {
  const { lod = "near", ...controls } = values;
  // Route resident controls to the independent droid. The strict
  // airframe decoder must still reject genuinely unknown keys.
  const resident = { ...astromechDefaults },
    params: Record<string, string | boolean | number> = {};
  for (const [key, value] of Object.entries(controls)) {
    if (Object.hasOwn(astromechDefaults, key)) Object.assign(resident, { [key]: value });
    else params[key] = value;
  }
  const p = decodeXWingParameters(params),
    lodIndex = levels.findIndex((level) => level.value === lod);
  const f = frame(p);
  // In a parked drawing the lower nacelles support the weight of the
  // fuselage. They cannot roll their feet through the deck. In flight
  // each foil transports its own engine, lens, trim and tip as one body.
  const foils = linkedLeaves(
    "s-foils",
    "S-foils",
    p.opening / 100,
    p.spread,
    sides.flatMap((side) =>
      sides.map((bank) => {
        const plane = f.foil(side, bank);
        return {
          root: plane.id,
          pivot: mul(plane.at(0, 0, 0), scale(p)),
          direction: side * bank,
        };
      }),
    ),
  );
  const motion = galleryArticulation([
    boardCanopy("canopy", "Canopy", mul(cabin(p, f).pivot, scale(p)), [1, 0, 0], p.canopy, 90, -1),
    ...(!p.gear ? [foils] : []),
  ]);
  const ship = await buildGalleryProvider(
    await xWingInspectionManifest(),
    linkXWing,
    p,
    lodIndex,
    65,
    xWingFinishes(p),
    undefined,
    "standard",
    (construction) => {
      motion.capture(construction);
    },
    context?.geometryQuality,
  );
  const equipped = await withAstromech(
    motion.publish(ship),
    resident,
    xWingAnchors(p).lip.position,
    scale(p),
    lodIndex,
  );
  return p.detailedCockpit && p.interior && lodIndex < 2
    ? {
        ...equipped,
        cameraLocations: [
          {
            id: "live-cockpit",
            label: "Pilot: instrument panel",
            description: "The fitted flight deck from the actual pilot eye.",
            eye: mul(cabin(p, f).eye, scale(p)),
            target: mul(f.point(0, 0.27, 0.823), scale(p)),
            fov: 0.86,
            owners: ["live.screen.target"],
          },
        ],
      }
    : equipped;
}
