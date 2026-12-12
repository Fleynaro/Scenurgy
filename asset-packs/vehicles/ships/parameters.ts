import { ContractFault, parseSymbol } from "@scenurgy/contracts";
import type { GalleryField } from "@scenurgy/asset-sdk";
import { range, colour, flag, choice } from "../fabrication/fields";

/** @param name - Local token. @returns Checked ID in the independent marine edition. */
export const key = (name: string) => parseSymbol("ships:" + name, "/ships");
export const operation = key("watercraft"),
  design = key("loft-v1");

/** Inputs describe interchangeable fabrication stock, not vessel names.
 * Gallery labels carry units; the percentage base is named if not the control's own extent.
 * Metric intervals include small launches and ocean carriers. This is a visual model,
 * not a stability calculation or an assertion that every mix could be certified afloat. */
const groups = [
  {
    label: "Hull lines",
    fields: {
      length: range("Length at gunwale", 27, 6, 420, 0.1, "m"),
      beam: range("Overall beam", 6.4, 2, 72, 0.1, "m"),
      draft: range("Draft to keel", 1.3, 0.2, 30, 0.05, "m"),
      freeboard: range("Height above water", 1.9, 0.4, 32, 0.05, "m"),
      hulls: choice("Hull arrangement", "mono", "catamaran", "trimaran"),
      floatWidth: range("Outer hull width", 24, 12, 39, 1, "% beam"),
      floatLength: range("Outrigger length", 88, 68, 100, 1, "% length"),
      section: choice("Underbody", "round", "hardChine", "deepV", "flat"),
      keelWidth: range("Flat of bottom", 15, 4, 88, 1, "% section"),
      flare: range("Waterline inset", 7, 0, 35),
      bilge: range("Turn of bilge", 64, 5, 95),
      stem: choice("Stem outline", "clipper", "plumb", "reverse", "scow"),
      entry: range("Forward taper length", 34, 14, 44, 1, "% length"),
      bowWidth: range("Stem face width", 4, 1, 94, 1, "% beam"),
      bowFullness: range("Bow shoulder fullness", 38, 0, 100),
      bowRake: range("Stem overhang", 6, 0, 13, 1, "% length"),
      bowSheer: range("Forward sheer", 22, 0, 145, 1, "% freeboard"),
      sternRun: range("Aft taper length", 24, 8, 43, 1, "% length"),
      transom: range("Stern face width", 78, 3, 100, 1, "% beam"),
      sternFullness: range("Aft shoulder fullness", 65),
      sternRake: range("Aft overhang", 3, 0, 12, 1, "% length"),
      sternSheer: range("Aft sheer", 4, 0, 145, 1, "% freeboard"),
      stripe: range("Sheer stripe depth", 12, 0, 60, 1, "% freeboard"),
      bootTop: range("Waterline band", 7, 0, 30, 1, "% freeboard"),
      strakes: range("Raised hull strakes", 1, 0, 7, 1, ""),
      ribs: range("External frames per side", 0, 0, 28, 1, ""),
      portholes: range("Hull lights per row", 6, 0, 46, 1, ""),
      portRows: range("Hull light rows", 1, 0, 4, 1, ""),
      portSize: range("Light diameter", 38, 12, 82, 1, "% pitch"),
      portShape: choice("Hull light cut", "round", "square", "slot"),
    },
  },
  {
    label: "Deckhouse and galleries",
    fields: {
      decks: range("Enclosed levels", 2, 0, 10, 1, "", "Zero requires an exterior-only open boat."),
      housePosition: range("Deckhouse position aft to fore", 42),
      houseLength: range("Deckhouse length", 49, 12, 68, 1, "% length"),
      houseWidth: range("Deckhouse beam", 76, 26, 95, 1, "% available"),
      floorHeight: range("Deck spacing", 2.45, 2.2, 5.2, 0.05, "m"),
      taper: range("Width reduction at crown", 28, 0, 64),
      setback: range("Length reduction at crown", 36, 0, 75),
      sweep: range("Upper tier bias aft to fore", 43),
      rake: range("Glass inclination", 20, -35, 45, 1, "% tier height"),
      chamfer: range("Bridge corner cut", 22, 2, 45, 1, "% short side"),
      visor: range("Sun visor extension", 0.36, 0, 3, 0.01, "m"),
      bridgeWings: range("Top level wing projection", 4, 0, 55, 1, "% house beam"),
      windows: range("Windows per side", 7, 0, 24, 1, ""),
      panes: range("Bridge windscreen panes", 5, 1, 13, 1, ""),
      windowHeight: range("Glazing height", 44, 12, 75, 1, "% level"),
      windowFill: range("Panel glass fraction", 92, 26, 99),
      balconies: flag("Gallery rails", true),
      forecastle: range("Forecastle height", 0, 0, 4, 0.1, "m"),
      poop: range("Quarterdeck height", 0, 0, 5, 0.1, "m"),
      terrace: flag("Transom terrace", true),
      terraceDepth: range("Terrace projection", 1.35, 0.3, 5, 0.05, "m"),
    },
  },
  {
    label: "Access and empty space",
    fields: {
      interior: flag("Generate empty interior", true),
      entrance: choice("Open end", "aft", "fore", "through"),
      doorWidth: range("Door clear width", 1.2, 0.85, 4.5, 0.05, "m"),
      doorHeight: range("Door clear height", 2.05, 1.95, 3.6, 0.05, "m"),
      doorBias: range("Door shift port to starboard", 0, -85, 85, 1, "% free"),
      lining: range("Wall thickness", 0.1, 0.04, 0.35, 0.01, "m"),
      coaming: range("Door surround", 0.065, 0.025, 0.15, 0.005, "m"),
      deckBoards: range("Floorboard count", 18, 0, 42, 1, ""),
      ceilingRibs: range("Interior overhead beams", 5, 0, 18, 1, ""),
    },
  },
  {
    label: "Spars and cloth",
    fields: {
      rig: choice("Sail plan", "none", "square", "barque", "foreAndAft", "lateen", "junk", "wing"),
      masts: range("Mast count", 2, 1, 5, 1, ""),
      mastHeight: range("Main truck height", 21, 3, 115, 0.1, "m"),
      mastGauge: range("Mast diameter", 0.22, 0.06, 2, 0.01, "m"),
      mastSpacing: range("Mast spread", 56, 12, 72, 1, "% length"),
      mastShift: range("Mast group centre", 51, 42, 58, 1, "% length"),
      mastLean: range("Mast rake aft", 3, -8, 12, 1, "°"),
      sailTiers: range("Yards per mast", 3, 1, 6, 1, ""),
      sailWidth: range("Course span", 54, 12, 105, 1, "% mast"),
      sailFill: range("Sail spread", 92, 0, 100, 1, "% unfurled"),
      belly: range("Canvas camber", 14, 2, 32, 1, "% chord"),
      sailTwist: range("Yard bracing", 14, -58, 58, 1, "°"),
      forestays: range("Headsails", 1, 0, 4, 1, ""),
      bowsprit: range("Bowsprit extension", 0, 0, 25, 1, "% length"),
      rigging: flag("Stays and shrouds", true),
      ratlines: range("Rungs per shroud", 10, 0, 26, 1, ""),
      tops: flag("Mast platforms", false),
      pennants: flag("Masthead pennants", true),
      battens: range("Batten count", 4, 0, 9, 1, ""),
    },
  },
  {
    label: "Machinery and topsides",
    fields: {
      funnels: range("Funnel count", 0, 0, 5, 1, ""),
      stackHeight: range("Stack height", 4, 0.5, 32, 0.1, "m"),
      stackWidth: range("Stack diameter", 1.2, 0.2, 14, 0.1, "m"),
      stackRake: range("Stack rake aft", 10, -15, 28, 1, "°"),
      stackBands: range("Bands per funnel", 2, 0, 4, 1, ""),
      paddle: flag("Side paddle wheels", false),
      paddleRadius: range("Paddle radius", 2.4, 0.4, 8, 0.1, "m"),
      paddleBlades: range("Floats per wheel", 16, 6, 32, 1, ""),
      arch: choice("Roof silhouette", "swept", "tower", "lattice", "plain", "none"),
      towerHeight: range("Tower height", 3, 0.4, 40, 0.1, "m"),
      antennae: range("Whips", 3, 0, 8, 1, ""),
      domes: range("Roof domes", 2, 0, 5, 1, ""),
      awning: flag("Sunshade", false),
      helipad: flag("Circular landing mark", false),
      oars: range("Oars per bank", 0, 0, 30, 1, ""),
      oarLength: range("Length outboard", 2, 0.4, 8, 0.1, "m"),
    },
  },
  {
    label: "Working deck",
    fields: {
      cargo: choice(
        "Deck load",
        "none",
        "containers",
        "hatches",
        "tanks",
        "pipes",
        "carDeck",
        "nets",
      ),
      bays: range("Load bays", 5, 1, 14, 1, ""),
      lanes: range("Rows across", 4, 1, 10, 1, ""),
      layers: range("Stack tiers", 3, 1, 7, 1, ""),
      loadHeight: range("Unit height", 2.6, 0.4, 6, 0.1, "m"),
      loadFill: range("Load occupancy", 86, 15, 100),
      cranes: range("Derricks", 0, 0, 5, 1, ""),
      craneHeight: range("Derrick height", 5, 1.5, 36, 0.1, "m"),
      rail: choice("Rail stock", "tube", "bulwark", "timber", "none"),
      railHeight: range("Rail height", 0.92, 0.3, 2, 0.01, "m"),
      rails: range("Rail courses", 2, 1, 4, 1, ""),
      stanchions: range("Rail sections per side", 20, 6, 52, 1, ""),
      boats: range("Tenders per side", 0, 0, 8, 1, ""),
      fenders: range("Fenders per side", 0, 0, 18, 1, ""),
      bollards: range("Mooring posts per side", 4, 0, 12, 1, ""),
      lights: flag("Running lights", true),
    },
  },
  {
    label: "Substances and coatings",
    fields: {
      stock: choice("Shell stock", "steel", "oak", "alloy", "composite"),
      hullPaint: colour("Topsides", 0x17374b),
      bottomPaint: colour("Underbody", 0x702b2b),
      stripePaint: colour("Sheer stripe", 0xf2f0dc),
      bandPaint: colour("Waterline", 0x101a21),
      housePaint: colour("Cabin paint", 0xeeeae1),
      roofPaint: colour("Roof caps", 0xf4f0e4),
      deckPaint: colour("Deck surface", 0xae8060),
      liningPaint: colour("Inner liner", 0xe0d6c3),
      trimPaint: colour("Trim", 0xb7a16f),
      glassPaint: colour("Glass", 0x183545),
      mastPaint: colour("Spars", 0xe6e4df),
      clothPaint: colour("Canvas", 0xfaf4db),
      stackPaint: colour("Stack", 0xe5972d),
      railPaint: colour("Rail", 0xe3e8e7),
      cargoPaint: colour("Cargo", 0xa7462a),
      cargoAccent: colour("Alternative cargo", 0x28637f),
      shade: range("Glass opacity", 84, 24, 98),
      gloss: range("Clear coat", 70),
      weathering: range("Surface wear", 9),
      grain: range("Surface frequency", 100, 10, 450),
    },
  },
] as const;
/** The editors share a flat recipe. Intersecting each section preserves
 * literal choice unions and catches incompatible repeated field names. */
