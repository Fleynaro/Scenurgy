import { interiorControl, occupiedRecipe } from "../interiors/controls";
import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { count, m, choice, range, colour, windowUse } from "../fields";
import { decodeHistoric, fields as sharedFields, type Historic } from "../historic/parameters";

// Only fabrication parameters from the common flashings, portals, condition
// model and domes enter this card. In particular, no residential style switch
// or unrelated setting such as a hipped roof is accepted.
const shared = [
  "finish",
  "baseFinish",
  "courses",
  "joint",
  "crossJoints",
  "sill",
  "reveal",
  "frame",
  "replacement",
  "doorWidth",
  "doorHeight",
  "arch",
  "jamb",
  "landing",
  "step",
  "tread",
  "openingHeight",
  "groundWidth",
  "groundRise",
  "upperRise",
  "lights",
  "fanRays",
  "transom",
  "surround",
  "cupolas",
  "drum",
  "radius",
  "dome",
  "bulge",
  "lantern",
  "spire",
  "ribs",
  "abandonment",
  "cracks",
  "fissure",
  "shattered",
  "missing",
  "boards",
  "scars",
  "age",
  "grime",
  "wear",
  "repairs",
  "scatter",
  "rust",
  "glassHaze",
  "roughness",
  "wallColour",
  "baseColour",
  "upperColour",
  "stoneColour",
  "trimColour",
  "plinthColour",
  "frameColour",
  "timberColour",
  "glassColour",
  "roofColour",
  "metalColour",
  "doorColour",
] as const satisfies readonly (keyof Historic)[];
// The upper stack is referenced to the site origin. The podium wraps it
// asymmetrically so moving a terrace never slides windows around on the tower.
const mass = {
  interior: interiorControl,
  bays: count("Upper front bays", 8, 3, 32),
  endBays: count("Upper end bays", 4, 2, 9),
  bayWidth: m("Bay pitch", 3.8, 2.8, 6, 0.05),
  depth: m("Slab depth", 16, 11, 38, 0.1),
  floors: count("Storeys including lobby", 7, 2, 24),
  plinth: m("Street threshold", 0.39, 0.14, 1.8),
  groundHeight: m("Entrance storey", 4.6, 3.4, 7, 0.05),
  storeyHeight: m("Typical storey", 3.35, 3, 5.4, 0.05),
  podiumFloors: count("Podium storeys", 1, 1, 4),
  westBays: count("Podium extension −X", 1, 0, 6),
  eastBays: count("Podium extension +X", 1, 0, 6),
  forecourt: m("Front podium projection", 2.9, 0, 14, 0.1),
  yard: m("Rear podium projection", 0.8, 0, 12, 0.1),
  terrace: m("Podium fascia height", 0.37, 0.12, 0.84),
  entranceOffset: count("Entrance shift in podium bays", 0, -16, 16),
  entrancePeriod: count("Repeat entrance every N bays · 0 once", 0, 0, 15),
  canopy: m("Canopy reach · 0 off", 2.9, 0, 7, 0.05),
  canopyWidth: range("Canopy width in bays", 2.4, 0.8, 5, 0.05),
  canopyBand: m("Canopy fascia", 0.36, 0.08, 0.8),
  postRadius: m("Canopy post radius · 0 cantilever", 0.14, 0, 0.32),
};
const envelope = {
  streetUse: windowUse("Ground floor window use", "civic"),
  upperUse: windowUse("Upper floor window use", "office"),
  openingWidth: m("Upper clear span", 2.52, 0.8, 5.2, 0.02),
  podiumWidth: range("Mezzanine width / bay", 0.76, 0.25, 0.91),
  podiumSill: m("Shop sill", 0.32, 0.1, 1.15),
  rusticated: count("Bonded storeys from bottom", 1, 0, 24),
  blankReturns: count("Blind end bays from rear", 0, 0, 9),
  bandStart: count("First cladding stripe (storey)", 2, 1, 24),
  bandRepeat: count("Stripe interval · 0 off", 0, 0, 10),
  stripe: m("Cladding stripe height", 0.34, 0.08, 0.64),
  finEvery: count("Vertical blade interval · 0 off", 2, 0, 10),
  finWidth: m("Blade face", 0.24, 0.06, 0.9),
  finDepth: m("Blade projection", 0.39, 0.08, 1.15),
  finInset: m("Blade setback from roof", 0.2, 0, 5, 0.1),
  twin: range("Paired shaft separation", 0),
  orderRound: range("Rounded shafts", 0),
  pierBays: count("Solid end cores (bays per edge)", 0, 0, 3),
  pierWidth: range("Light width in end cores", 0.28, 0.12, 0.6),
  pierDepth: m("End core relief", 0.6, 0, 1.45, 0.05),
  cooling: range("Retrofit condenser incidence", 0.09),
  condWidth: m("Condenser width", 0.83, 0.58, 1.16),
  bowEvery: count("First and subsequent bow bays · 0 off", 0, 0, 9),
  bowDepth: m("Bay projection", 1.1, 0.15, 2.2),
  bowStart: count("First bow storey", 3, 2, 24),
};
const screen = {
  filterContrast: range("Tint of punched panes relative to curtain", 0),
  screenFirst: count("First curtain bay from −X · 1 based", 2, 1, 32),
  screenWidth: count("Curtain span · 0 off", 2, 0, 32),
  screenPeriod: count("Repeat every N bays · 0 once", 4, 0, 32),
  screenStart: count("First curtain storey", 2, 1, 24),
  screenEnd: count("Last curtain storey", 24, 1, 24),
  screenDepth: m("Projection of glass wall", 0.34, 0, 1.5, 0.02),
  backScreen: count("Repeat curtain rhythm at rear · 1 yes", 0, 0, 1),
  screenLights: count("Vertical glass divisions", 3, 1, 7),
  screenRows: count("Horizontal glass divisions", 2, 1, 4),
  mullion: m("Pressure cap width", 0.075, 0.04, 0.15, 0.005),
  spandrel: m("Opaque insulated band", 0.63, 0.12, 1.4),
  projection: m("Projected window band at plinth", 0.12, 0, 0.6),
  endDecks: count("Balcony returns · 1 right, 2 both", 0, 0, 2),
  deckBays: count("Occupied end bays from front", 2, 1, 9),
  deckDepth: m("End balcony depth", 0.91, 0.6, 2),
  parapet: m("Balcony guard height", 1, 0.86, 1.3),
  glassRails: count("Guard infill · 0 coated metal, 1 smoked glass", 1, 0, 1),
};
const rooftop = {
  attic: m("Attic band above top light", 0.65, 0.18, 4.8),
  coping: m("Projecting roof edge", 0.25, 0.08, 0.8),
  ventEvery: count("Vent interval in attic · 0 off", 0, 0, 8),
  liftBays: count("Roof plant width in bays · 0 off", 2, 0, 8),
  liftRise: m("Lift overrun height", 2.4, 0.6, 6),
  liftPosition: range("Plant position from left to right", 0.58),
  header: choice("Roof lettering", "none", "ОТЕЛЬ", "РОССИЯ", "БАНК", "ОФИС", "ЦЕНТР"),
  letterRise: m("Letter height", 1.6, 0.55, 3.4, 0.05),
  letterGap: range("Extra letter spacing", 0.18),
  enamelGloss: range("Enamel clear coat", 0.68),
  enamelColour: colour("Opaque spandrel panels", 0x344658),
};
const schema = { ...mass, ...envelope, ...screen, ...rooftop };
type Values = { readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"] };
export type Civic = Omit<Values,"interior"> & { readonly interior?:boolean } & Pick<Historic, (typeof shared)[number]>;
const kit = decodeHistoric({}),
  paints: Partial<Civic> = {
    wallColour: 0xe4dcd3,
    baseColour: 0x8a888a,
    upperColour: 0x7b8386,
    doorColour: 0x51453e,
    trimColour: 0xd8d2c8,
    frameColour: 0xcfd5d4,
    metalColour: 0x595963,
    glassColour: 0x536b87,
    replacement: 1,
    cracks: 0.02,
    scars: 0.05,
    abandonment: 0.04,
    upperRise: 0,
    groundRise: 0,
    arch: 0,
    groundWidth: 0.76,
    openingHeight: 1.91,
    surround: 0,
    age: 0.19,
    glassHaze: 0.08,
    rust: 0.12,
  };
const defaults = Object.fromEntries<string | number | boolean>([
  ...Object.entries(schema).map(([k, f]) => [k, f.initial] as const),
  ...shared.map((k) => [k, paints[k] ?? kit[k]] as const),
]);
/** Numeric, sRGB8 or finite fabrication choices; the external values and
 * SDK admission use exactly these fields, never preset indexes. */
export const fields: readonly GalleryField[] = [
  ...Object.entries({
    "Podium and slab": mass,
    "Facings and orders": envelope,
    "Curtain and galleries": screen,
    "Roof stock": rooftop,
  }).flatMap(([group, set]) =>
    Object.entries<(typeof schema)[keyof Values]>(set).map(([key, { initial, ...f }]) => ({
      ...f,
      key,
      group,
      help:
        "Default: " +
        ("display" in f ? "#" + Number(initial).toString(16).padStart(6, "0") : String(initial)),
    })),
  ),
  ...shared.map((key) => {
    const f = sharedFields.find((a) => a.key === key);
    if (!f) throw Error("Missing construction field " + key);
    return {
      ...f,
      help:
        "Default: " +
        (f.kind === "range" && f.display === "color"
          ? "#" + Number(defaults[key]).toString(16).padStart(6, "0")
          : String(defaults[key])),
    };
  }),
];
/** Validate sparse controls; no application policy may silently clip an invalid recipe. */
export function decodeCivic(input: unknown): Civic {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new ContractFault("InvalidAsset", "/civic-commercial", "Invalid urban building");
  try {
    return occupiedRecipe(checkedGalleryValues({ fields }, { ...defaults, ...input }) as Values & Pick<Historic, (typeof shared)[number]>);
  } catch (err) {
    throw new ContractFault(
      "InvalidAsset",
      "/civic-commercial",
      err instanceof Error ? err.message : "Invalid value",
    );
  }
}
/** Pass only to low-level joinery and stock construction. The parent never
 * invokes another building or borrows its thresholds, roof or style. */
export function fittings(p: Civic): Historic {
  return { ...kit, ...p, oriel: 0 };
}
