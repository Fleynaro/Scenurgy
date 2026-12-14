import { schema, surface, type Detail } from "../death-star/shared/casting";
import type { GalleryValues } from "@scenurgy/asset-sdk";

/** Metres in an upright right-handed frame; integer limits bound repeated
 * castings. Appearance values describe material stock, not incident light. */
const controls = schema({
  ...surface,
  steel: [0, 0xffffff, 1, 0xc1a58c, "Brushed alloy", "Surface"],
  enamel: [0, 0xffffff, 1, 0x876658, "Oxide coating", "Surface"],
  deck: [0, 0xffffff, 1, 0x625453, "Walk surface", "Surface"],
  accent: [0, 0xffffff, 1, 0xff733f, "Indicator tint", "Surface"],
  wear: [0, 1, 0.01, 0.35, "Scouring", "Surface"],
  polish: [0, 1, 0.01, 0.57, "Deck polish", "Surface"],
  intensity: [0, 3, 0.05, 1.65, "Emitter power", "Surface"],
  length: [2, 40, 0.1, 20, "Span (m)", "Structure"],
  padRadius: [13, 20, 0.5, 17, "Landing radius (m)", "Landing"],
  padSectors: [12, 28, 1, 19, "Radial plates", "Landing"],
  gateWidth: [3.2, 4.4, 0.1, 3.2, "Clear width (m)", "Threshold"],
  gateHeight: [3, 3.8, 0.1, 3, "Clear height (m)", "Threshold"],
  gateDepth: [1.2, 2, 0.1, 1.4, "Portal depth (m)", "Threshold"],
  passageWidth: [5.4, 8.8, 0.1, 6.2, "Clear envelope (m)", "Approach"],
  passageDepth: [10, 20, 0.5, 16, "Tunnel length (m)", "Approach"],
  chamberWidth: [18, 23, 0.2, 20, "Operations width (m)", "Control room"],
  chamberDepth: [15, 20, 0.2, 16, "Operations depth (m)", "Control room"],
  consoleBanks: [1, 3, 1, 2, "Desks per row", "Control room"],
  paneWidth: [2, 5, 0.1, 3.2, "Window pitch (m)", "Windows"],
  paneHeight: [1.6, 2.8, 0.1, 2.2, "Glazing height (m)", "Windows"],
  sill: [0.9, 1.4, 0.05, 1.05, "Glazing sill (m)", "Windows"],
  splay: [0.15, 0.8, 0.05, 0.55, "Upper offset (m)", "Windows"],
  seats: [4, 10, 1, 8, "Places per side", "Conference"],
  tableWidth: [2, 3.2, 0.1, 2.6, "Table width (m)", "Conference"],
  spacing: [0.9, 1.4, 0.05, 1.15, "Place pitch (m)", "Conference"],
  backHeight: [0.95, 1.55, 0.05, 1.3, "Seat back (m)", "Conference"],
  conferenceWidth: [9.4, 13, 0.2, 10.8, "Hall width (m)", "Conference"],
  fixturePitch: [1.5, 3.5, 0.1, 2.3, "Support pitch (m)", "Construction"],
  lampLength: [0.5, 3.8, 0.1, 2.6, "Lens length (m)", "Lighting"],
  lampWidth: [0.06, 0.24, 0.01, 0.1, "Lens width (m)", "Lighting"],
  bankCount: [2, 5, 1, 3, "Key clusters", "Controls"],
  screenHeight: [0.42, 1.02, 0.02, 0.68, "Screen (m)", "Controls"],
  railHeight: [0.85, 1.4, 0.05, 1.05, "Guard height (m)", "Gallery"],
  pipeRadius: [1, 2.2, 0.1, 1.6, "Conduit radius (m)", "Gallery"],
  tee: [false, "Open straight branch", "Gallery"],
  turnLeft: [false, "Turn left", "Gallery"],
  finCount: [4, 10, 1, 6, "Collector vanes", "Collector"],
  reach: [44, 54, 0.5, 48, "Collector centre X (m)", "Collector"],
  armHeight: [7, 18, 0.5, 13, "Collector crown (m)", "Collector"],
  relief: [0.6, 1.6, 0.05, 1, "Volcanic relief", "River"],
  lavaDrop: [6, 24, 0.5, 11, "River drop (m)", "River"],
  flowHeat: [0, 1, 0.01, 0.82, "Flow heat", "River"],
  rockSeed: [1, 65535, 1, 410, "Basalt seed", "River"],
  drum: [16, 34, 0.5, 25, "Centrifuge height (m)", "Plant"],
  stageCount: [3, 8, 1, 5, "Rotor collars", "Plant"],
  spires: [2, 6, 1, 4, "Extraction spars per side", "Plant"],
  observation: [6, 8, 0.1, 7.5, "Outer control radius (m)", "Landing"],
  shellFins: [3, 8, 1, 5, "Panel ribs", "Construction"],
  gantryRise: [2, 5, 0.1, 4, "Upper gallery rise (m)", "Plant"],
  view: [0, 9, 1, 0, "Inspection viewpoint", "View"],
} as const);

