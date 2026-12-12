import { type GalleryBuilder, type GalleryField } from "@scenurgy/asset-sdk";
import { controls, settings, finishes, type ConsoleControls } from "./controls";
import { linkConsole } from "./provider";
export { consoleProvider, consoleType, consoleSymbols } from "./identity";
export { linkConsole, ConsoleBuilder } from "./provider";
export { buildConsole, placeConsole, type ConsolePlacement } from "./mount";
export { consoleDeckMount } from "./stock";
export type { ConsoleControls } from "./controls";

const modes = ["near", "mid", "far"];
const detail: GalleryField = {
  key: "lod",
  label: "Geometry detail",
  kind: "select",
  group: "Representation",
  options: modes.map((value) => ({ value, label: value })),
};
/** @param name - Editor label only. @param description - Intended differences.
 * @param options - Editable overrides. @returns Complete recipe plus display LOD. */
function preset(name: string, description: string, options: Partial<ConsoleControls> = {}) {
  return { name, description, values: { ...settings(options, true), lod: "near" } };
}
/** @param manifest - Installed edition, including this component's catalog entries.
 * @returns Models card. No preset name or asset path reaches the SDK operation. */
export function consoleGallery(manifest: {
  readonly namespace: string;
  readonly version: string;
}): GalleryBuilder {
  return {
    id: "console",
    name: "Control console",
    description:
      "Angled three-bank desk with a drum, inset displays and individually addressable switches.",
    category: "Props",
    tags: ["Star Wars", "console", "controls", "Theed", "desk", "industrial"],
    fields: [detail, ...controls],
    presetSheet: {
      url: new URL("./examples.jpg", import.meta.url).href,
      columns: 2,
      aspect: 660 / 566,
    },
    presets: [
      preset(
        "Generator lookout",
        "Paired banks, blue-grey enamel, red and blue keys and a banded drum.",
      ),
      preset("Single station", "A narrow spine and no wings; two floor shoes.", {
        left: false,
        right: false,
        drum: false,
        spine: 0.9,
        tilt: 21,
        columns: 7,
        rows: 3,
        shell: 0x998a67,
        frame: 0x493e34,
        blue: 0xffbc55,
      }),
      preset("Port return", "One swept bank and a pale, glass-heavy face.", {
        right: false,
        sweep: 41,
        tilt: 48,
        wing: 1.22,
        depth: 0.2,
        drum: false,
        shell: 0xd2d2c9,
        red: 0xffae4e,
        blue: 0x23e7d3,
        readouts: 5,
        dials: 1,
        gloss: 0.73,
        wear: 0.04,
      }),
      preset(
        "Dark switchboard",
        "Straight banks without screens; dull caps and distressed enamel.",
        {
          sweep: 0,
          panels: false,
          slots: 8,
          tilt: 19,
          emission: 0,
          wear: 0.87,
          gloss: 0.1,
          shell: 0x72594d,
          columns: 6,
          toggles: 9,
          dials: 4,
          radius: 0.15,
        },
      ),
    ],
    async build({ lod, ...raw }) {
      const level = typeof lod === "string" ? modes.indexOf(lod) : -1;
      if (level < 0) throw RangeError("Unknown console detail");
      const p = settings(raw);
      const { buildGalleryProvider } = await import("@scenurgy/asset-sdk/gallery-provider");
      return buildGalleryProvider(manifest, linkConsole, p, level, p.seed, finishes(p));
    },
  };
}
