import type { GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { mass, campus, styles } from "./programme";
import { range, choice, toggle, colour } from "./fields";
import { facadeControls, gateControls, staffEntryControl, type StaffEntry } from "./facade/controls";
export { staffDoorWidth, staffDoorX, type StaffEntry } from "./facade/controls";
import { interiorControls } from "./interior/controls";
import { roofControls } from "./roof/controls";

/** Fixed service buildings and attached risers, not process machinery.
 * The rear yard grows to accommodate the requested number and diameters. */
const stacks = {
  stacks: range("Chimney count", 1, 0, 6, 1),
  stackHeight: range("Height above yard", 21, 6, 100, 0.5, "m"),
  stackRadius: range("Flue base radius", 1.2, 0.5, 4, 0.05, "m"),
  stackTaper: range("Taper", 0.36),
  stackBands: range("Flue bands", 4, 0, 12, 1),
  stackCap: choice("Chimney rim", "flared", "straight", "crowned"),
  stackPattern: choice("Chimney finish", "auto", "brick", "metal", "striped", "dark"),
  stackGallery: toggle("Inspection crown", true),
};
const vessels = {
  silos: range("Silo cells", 0, 0, 10, 1),
  siloRadius: range("Cell radius", 2.1, 1, 6, 0.1, "m"),
  siloHeight: range("Cell height", 14, 5, 44, 0.5, "m"),
  siloRoof: choice("Silo head", "cone", "flat", "domed"),
  headhouse: range("Elevator headhouse", 0.5),
  tanks: range("Fixed tanks", 0, 0, 5, 1),
  tankRadius: range("Tank radius", 3.5, 1, 9, 0.1, "m"),
  tankHeight: range("Tank height", 6, 2.5, 22, 0.5, "m"),
  tankRibs: range("Tank belt rings", 3, 0, 8, 1),
  containment: toggle("Tank bund", true),
};
const services = {
  tower: choice("Service tower", "none", "lattice", "stair", "cooling", "clock"),
  towerHeight: range("Tower height", 24, 8, 96, 0.5, "m"),
  towerWidth: range("Tower base width", 6, 3.5, 22, 0.1, "m"),
  towerTiers: range("Tower sections", 5, 2, 10, 1),
  pipes: range("External pipe runs", 2, 0, 6, 1),
  pipeRadius: range("Pipe radius", 0.19, 0.08, 0.5, 0.01, "m"),
  rackHeight: range("Pipe rack elevation", 0.62, 0.18, 0.85),
  pipeColour: choice("Line identification", "alternating", "steel", "accent", "dark"),
  rackBracing: toggle("Rack diagonals", true),
  serviceSpacing: range("Rear utility setback", 3, 1.8, 18, 0.1, "m"),
  beacons: range("Obstruction lights", 0.6),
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
  roofStock: choice("Weather skin", "metal", "wood", "ceramic", "concrete"),
  technology: range("Exposed technology", 0.38),
  abandonment: range("Abandonment", 0),
  glassOpacity: range("Glass opacity", 0.69),
  wallRoughness: range("Wall roughness", 0.75),
  metalness: range("Bare metal response", 0.68),
  lighting: range("Architectural lighting", 0.52),
  signalPower: range("Service illumination", 0.55),
  customColours: toggle("Override style colours", false),
};
const colours = {
  wallColour: colour("Cladding", 0xbab5a3),
  roofColour: colour("Roof", 0x455966),
  trimColour: colour("Frames", 0xe0d6bd),
  panelColour: colour("Panel", 0x344956),
  accentColour: colour("Accent", 0xea8d29),
  glassColour: colour("Glazing", 0x284559),
  metalColour: colour("Steel", 0x909a9f),
  lampColour: colour("Service lamps", 0xffdea5),
  floorColour: colour("Deck", 0x857f74),
};

const schema = {
  ...mass,
  ...campus,
  ...styles,
  ...facadeControls,
  ...gateControls,
  ...roofControls,
  ...interiorControls,
  ...stacks,
  ...vessels,
  ...services,
  ...surfaces,
  ...colours,
};
/** Complete, immutable input to every stage. Units and inclusive domains live above. */
export type Industrial = {
  readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"];
} & { readonly staffEntry?: StaffEntry | "none" };

/** @param source - Sparse admitted assignments, or complete detached data on restore.
 * @returns Complete scalar assignments in a stable order. Reject extras before applying defaults
 * so misspelled pins and out-of-domain hard requests cannot silently disappear. */
export function decodeIndustrial(source: unknown): Industrial {
  if (
    !source ||
    typeof source !== "object" ||
    Array.isArray(source) ||
    Object.keys(source).some((k) => k !== "staffEntry" && !Object.hasOwn(schema, k))
  )
    throw new ContractFault(
      "InvalidAsset",
      "/industrial",
      "Expected an industrial parameter record with known keys",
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
        "/industrial/" + key,
        "Outside the industrial construction domain",
      );
  }
  // Keep the opt-in field absent on historic/default recipes. An explicit
  // None stays a hard authored setting; older canonical bytes remain intact.
  if (Object.hasOwn(source, "staffEntry")) {
    const side: unknown = Reflect.get(source, "staffEntry");
    if (side !== "none") {
      if ((side !== "left" && side !== "right") ||
          values.profile !== "rect" || values.bodies !== 1 || values.floors !== 1 ||
          values.enclosure !== "closed" || Number(values.gates) < 1)
        throw new ContractFault(
          "InvalidAsset", "/industrial/staffEntry",
          "A separate staff door needs one straight enclosed grade hall with a vehicle portal",
        );
    }
    values.staffEntry = side;
  }
  // Each key was checked against its own discriminated declaration in the loop.
  return Object.freeze(values) as Industrial;
}

/** Sparse public requests and complete saved presets share this one admission path. */
export const defaults = decodeIndustrial({});
/** The editor and the model-prompt codec must see exactly the domains the worker accepts.
 * Visibility changes only presentation. Hidden colour pins remain in a saved design. */
export const industrialFields: readonly GalleryField[] = Object.entries({
  Hall: mass,
  "Campus and access": campus,
  "Style mix": styles,
  Facade: facadeControls,
  Loading: { ...gateControls, staffEntry: staffEntryControl },
  Roof: roofControls,
  Interior: interiorControls,
  Chimneys: stacks,
  Storage: vessels,
  Utilities: services,
  Surfaces: surfaces,
  Colours: colours,
}).flatMap(([group, controls]) =>
  Object.entries<(typeof schema)[keyof typeof schema] | typeof staffEntryControl>(controls).map(([key, definition]) => {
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
