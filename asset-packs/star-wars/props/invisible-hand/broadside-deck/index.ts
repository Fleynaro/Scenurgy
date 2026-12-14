import type { GalleryBuilder, GalleryBuildContext, GalleryValues } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import type { Controls } from "../../shared/contract";
import { buildProp } from "../../shared/mount";
import { linkProp } from "../../shared/provider";
import type { Detail } from "../../shared/stock";
import { boxContact } from "../../../levels/invisible-hand/contact";
import { broadsideKinds, propProvider, propType, type BroadsideKind } from "./identity";
import { display } from "./station";
import { festoon } from "./festoon";
import { canisters } from "./canisters";
import { propMount, inspectionModel } from "./workshop";

export {
  broadsideKinds,
  broadsidePropSymbols,
  propProvider,
  propType,
  type BroadsideKind,
} from "./identity";
export { propMount } from "./workshop";
export type { Controls as BroadsidePropEdits } from "../../shared/contract";

const models = { station: display, festoon, canisters };
const images = {
  station: new URL("./station/examples.jpg", import.meta.url).href,
  festoon: new URL("./festoon/examples.jpg", import.meta.url).href,
  canisters: new URL("./canisters/examples.jpg", import.meta.url).href,
};

/** Inspect all measured mating faces before allocating a render stream. */
export function planBroadsideProp(kind: BroadsideKind, edits: Controls = {}) {
  const model = models[kind];
  const construction = model.design(model.settings(edits, true)).describe();
  return { construction, bounds: construction.bounds, mount: propMount(kind) };
}
/** Reusable, local Y-up surfaces. A host must still find a compatible seat
 * and send the local occurrence through its own shared LevelAssembly. */
export function buildBroadsideProp(kind: BroadsideKind, lod: Detail = 0, edits: Controls = {}) {
  const prop = buildProp(models[kind], propMount(kind), lod, edits);
  return { ...prop, contact: boxContact(prop.construction) };
}
export const linkBroadsideProps = (pin: PackPin) =>
  broadsideKinds.map((k) => linkProp(pin, models[k], propProvider(k), propType(k), "deckArt"));
const levels = ["near", "mid", "far"] as const;
export function broadsidePropCards(manifest: {
  readonly version: string;
  readonly namespace: string;
}): GalleryBuilder[] {
  return broadsideKinds.map((kind) => {
    const m = models[kind];
    return {
      id: "invisible-hand-broadside-" + kind,
      name: m.name,
      category: "Props",
      description: m.description,
      tags: ["Star Wars", "Invisible Hand", "Broadside", kind],
      fields: [
        {
          key: "lod",
          kind: "select",
          label: "Detail level",
          group: "View",
          options: levels.map((value) => ({ value, label: value })),
        },
        ...m.fields,
      ],
      presets: m.presets.map(([name, description, edits]) => ({
        name,
        description,
        values: { ...m.settings(edits, true), lod: "near" },
      })),
      presetSheet: { url: images[kind], columns: 3, aspect: 1.25 },
      build: (values) => render(values),
      buildGeometry: render,
    };
    async function render({ lod, ...edits }: GalleryValues, context?: GalleryBuildContext) {
      const i = levels.findIndex((v) => v === lod);
      if (i < 0) throw RangeError("Unknown decorative fitting detail");
      const p = m.settings(edits);
      const { buildGalleryProvider } = await import("@scenurgy/asset-sdk/gallery-provider");
      const result = await buildGalleryProvider(
        manifest,
        (pin) =>
          linkProp(
            pin,
            context ? inspectionModel(m) : m,
            propProvider(kind),
            propType(kind),
            "deckArt",
          ),
        p,
        i,
        27,
        m.finishes(p),
        { min: [-22, -22, -22], max: [22, 22, 22] },
        "standard",
        undefined,
        context?.geometryQuality,
      );
      if (!context) return result;
      return {
        ...result,
        facts: {
          ...result.facts,
          "Geometry (effective)": i === 0 ? context.geometryQuality : "Distance LOD",
        },
      };
    }
  });
}
