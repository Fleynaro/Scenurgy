import type { GalleryBuilder, GalleryPreset } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { linkWalkway } from "./builder";
import { symbol } from "./identity";
import { decodeWalkwayParameters, fields, type Controls } from "./parameters";
import { palette } from "./shape";

/** @param name - Inspector title only. @param description - Editable starting point.
 * @param changes - Sparse public inputs; no geometry is keyed by example names. */
function example(name: string, description: string, changes: Partial<Controls>): GalleryPreset {
  const p = decodeWalkwayParameters(changes);
  const values = Object.fromEntries(fields.map(({ key }) => [key, p[key as keyof Controls]]));
  return { name, description, values: { ...values, lod: "near" } };
}
export default {
  id: "walkway",
  name: "Suspended walkway",
  category: "Levels",
  tags: ["Star Wars", "Deck", "Platform", "Modular", "Ring"],
  description:
    "Open shafts, freestanding arcs, service pads and marked bridges for a modular level.",
  presetSheet: {
    url: new URL("./presets.jpg", import.meta.url).href,
    columns: 2,
    aspect: 1444 / 1216,
  },
  fields: [
    ...fields,
    {
      key: "lod",
      label: "Geometry detail",
      group: "Inspection",
      kind: "select",
      options: ["near", "mid", "far"].map((value) => ({ value, label: value })),
    },
  ],
  presets: [
    example("Shaft annulus", "An unobstructed central bore with radial triplets of light.", {}),
    example("Axial bridge", "A gold four-cell inlay and independent perimeter lights.", {
      shape: "span",
      stripePattern: "grid",
      length: 14,
      width: 2.45,
      pitch: 1.8,
      duty: 0.58,
    }),
    example("Return sweep", "Clockwise connector with a colder, tighter light cadence.", {
      shape: "arc",
      sweepDegrees: -135,
      yawDegrees: 132,
      radius: 4.7,
      width: 1.7,
      lightColor: 0xa5edff,
      pitch: 1.15,
      bars: 2,
    }),
    example("Console pad", "A flat terminal platform, no opening or bars across its centre.", {
      shape: "pad",
      radius: 2.55,
      stripePattern: "edge",
      thickness: 0.34,
      pitch: 1.05,
      dashDuty: 0.55,
      dashWidth: 0.045,
    }),
  ],
  /** @param values - Complete editor state. @returns Real SDK buffers checked at the selected LOD. */
  async build({ lod, ...values }) {
    if (lod !== "near" && lod !== "mid" && lod !== "far") throw Error("Unknown walkway detail");
    const { starWarsManifest } = await import("../../worker-assets");
    const p = decodeWalkwayParameters(values),
      level = lod === "near" ? 0 : lod === "mid" ? 1 : 2;
    const finishes = Object.fromEntries(
      Object.entries(palette(p)).map(([k, f]) => [symbol("coat." + k), f]),
    );
    const result = await buildGalleryProvider(
      starWarsManifest,
      linkWalkway,
      p,
      level,
      0,
      finishes,
      {
        min: [-82, -2, -82],
        max: [82, 1, 82],
      },
    );
    return { ...result, stage: { profile: "deck" as const, elevation: 0.74 } };
  },
} satisfies GalleryBuilder;