type Merge<U> = (U extends unknown ? (group: U) => void : never) extends (group: infer R) => void
  ? R
  : never;
type Controls = Merge<(typeof groups)[number]["fields"]>;
export type ShipParameters = { readonly [K in keyof Controls]: Controls[K]["initial"] };
const controls = Object.assign({}, ...groups.map((g) => g.fields)) as Controls;
export const fields: readonly GalleryField[] = groups.flatMap((group) =>
  Object.keys(group.fields).map((name) => {
    const key = name as keyof Controls,
      visibleWhen = visibility(key);
    return { ...controls[key], key, group: group.label, ...(visibleWhen ? { visibleWhen } : {}) };
  }),
);
export const defaults = Object.fromEntries(
  Object.entries(controls).map(([name, field]) => [name, field.initial]),
) as ShipParameters;
/** @param field - Untrusted key, escaped as one pointer segment.
 * @returns Never. Reject a contradictory pin or value before computing any meshes.
 */
function reject(field: string): never {
  throw new ContractFault(
    "InvalidRequirement",
    "/ships/" + field.replaceAll("~", "~0").replaceAll("/", "~1"),
    "Invalid ship parameter",
  );
}
/** @param input - Sparse recipe fields, with an optional exact design pin.
 * @returns Complete assignment in canonical order. No truthiness coercion or implicit clamp.
 */
