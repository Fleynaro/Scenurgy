import type { GalleryBuildContext, GalleryValues } from "@scenurgy/asset-sdk";
import { boardCanopy, galleryArticulation } from "../../shared/articulation";
import { checkedGalleryValues, type GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildGalleryProvider, type GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import {
  astromechDefaults,
  astromechFields,
  type AstromechControls,
} from "../../shared/astromech-well";
import { withAstromech } from "../../shared/astromech-bay";
import { levels } from "../../shared/carrier-gallery";
import { platedAlloy } from "../../shared/plated-alloy";
import { linkDelta7 } from "./builder";
import { paint, delta7Symbols, type Finish } from "./identity";
import {
  decodeDelta7Parameters,
  delta7Defaults,
  delta7Fields,
  type Delta7Controls,
} from "./parameters";
import { frame } from "./frame";
import { mul } from "../../shared/sheet-metal";

/** @param p - Independent livery and circuit controls.
 * @returns Intrinsic stocks. Bare conductors use the existing plated alloy
 * response; coloured enamel remains a dielectric with restrained clearcoat.
 * Only apertures and indicator lenses emit. No sky or lamp light in pigment. */
export function delta7Finishes(p: Delta7Controls) {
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
    brass: { ...enamel, rgb: p.capColor },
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
export async function delta7InspectionManifest() {
  const { starWarsManifest } = await import("../../../worker-assets");
  return {
    ...starWarsManifest,
    version: "1.18.0-delta7.1",
    symbols: [...starWarsManifest.symbols, ...delta7Symbols],
  };
}
const example = (
  name: string,
  description: string,
  patch: Partial<Delta7Controls & AstromechControls>,
) => ({
  name,
  description,
  values: {
    ...delta7Defaults,
    ...astromechDefaults,
    customEnamel: true,
    droidAccent: 0x9a2131,
    ...patch,
    lod: "near",
  },
});
export const delta7Gallery = {
  id: "delta-7",
  name: "Delta-7 Jedi Starfighter",
  category: "Vehicles",
  description:
    "Low triangular airframe, side-opening pilot station and an exchangeable port or axial astromech.",
  tags: ["Star Wars", "Jedi Order", "Delta-7", "Aethersprite", "Starfighter", "Astromech"],
  featured: true,
  fields: [
    ...delta7Fields,
    ...astromechFields,
    {
      key: "lod",
      kind: "select",
      label: "Geometry detail",
      group: "Representation",
      options: levels,
    },
  ],
  geometryQuality: true,
  previousSettings:[{fields:[...delta7Fields.filter(f=>f.key!=="detailedCockpit"),...astromechFields,{key:"lod",kind:"select",label:"Geometry detail",group:"Representation",options:levels}],additions:{detailedCockpit:false}}],
  presets: [
    example("Jedi · Scarlet", "Ivory spine, scarlet wing panels and port-mounted R2 chassis.", {}),
    example("Temple · Boarding", "Raised starboard canopy, landed and powered down.", {
      canopy: 100,
      gear: true,
      power: 0,
      domeTurn: 32,
    }),
    example(
      "Sunburst · Axial refit",
      "Graphite wing, yellow spine and a moved full-size receiver.",
      {
        central: true,
        inverse: true,
        enamel: 0x777d85,
        squadron: 0xf2be32,
        capColor: 0xf2bd22,
        customEnamel: false,
        wear: 77,
        polish: 22,
        fin: 1.18,
        span: 5.31,
        opacity: 68,
      },
    ),
    example(
      "Hangar · Inspection",
      "Removable retainers and resident lifted out, three shoes on deck.",
      { astromech: false, gear: true, power: 0 },
    ),
    example(
      "Cerulean · Courier",
      "Broad wing, smaller engines and bright blue-white paint with an R5.",
      {
        squadron: 0x23548e,
        span: 5.69,
        chord: 0.5,
        radius: 0.297,
        wear: 18,
        polish: 76,
        stripe: 48,
        droidSeries: "R5",
        customEnamel: false,
      },
    ),
  ],
  /** @param values - Inspector edits. @returns Validated aircraft plus the separate optional child. */
  build: (values) => buildShip(values),
  buildGeometry: buildShip,
} satisfies GalleryBuilder;

/** @param values - Checked recipe and independent child options.
 * @param context - Optional mesh quality; kept out of the airframe recipe.
 * @returns A single furnished model. The same control and socket pass runs
 * on every tier, so installing a finer fascia cannot drop live mechanisms. */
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
  const p = decodeDelta7Parameters(aircraft),
    f = frame(p),
    level = levels.findIndex((e) => e.value === lod);
  const motion = galleryArticulation([
    boardCanopy("canopy", "Canopy", mul(f.hinge, f.k), [0, 0, 1], p.canopy, 100, -1),
  ]);
  const ship = await buildGalleryProvider(
    await delta7InspectionManifest(),
    linkDelta7,
    p,
    level,
    407,
    delta7Finishes(p),
    undefined,
    "standard",
    (stock) => {
      motion.capture(stock);
    },
    context?.geometryQuality,
  );
  const equipped=motion.publish(ship);
  return withAstromech(p.detailedCockpit && p.interior && level<2 ? {...equipped,cameraLocations:[{id:"aethersprite-instruments",label:"Pilot instruments",description:"The split Aethersprite wheel and the navigation scope beneath the single bubble.",eye:mul(f.eye,f.k),target:mul(f.at(0,.331,-1.68),f.k),fov:1.04,owners:["aethersprite.live.stick"]}]} : equipped,resident,mul(f.lip,f.k),f.k,level);
}