export type Settings = typeof controls.defaults;
export type Edits = Partial<Settings>;
export type { Detail };
type Key = keyof Settings;
const threshold = ["gateWidth", "gateHeight"] as const;
const windowFields = ["paneHeight", "sill", "splay"] as const;
const tableFields = ["seats", "tableWidth", "spacing"] as const;
const instrument = ["bankCount", "screenHeight"] as const;
const controlsByPart = {
  chair: ["backHeight"],
  table: tableFields,
  console: instrument,
  light: ["lampLength", "lampWidth"],
  window: [...windowFields, "paneWidth"],
  portal: [...threshold, "gateDepth"],
  corridor: [...threshold, "shellFins", "passageWidth", "passageDepth", "fixturePitch", "cutaway"],
  conference: [
    ...threshold,
    "shellFins",
    ...windowFields,
    ...tableFields,
    "conferenceWidth",
    "backHeight",
    "fixturePitch",
    "cutaway",
  ],
  operations: [
    ...threshold,
    "shellFins",
    ...instrument,
    "chamberWidth",
    "chamberDepth",
    "consoleBanks",
    "fixturePitch",
    "cutaway",
  ],
  landing: ["padRadius", "padSectors"],
  bridge: ["length", "fixturePitch", "railHeight"],
  balcony: ["railHeight", "fixturePitch", "lavaDrop", "turnLeft", "tee"],
  conduit: ["length", "pipeRadius", "fixturePitch"],
  slope: ["length", "railHeight", "fixturePitch"],
  courtyard: ["railHeight", "lavaDrop"],
  dispatch: [...threshold, ...instrument, "observation", "shellFins", "cutaway"],
  separator: ["drum", "stageCount", "lavaDrop"],
  plant: [...instrument, "drum", "stageCount", "spires", "fixturePitch", "lavaDrop", "railHeight"],
  liftway: ["length", "gantryRise", "railHeight", "fixturePitch"],
  collector: ["finCount", "armHeight", "lavaDrop", "railHeight", "fixturePitch"],
} as const satisfies Record<string, readonly Key[]>;
export type Component = keyof typeof controlsByPart;
export const components = Object.keys(controlsByPart) as Component[];
export type Subject = Component | "facility";

/** @param part - A reusable component or the connected installation.
 * @returns Only controls consumed by that product. Assembly join mouths are
 * fixed to the bank datum; free-standing portals can adapt to larger runs. */
export function fieldsFor(part: Subject) {
  const shared: string[] = ["lod", "wear"];
  shared.push("steel", "polish");
  if (!["bridge", "slope", "balcony", "light", "liftway"].includes(part)) shared.push("enamel");
  if (!["chair", "console", "light", "window", "table", "separator"].includes(part))
    shared.push("deck");
  if (
    [
      "corridor",
      "operations",
      "console",
      "conference",
      "portal",
      "table",
      "collector",
      "separator",
      "dispatch",
      "courtyard",
      "plant",
    ].includes(part)
  )
    shared.push("accent");
  if (part !== "chair") shared.push("intensity");
  const local: readonly string[] = part === "facility" ? [] : controlsByPart[part];
  return controls.fields
    .filter(({ key }) =>
      part === "facility"
        ? ![
            "length",
            "gateWidth",
            "gateHeight",
            "paneWidth",
            "lampLength",
            "lampWidth",
            "turnLeft",
            "tee",
          ].includes(key)
        : local.includes(key) || shared.includes(key),
    )
    .map((f) =>
      f.key === "length" && (part === "slope" || part === "liftway") && f.kind === "range"
        ? { ...f, min: part === "slope" ? 8 : 16 }
        : f,
    );
}

/** @param lod - Geometry complexity only. @param edits - Independent deltas;
 * no hidden style, room name or seed selects a hardwired arrangement. */
export function read(lod: Detail, edits: Edits = {}) {
  if (![0, 1, 2].includes(lod)) throw new RangeError("Expected a supported Mustafar mesh LOD.");
  return controls.resolve(lod, edits);
}

/** @param part - Card whose field subset will be shown. @param edits - Preset
 * overrides only; never bypass the same grid of legal values as live edits. */
export function valuesFor(part: Subject, edits: Edits = {}): GalleryValues {
  const c = read(1, edits);
  return Object.fromEntries(fieldsFor(part).map(({ key }) => [key, c[key as Key]]));
}