export function parameters(input: unknown): ShipParameters {
  if (!input || typeof input !== "object" || Array.isArray(input)) reject("");
  const result = { ...defaults };
  for (const k of Object.keys(input)) {
    const v: unknown = Reflect.get(input, k);
    if (k === "design" && v === design) continue;
    if (!Object.hasOwn(controls, k)) reject(k);
    const f = controls[k as keyof typeof controls];
    if (f.kind === "toggle") {
      if (typeof v !== "boolean") reject(k);
    } else if (f.kind === "select") {
      if (!f.options.some((o) => o.value === v)) reject(k);
    } else {
      if (typeof v !== "number" || !Number.isFinite(v) || v < f.min || v > f.max) reject(k);
      // Decimal metres acquire binary rounding error on subtraction. This tolerance
      // is one millionth of the editor tick, far below a physical drawing interval.
      const n = (v - f.min) / f.step;
      if (Math.abs(n - Math.round(n)) > 1e-6) reject(k);
    }
    Reflect.set(result, k, v);
  }
  return result;
}

/** @param field - Canonical assignment name. @returns Optional pure presentation predicate.
 * Dormant pins stay in the recipe: toggling a section cannot erase a director's choice. */
function visibility(field: keyof ShipParameters): GalleryField["visibleWhen"] {
  if (field !== "interior" && Object.hasOwn(groups[2].fields, field)) return [{ interior: [true] }];
  if (field !== "rig" && Object.hasOwn(groups[3].fields, field))
    return [{ rig: ["square", "barque", "foreAndAft", "lateen", "junk", "wing"] }];
  if (field === "paddleRadius" || field === "paddleBlades") return [{ paddle: [true] }];
  if (field === "terraceDepth") return [{ terrace: [true] }];
  return undefined;
}
