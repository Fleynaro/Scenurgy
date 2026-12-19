import { boardCanopy, galleryArticulation, linkedLeaves } from "../../shared/articulation";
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
import { linkArc170 } from "./builder";
import { paint, arc170Symbols, type Finish } from "./identity";
import {
  decodeArc170Parameters,
  arc170Defaults,
  arc170Fields,
  type Arc170Controls,
} from "./parameters";
import { frame, sides } from "./frame";
import { blade } from "./wings";
import { mul } from "../../shared/sheet-metal";

/** @param p - Independent livery and circuit controls.
 * @returns Intrinsic stocks. Bare conductors use the existing plated alloy
 * response; coloured enamel remains a dielectric with restrained clearcoat.
 * Only apertures and indicator lenses emit. No sky or lamp light in pigment. */
export function arc170Finishes(p: Arc170Controls) {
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
export async function arc170InspectionManifest() {
  const { starWarsManifest } = await import("../../../worker-assets");
  return {
    ...starWarsManifest,
    version: "1.18.0-arc170.1",
    symbols: [...starWarsManifest.symbols, ...arc170Symbols],
  };
}
const example = (
  name: string,
  description: string,
  patch: Partial<Arc170Controls & AstromechControls>,
) => ({
  name,
  description,
  values: { ...arc170Defaults, ...astromechDefaults, ...patch, lod: "near" },
});
export const arc170Gallery = {
  id: "arc-170",
  name: "ARC-170 starfighter",
  category: "Vehicles",
  description:
    "Two independently opening cockpits, removable astromech and folding split radiators.",
  tags: [
    "Star Wars",
    "Galactic Republic",
    "ARC-170",
    "ARC-170 Starfighter",
    "Starfighter",
    "Astromech",
  ],
  featured: true,
  fields: [
    ...arc170Fields,
    ...astromechFields,
    {
      key: "lod",
      kind: "select",
      label: "Geometry detail",
      group: "Representation",
      options: levels,
    },
  ],
  // Old exported Models settings have no cockpit field. Restore their original static front station.
  previousSettings: [
    {
      fields: [
        ...arc170Fields.filter((f) => f.key !== "detailedCockpit"),
        ...astromechFields,
        {
          key: "lod",
          kind: "select",
          label: "Geometry detail",
          group: "Representation",
          options: levels,
        },
      ],
      additions: { detailedCockpit: false },
    },
  ],
  presets: [
    example(
      "Republic · Extended",
      "Separated radiator leaves, two empty tandem stations and a red-trimmed R2.",
      { customEnamel: true, droidAccent: 0xb3312c },
    ),
    example(
      "Republic · Boarding",
      "Hoods raised independently, gear down, radiators folded and drives idle.",
      {
        gear: true,
        canopy: 104,
        aftCanopy: 104,
        power: 0,
        foilAngle: 0,
        domeTurn: 32,
        customEnamel: true,
        droidAccent: 0xb3312c,
      },
    ),
    example("Hangar · Refit", "Empty well, pilot access only, clean cobalt livery.", {
      gear: true,
      canopy: 97,
      astromech: false,
      foilAngle: 0,
      power: 0,
      squadron: 0x304e7c,
      wear: 12,
      polish: 76,
    }),
    example(
      "Survey · Dusk",
      "Broad sweep with an amber band, navigation hatch unlatched and R7 installed.",
      {
        squadron: 0xb7672a,
        enamel: 0x697687,
        span: 23.7,
        sweep: 1.04,
        foilAngle: 31,
        aftCanopy: 17,
        droidSeries: "R7",
        domeTurn: -44,
      },
    ),
  ],
  /** @param values - Inspector edits. @returns Validated aircraft plus the separate optional child. */
  build: (values) => buildShip(values),
  buildGeometry: buildShip,
} satisfies GalleryBuilder;

/** @param values - Authored controls and camera distance.
 * @param context - Presentation-only geometry budget. Preserve the same
 * verified recipe, stage, joints and materials across device profiles.
 * @returns Fresh inspection geometry with the existing live controls. */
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
  // The cockpit is an optional close-range asset; at distance always restore the original LOD shape.
  if (lod !== "near") delete aircraft.detailedCockpit;
  const p = decodeArc170Parameters(aircraft),
    f = frame(p),
    level = levels.findIndex((e) => e.value === lod);
  // The centre wing is fixed; only the two leaves at each end of
  // the nacelle take part. Preserve the installed airframe datum rather
  // than changing deck clearance (a gear-dependent construction choice).
  const leaves = linkedLeaves(
    "radiators",
    "Split radiators",
    p.foilAngle / 38,
    38,
    sides.flatMap((side) =>
      sides.map((face) => ({
        root: (side < 0 ? "port" : "starboard") + ".wing." + (face < 0 ? "lower" : "upper"),
        pivot: mul(blade(f, p, side, face).point(0, 0, 0), f.k),
        direction: side * face,
      })),
    ),
  );
  const motion = galleryArticulation([
    ...f.stations.map((station, i) =>
      boardCanopy(
        station.id + ".hood",
        i === 0 ? "Pilot canopy" : "Navigator canopy",
        mul(station.pivot, f.k),
        [0, 0, 1],
        i === 0 ? p.canopy : p.aftCanopy,
        104,
        1,
        station.id + "-canopy",
      ),
    ),
    ...(!p.gear ? [leaves] : []),
  ]);
  const ship = await buildGalleryProvider(
    await arc170InspectionManifest(),
    linkArc170,
    p,
    level,
    416,
    arc170Finishes(p),
    undefined,
    "standard",
    (stock) => {
      motion.capture(stock);
    },
    context?.geometryQuality,
  );
  const assembled = withAstromech(motion.publish(ship), resident, mul(f.lip, f.k), f.k, level);
  const front = f.stations[0];
  if (!p.detailedCockpit || !p.interior || level !== 0 || !front) return assembled;
  // Resolve a genuinely emitted owner after material batching, not a possibly prefixed part guess.
  const owner = assembled.meshes
    .flatMap((m) => m.surfaces ?? [])
    .find((r) => (r.sourcePart ?? r.part).endsWith("pilot.live.screen.radar") && r.indexCount > 0);
  if (!owner) return assembled;
  return {
    ...assembled,
    cameraLocations: [
      ...(assembled.cameraLocations ?? []),
      {
        id: "arc-forward-instruments",
        label: "Recon pilot instruments",
        description:
          "Inside the forward greenhouse, above the paired engine grips and behind the three recessed readouts.",
        eye: mul(front.eye, f.k),
        target: mul(f.at(0, front.y - 0.01, front.z + 0.65), f.k),
        fov: 1.04,
        owners: [owner.part],
      },
    ],
  };
}
