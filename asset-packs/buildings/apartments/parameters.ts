import type { GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";

/** One bounded physical or artistic degree of freedom. The editor exposes a practical
 * snapping interval. Direct API users can still request exact continuous values.
 * @param label - Human-readable quantity.
 * @param initial - Omitted assignment resolved before sealing a recipe.
 * @param min - Inclusive lower limit.
 * @param max - Inclusive upper limit.
 * @param step - Inspector resolution. One denotes a discrete count or packed colour.
 * @param unit - Physical unit, omitted for dimensionless controls.
 * @returns A reusable slider declaration and its typed default.
 */
function range(label: string, initial: number, min = 0, max = 1, step = 0.01, unit = "") {
  return { kind: "range", label, initial, min, max, step, unit } as const;
}

/** @param label - Palette role. @param rgb - Opaque sRGB8.
 * @returns An editable swatch with integral channels, independent of the surface substance. */
function colour(label: string, rgb: number) {
  return { ...range(label, rgb, 0, 0xffffff, 1), display: "color" } as const;
}

/** @param label - Physical choice. @param values - Nonempty vocabulary, default first.
 * @returns A single source of truth for the wire union and the inspector's option labels. */
function choice<const T extends string>(label: string, ...values: [T, ...T[]]) {
  return {
    kind: "select",
    label,
    initial: values[0],
    options: values.map((value) => ({
      value,
      label: value.charAt(0).toUpperCase() + value.slice(1),
    })),
  } as const;
}

/** @param label - Property name. @param initial - Default state.
 * @returns A strictly boolean switch. String lookalikes are never admitted. */
function toggle(label: string, initial: boolean) {
  return { kind: "toggle", label, initial } as const;
}

// One section owns its own vertical circulation. The minimum inscribed
// rectangle reserves a pair of flights, a hall and two banks of private rooms.
// Width and depth describe one section, not the assembled town block.
const mass = {
  floors: range("Storeys", 5, 2, 100, 1),
  width: range("Section frontage", 21, 17, 44, 0.1, "m"),
  depth: range("Section depth", 14, 13, 30, 0.1, "m"),
  storeyHeight: range("Floor to floor", 3.05, 2.8, 4, 0.05, "m"),
  sections: range("Entrance sections", 1, 1, 5, 1),
  footprint: choice(
    "Footprint",
    "bar",
    "ell",
    "u",
    "courtyard",
    "towers",
    "round",
    "oval",
    "soft",
    "zigzag",
    "cross",
  ),
  wingFloors: range("Relative wing height", 0.78, 0.2, 1),
  asymmetry: range("Stepped skyline", 0),
  gap: range("Court or tower spacing", 14, 7, 36, 0.5, "m"),
  annex: choice("Side addition", "none", "studio", "arcade", "wintergarden"),
  annexHeight: range("Addition height", 0.28, 0.1, 1),
  annexSpan: range("Addition width", 7, 4, 14, 0.1, "m"),
};
const floor = {
  taper: range("Taper (+) or flare (−)", 0, -0.55, 0.55),
  twist: range("Total rotation", 0, -150, 150, 0.5, "°"),
  driftX: range("Roof displacement X", 0, -6, 6, 0.1, "m"),
  driftZ: range("Roof displacement Z", 0, -6, 6, 0.1, "m"),
  setbacks: range("Profile steps", 0, 0, 8, 1),
  roundness: range("Soft corners", 0.56),
  facets: range("Curve segments per quadrant", 4, 2, 7, 1),
  wave: range("Undulating perimeter", 0),
  waveCycles: range("Undulations", 2, 1, 6, 1),
  ledge: range("Slab projection", 0.14, 0, 1.6, 0.02, "m"),
};
const style = {
  roman: range("Roman insula", 0),
  medieval: range("Medieval", 0),
  gothic: range("Gothic revival", 0),
  classical: range("Classical", 0),
  mediterranean: range("Mediterranean", 0),
  haussmann: range("Haussmann", 0),
  artNouveau: range("Art Nouveau", 0),
  artDeco: range("Art Deco", 0),
  russian: range("Russian revival", 0),
  alpine: range("Alpine", 0),
  japanese: range("Japanese", 0),
  pagoda: range("Pagoda", 0),
  industrial: range("Industrial loft", 0),
  constructivism: range("Constructivism", 0),
  streamline: range("Streamline Moderne", 0),
  panel: range("Soviet panel", 0),
  brutalism: range("Brutalism", 0),
  modern: range("Contemporary", 0),
  tropical: range("Tropical", 0),
  sustainable: range("Green terraces", 0),
  scifi: range("Science fiction", 0),
};
const facade = {
  groundUse: choice(
    "Ground floor use",
    "auto",
    "private",
    "retail",
    "hospitality",
    "lobby",
    "service",
  ),
  guestFloors: range("Guest storeys above the street", 0, 0, 99, 1),
  glazing: range("Glazing ratio", 0.53),
  rhythm: range("Window frequency", 0.45),
  curtainWall: range("Curtain wall", 0),
  frameDepth: range("Frame relief", 0.45),
  mullions: range("Mullion density", 0.38),
  ornament: range("Ornament", 0.48),
  bands: range("String courses", 0.36),
  fins: range("Vertical fins", 0.12),
  shutters: range("Shutters", 0),
  wallThickness: range("External wall", 0.26, 0.18, 0.48, 0.01, "m"),
  doorWidth: range("Entrance clear width", 1.4, 1.1, 1.85, 0.05, "m"),
  abandonment: range("Abandonment", 0),
  unfinished: range("Unfinished structure", 0),
};
const balconies = {
  balconies: range("Balcony frequency", 0.34),
  balconyDepth: range("Balcony projection", 1.2, 0.65, 2.25, 0.05, "m"),
  loggias: range("Loggia frequency", 0.15),
  balconyGlass: range("Glass parapets", 0.18),
  railDensity: range("Railing density", 0.42),
  bayWindows: range("Bay window frequency", 0.07),
  bayDepth: range("Bay projection", 0.65, 0.25, 1.2, 0.01, "m"),
};
const roof = {
  roof: choice("Crown", "auto", "hip", "flat", "mansard", "spire", "pavilion", "sawtooth"),
  pitch: range("Rise", 0.46),
  overhang: range("Overhang", 0.35),
  parapet: range("Parapet height", 0.45),
  chimneys: range("Chimney density", 0.2),
  plant: range("Rooftop equipment", 0.35),
  terraces: range("Terraced slab edges", 0),
  antenna: range("Aerial height", 0),
  dormers: range("Dormer density", 0.4),
  towerCap: range("Crown lantern", 0),
  solar: range("Solar collectors", 0),
};
const interior = {
  interior: toggle("Build empty rooms (Near)", true),
  apartmentsPerFloor: range("Flats per section and floor", 4, 2, 4, 1),
  roomsPerApartment: range("Rooms per flat", 2, 1, 3, 1),
  hallWidth: range("Public corridor", 1.8, 1.5, 2.2, 0.05, "m"),
  openingWidth: range("Interior door width", 1, 0.85, 1.2, 0.05, "m"),
  partitionThickness: range("Partition", 0.12, 0.1, 0.18, 0.01, "m"),
  roomBias: range("Room size bias", 0, -1, 1),
  stairWidth: range("Flight width", 1.15, 1.05, 1.35, 0.05, "m"),
  stairSide: choice("Stair side", "left", "right"),
  stairFinish: choice("Stair finish", "stone", "tile", "wood"),
  elevator: toggle("Lift shaft", true),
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
  glassOpacity: range("Glass opacity", 0.7),
  wallRoughness: range("Wall roughness", 0.77),
  metalness: range("Metal finish", 0.66),
  lighting: range("Architectural lights", 0.35),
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
const schema = {
  ...mass,
  ...floor,
  ...style,
  ...facade,
  ...balconies,
  ...roof,
  ...interior,
  ...surfaces,
  ...colours,
};
/** Complete, immutable input to every stage. Units and inclusive domains live above. */
export type Apartment = { readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"] };

/** @param source - Sparse admitted assignments, or complete detached data on restore.
 * @returns Complete scalar assignments in a stable order. Reject extras before applying defaults
 * so misspelled pins and out-of-domain hard requests cannot silently disappear. */
export function decodeApartment(source: unknown): Apartment {
  if (
    !source ||
    typeof source !== "object" ||
    Array.isArray(source) ||
    Object.keys(source).some((k) => !Object.hasOwn(schema, k))
  )
    throw new ContractFault(
      "InvalidAsset",
      "/apartment",
      "Expected an apartment parameter record with known keys",
    );
  const values: Record<string, number | string | boolean> = {};
  for (const [key, field] of Object.entries(schema)) {
    const v: unknown = Object.hasOwn(source, key) ? Reflect.get(source, key) : field.initial;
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
        "/apartment/" + key,
        "Outside the residential construction domain",
      );
  }
  // Each key was checked against its own discriminated declaration in the loop.
  return Object.freeze(values) as Apartment;
}

/** Sparse public requests and complete saved presets share this one admission path. */
export const defaults = decodeApartment({});
/** The editor and the model-prompt codec must see exactly the domains the worker accepts.
 * Visibility changes only presentation. Hidden colour pins remain in a saved design. */
export const apartmentFields: readonly GalleryField[] = Object.entries({
  "Mass and section": mass,
  "Floor profile": floor,
  "Style mix": style,
  "Facade and openings": facade,
  "Balconies and bays": balconies,
  "Roof and terraces": roof,
  Interior: interior,
  Surfaces: surfaces,
  Colours: colours,
}).flatMap(([group, controls]) =>
  Object.entries<(typeof schema)[keyof Apartment]>(controls).map(([key, definition]) => {
    const { initial, ...field } = definition;
    return {
      ...field,
      key,
      group,
      help: "Default " + String(initial),
      ...(group === "Colours" ? { visibleWhen: [{ customColours: [true] }] } : {}),
      ...(group === "Interior" && key !== "interior"
        ? { visibleWhen: [{ interior: [true] }] }
        : {}),
    };
  }),
);
