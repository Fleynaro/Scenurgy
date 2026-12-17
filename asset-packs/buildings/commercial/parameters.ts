import type { GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { choice, range, colour, toggle } from "./fields";
import { facadeControls } from "./facade/controls";
import { interiorControls } from "./interior/controls";
import { roofControls } from "./roof/controls";

// Width and depth refer to one core. At the lower end, a public crossing,
// a switchback and an independent service shaft must fit on the same plate.
const program = {
  purpose: choice(
    "Building use",
    "office",
    "bank",
    "mall",
    "shop",
    "hotel",
    "civic",
    "museum",
    "market",
    "station",
    "library",
    "exhibition",
    "theatre",
    "laboratory",
    "clinic",
    "community",
    "sports",
  ),
  width: range("Frontage per tower", 30, 22, 86, 0.1, "m"),
  depth: range("Depth per tower", 22, 18, 86, 0.1, "m"),
  floors: range("Storeys", 3, 1, 120, 1),
  storeyHeight: range("Floor to floor", 3.8, 3.2, 5, 0.05, "m"),
  wallThickness: range("Exterior skin", 0.26, 0.18, 0.48, 0.01, "m"),
  doorWidth: range("Public entrance width", 2.4, 1.4, 3.2, 0.05, "m"),
  luxury: range("Luxury", 0.36),
  technology: range("Technology", 0.4),
  abandonment: range("Abandonment", 0),
};
// Each additional tower can have a different terminal floor. Links are
// stationed in the shared vertical interval and never above a shorter roof.
const campus = {
  composition: choice("Plan composition", "linear", "ell", "u", "comb"),
  towers: range("Tower count (minimum)", 1, 1, 5, 1),
  gap: range("Clearance between towers", 9, 5, 38, 0.5, "m"),
  asymmetry: range("Height loss across the row", 0, 0, 0.85),
  returnDepth: range("Rear wing extension", 0.85, 0.1, 2, 0.05, "×"),
  podiumFloors: range("Shared podium levels", 0, 0, 8, 1),
  podiumProjection: range("Podium apron", 2, 0, 9, 0.1, "m"),
  bridges: range("Skybridges per pair", 0, 0, 5, 1),
  bridgeLevel: range("Skybridge elevation", 0.63),
  bridgeWidth: range("Skybridge width", 4.8, 4, 9, 0.1, "m"),
  bridgeTruss: range("Bridge lattice", 0.55),
};
const profile = {
  footprint: choice(
    "Tower section",
    "rectangle",
    "polygon",
    "round",
    "oval",
    "soft",
    "chamfer",
    "lens",
  ),
  facets: range("Facets per quadrant", 3, 2, 7, 1),
  roundness: range("Corner curvature", 0.6),
  taper: range("Taper (+) or flare (−)", 0, -0.65, 0.65),
  twist: range("Twist", 0, -225, 225, 0.5, "°"),
  driftX: range("Lean across frontage", 0, -22, 22, 0.1, "m"),
  driftZ: range("Lean along depth", 0, -22, 22, 0.1, "m"),
  setbacks: range("Discrete setback stages", 0, 0, 12, 1),
  wave: range("Floor undulation", 0),
  waveCycles: range("Wave cycles", 2, 1, 7, 1),
  belly: range("Mid-height bulge or pinch", 0, -1, 1),
  cantilever: range("Alternating cantilever", 0, -8, 8, 0.1, "m"),
  blockFloors: range("Cantilever group height", 3, 1, 12, 1),
  mirror: toggle("Mirror alternate towers", true),
  ledge: range("Slab projection", 0.12, 0, 1.8, 0.02, "m"),
  terraces: range("Terrace ribbons", 0),
};
/** Independent, dimensionless architectural weights. Never renormalise the
 * structural channels when a second influence is added to the building. */
export const styles = {
  roman: range("Ancient Rome", 0),
  medieval: range("Medieval", 0),
  gothic: range("Gothic", 0),
  renaissance: range("Renaissance", 0),
  baroque: range("Baroque", 0),
  neoclassical: range("Neoclassical", 0),
  oriental: range("Islamic geometric", 0),
  japanese: range("Japanese", 0),
  artNouveau: range("Art Nouveau", 0),
  artDeco: range("Art Deco", 0),
  industrial: range("Industrial", 0),
  constructivism: range("Constructivism", 0),
  streamline: range("Streamline Moderne", 0),
  brutalism: range("Brutalism", 0),
  modern: range("International modern", 0),
  tropical: range("Tropical", 0),
  highTech: range("High tech", 0),
  parametric: range("Parametric", 0),
  eco: range("Bioclimatic", 0),
  scifi: range("Science fiction", 0),
};
const surfaces = {
  cladding: choice(
    "Wall material",
    "auto",
    "concrete",
    "plaster",
    "brick",
    "stone",
    "metal",
    "wood",
  ),
  glassOpacity: range("Glass opacity", 0.75, 0.05, 1),
  wallRoughness: range("Wall roughness", 0.65),
  metalness: range("Metal finish", 0.66),
  lighting: range("Architectural lights", 0.52),
  customColours: toggle("Override style colours", false),
};
const colours = {
  wallColour: colour("Walls", 0xe4d5be),
  roofColour: colour("Roof", 0x465263),
  trimColour: colour("Frames", 0xfff5de),
  panelColour: colour("Panels", 0x586574),
  accentColour: colour("Accent", 0xb64c2c),
  glassColour: colour("Glass", 0x345670),
};

// A one-level sheltered trading street has no lift core or sealed envelope.
// Keep regular multi-level bazaars and covered passages independently editable.
const market = {
  marketRoof: choice("Trading hall section", "enclosed", "monitor", "butterfly"),
  marketRise: range("Canopy rise", 2.4, 0.9, 4.2, 0.05, "m"),
  marketAisle: range("Clear market street", 4.8, 3.2, 6, 0.1, "m"),
  marketBays: range("Stalls per bank (space permitting)", 3, 1, 5, 1),
  marketGoods: choice("Vendor district", "mixed", "fresh", "craft"),
  marketLoad: range("Stocked displays", 0.9),
};

const sports = {
  sportRoof: choice("Court profile", "vault", "northlight"),
  sportRise: range("Crown above court eaves", 2.55, 1, 5, 0.05, "m"),
  highLights: range("Clerestory aperture", 0.66),
  clubInset: range("Clubhouse frontage", 0.67, 0.5, 0.9),
  clubOffset: range("Clubhouse bias along frontage", 0.6, -1, 1),
};
const schema = {
  ...sports,
  ...market,
  ...program,
  ...campus,
  ...profile,
  ...styles,
  ...facadeControls,
  ...roofControls,
  ...interiorControls,
  ...surfaces,
  ...colours,
};
/** Complete, immutable input to every stage. Units and inclusive domains live above. */
type Complete = { readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"] };
export type Commercial = Omit<Complete, "signScript"> & { readonly signScript?: Complete["signScript"] };

/** @param source - Sparse admitted assignments, or complete detached data on restore.
 * @returns Complete scalar assignments in a stable order. Reject extras before applying defaults
 * so misspelled pins and out-of-domain hard requests cannot silently disappear. */
export function decodeCommercial(source: unknown): Commercial {
  if (
    !source ||
    typeof source !== "object" ||
    Array.isArray(source) ||
    Object.keys(source).some((k) => !Object.hasOwn(schema, k))
  )
    throw new ContractFault(
      "InvalidAsset",
      "/commercial",
      "Expected a commercial parameter record with known keys",
    );
  const values: Record<string, number | string | boolean> = {};
  for (const [key, field] of Object.entries(schema)) {
    const v: unknown = Object.hasOwn(source, key) ? Reflect.get(source, key) : field.initial;
    // Latin was the implicit historical representation. Do not change old
    // records, provider keys or packet bytes just to spell out that default.
    if (key === "signScript" && !Object.hasOwn(source, key)) continue;
    if (
      field.kind === "range" &&
      typeof v === "number" &&
      Number.isFinite(v) &&
      v >= field.min &&
      v <= field.max &&
      (field.step !== 1 || Number.isSafeInteger(v))
    )
      values[key] = v;
    else if (field.kind === "toggle" && typeof v === "boolean") values[key] = v;
    else if (
      field.kind === "select" &&
      typeof v === "string" &&
      field.options.some((o) => o.value === v)
    )
      values[key] = v;
    else
      throw new ContractFault(
        "InvalidAsset",
        "/commercial/" + key,
        "Outside the commercial construction domain",
      );
  }
  // Each key was checked against its own discriminated declaration in the loop.
  return Object.freeze(values) as Commercial;
}

/** Sparse public requests and complete saved presets share this one admission path. */
export const defaults = decodeCommercial({});
/** The editor and the model-prompt codec must see exactly the domains the worker accepts.
 * Visibility changes only presentation. Hidden colour pins remain in a saved design. */
export const commercialFields: readonly GalleryField[] = Object.entries({
  "Use and dimensions": program,
  "Covered market": market,
  "Sports hall": sports,
  "Wings and bridges": campus,
  "Storey profile": profile,
  "Style mix": styles,
  "Facade and entrances": facadeControls,
  "Roof and terraces": roofControls,
  Interior: interiorControls,
  Surfaces: surfaces,
  Colours: colours,
}).flatMap(([group, controls]) =>
  Object.entries<(typeof schema)[keyof Commercial]>(controls).map(([key, definition]) => {
    const { initial, ...field } = definition;
    return {
      ...field,
      key,
      group,
      help: "Default " + String(initial),
      ...(group === "Covered market" || group === "Sports hall"
        ? {
            visibleWhen: [
              {
                purpose: [group === "Sports hall" ? "sports" : "market"],
                floors: [1],
                towers: [1],
                composition: ["linear"],
              },
            ],
          }
        : {}),
      ...(group === "Colours" ? { visibleWhen: [{ customColours: [true] }] } : {}),
      ...(group === "Interior" && key !== "interior"
        ? { visibleWhen: [{ interior: [true] }] }
        : {}),
    };
  }),
);
