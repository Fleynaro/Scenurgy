import { levelView } from "../../../shared/view";
import { interiorStage } from "../../../shared/interior-stage";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { bridgeShellDefaults, bridgeShellFields } from "../controls";
import { buildCommandBridgeScene } from "./index";

/** Share exact shell ranges and grid spacing. Files saved before a rise
 * existed restore a level deck; only fresh presets opt into the incline. */
const { rise, landing, rampRun, rampWidth, rampTreads } = bridgeShellDefaults;
const deck = { rise, landing, rampRun, rampWidth, rampTreads };
const values = {
  ...deck,
  upperReturn: true,
  rows: 2,
  consoleWidth: 3.55,
  consoleBays: 2,
  wingTurn: -42,
  wingWidth: 1.72,
  aisleWidth: 2.1,
  bankYaw: 7,
  setback: 0.04,
  pendantDrop: 2.56,
  signal: 0x9cff27,
  emission: 1,
  terminals: true,
  overhead: true,
  command: true,
  cutaway: false,
  spaceView: true,
  sealed: false,
  approach: false,
  lod: 0,
};

const current: GalleryBuilder = {
  id: "invisible-hand-command-bridge",
  category: "Levels",
  name: "Invisible Hand · Forward Command Bridge",
  description:
    "General Grievous's forward bridge, with slanted viewports, banks of green consoles and an attachable aft corridor.",
  tags: ["Star Wars", "Invisible Hand", "Separatist", "Command Bridge", "Interior"],
  heavy: true,
  presetSheet: { url: new URL("./presets.jpg", import.meta.url).href, columns: 3, aspect: 16 / 9 },
  fields: [
    { key: "upperReturn", label: "Reverse upper stations", kind: "toggle", group: "Layout" },
    ...bridgeShellFields.filter((field) => Object.hasOwn(deck, field.key)),
    {
      key: "rows",
      label: "Banks on each side",
      kind: "range",
      min: 0,
      max: 3,
      step: 1,
      group: "Layout",
    },
    {
      key: "consoleWidth",
      label: "Bank width (m)",
      kind: "range",
      min: 1.2,
      max: 4.8,
      step: 0.05,
      group: "Layout",
    },
    {
      key: "consoleBays",
      label: "Panel bays per bank",
      kind: "range",
      min: 1,
      max: 6,
      step: 1,
      group: "Layout",
    },
    {
      key: "aisleWidth",
      label: "Clear aisle (m)",
      kind: "range",
      min: 1.1,
      max: 4.2,
      step: 0.1,
      group: "Layout",
    },
    {
      key: "bankYaw",
      label: "Bank angle (°)",
      kind: "range",
      min: -26,
      max: 26,
      step: 1,
      group: "Layout",
    },
    {
      key: "setback",
      label: "Station offset toward wall",
      kind: "range",
      min: 0,
      max: 0.7,
      step: 0.01,
      group: "Layout",
    },
    {
      key: "wingTurn",
      label: "Console wing turn (°)",
      kind: "range",
      min: -42,
      max: 42,
      step: 1,
      group: "Layout",
    },
    {
      key: "wingWidth",
      label: "Console wing width (m)",
      kind: "range",
      min: 1.2,
      max: 2.2,
      step: 0.02,
      group: "Layout",
    },
    { key: "terminals", label: "Pilot terminals and seats", kind: "toggle", group: "Fittings" },
    { key: "overhead", label: "Overhead displays", kind: "toggle", group: "Fittings" },
    { key: "command", label: "Command station", kind: "toggle", group: "Fittings" },
    {
      key: "pendantDrop",
      label: "Display drop from ceiling (m)",
      kind: "range",
      min: 0.85,
      max: 2.85,
      step: 0.01,
      group: "Fittings",
    },
    {
      key: "signal",
      label: "Display colour",
      kind: "range",
      display: "color",
      min: 0,
      max: 0xffffff,
      step: 1,
      group: "Finish",
    },
    {
      key: "emission",
      label: "Display intensity",
      kind: "range",
      min: 0,
      max: 1,
      step: 0.01,
      group: "Finish",
    },
    { key: "sealed", label: "Close aft door", kind: "toggle", group: "Access" },
    { key: "approach", label: "Fit a native corridor", kind: "toggle", group: "Access" },
    { key: "cutaway", label: "Survey cutaway", kind: "toggle", group: "Inspection" },
    { key: "spaceView", label: "Stars beyond the viewports", kind: "toggle", group: "Inspection" },
    {
      key: "lod",
      label: "Detail level",
      kind: "range",
      min: 0,
      max: 2,
      step: 1,
      group: "Inspection",
    },
  ],
  presets: [
    {
      name: "Episode III · Crew stations",
      description: "Ramped command dais, paired watch stations and a raked pressure visor.",
      values,
    },
    {
      name: "Ship survey · Open access",
      description: "Expose the station layout and inspect the genuine aft corridor joint.",
      values: { ...values, cutaway: true, approach: true, lod: 1 },
    },
    {
      name: "Cold bridge · Sealed aft door",
      description: "Low emission, fewer stations and a physical closed aft door.",
      values: { ...values, sealed: true, emission: 0.02, overhead: false, rows: 1, wingTurn: 0 },
    },
  ],
  async build(data, project = levelView) {
    const number = (key: string) => {
      const value = data[key];
      if (typeof value !== "number" || !Number.isFinite(value))
        throw TypeError("Invalid bridge control: " + key);
      return value;
    };
    const toggle = (key: string) => {
      const value = data[key];
      if (typeof value !== "boolean") throw TypeError("Invalid bridge toggle: " + key);
      return value;
    };
    const lod = number("lod");
    if (lod !== 0 && lod !== 1 && lod !== 2) throw RangeError("Invalid bridge level of detail");
    const finish = { emission: number("emission"), signal: number("signal") };
    const sealed = toggle("sealed");
    const result = await buildCommandBridgeScene(lod, {
      shell: {
        sealed,
        cutaway: toggle("cutaway"),
        spaceView: toggle("spaceView"),
        rise: number("rise"),
        landing: number("landing"),
        rampRun: number("rampRun"),
        rampWidth: number("rampWidth"),
        rampTreads: number("rampTreads"),
      },
      layout: {
        rows: number("rows"),
        aisleWidth: number("aisleWidth"),
        bankYaw: (number("bankYaw") * Math.PI) / 180,
        setback: number("setback"),
        overhead: toggle("overhead"),
        commandStation: toggle("command"),
      },
      console: { ...finish, width: number("consoleWidth"), bays: number("consoleBays") },
      terminal: finish,
      chair: finish,
      pendant: { ...finish, drop: number("pendantDrop") },
      upperReturn: toggle("upperReturn"),
      terminals: toggle("terminals"),
      wingTurn: number("wingTurn"),
      wingWidth: number("wingWidth"),
      ...(!sealed && toggle("approach") ? { approach: {} } : {}),
    });
    // Looking aft from the open centreline keeps the raised bridge, ramp
    // and wing returns in frame without starting inside the rear consoles.
    const { width, height, depth, light, glow } = bridgeShellDefaults;
    return project(
      {
        ...result,
        stage: interiorStage({
          width,
          height,
          depth,
          tint: light,
          glow,
          cutaway: toggle("cutaway"),
          heading: Math.PI,
          camera: [0, 1.43, 0.4 * depth, 0, 1.58, -0.23 * depth, 0.99],
        }),
      },
      result,
    );
  },
};

export const commandBridgeSceneGallery: GalleryBuilder = {
  ...current,
  previousSettings: [
    {
      fields: current.fields.filter(
        (field) => field.key !== "upperReturn" && !Object.hasOwn(deck, field.key),
      ),
      additions: { ...deck, rise: 0, upperReturn: false },
    },
  ],
};
