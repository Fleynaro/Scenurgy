import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import type { GalleryBuilder, GalleryField, GalleryValues } from "@scenurgy/asset-sdk";
import { bridgeFields, bridgeSettings, buildBridge } from "./index";

/** Workshop coordinates only: a composed span receives its origin from its
 * caller, not from a hard-coded crossroad or a particular starting example. */
const shape = {
  length: [4, 250, 0.5, 60, "Deck run (m)"],
  width: [1, 60, 0.1, 10, "Clear deck (m)"],
  elevation: [-20, 45, 0.25, 7, "Start Y (m)"],
  turn: [-165, 165, 1, 0, "Turn (°)"],
  bank: [-12, 12, 0.5, 0, "Crossfall (°)"],
  rise: [-15, 15, 0.25, 0, "Rise (m)"],
  easing: [0, 1, 0.05, 1, "Level landings"],
  lod: [0, 2, 1, 0, "Detail · 0 near, 2 far"],
} as const;
const values = Object.fromEntries(
  Object.entries({ ...shape, ...bridgeFields }).map(([k, r]) => [k, r[3]]),
);
const fields: GalleryField[] = Object.entries({ ...shape, ...bridgeFields }).map(
  ([key, [min, max, step, , label]]) => ({
    key,
    min,
    max,
    step,
    label,
    kind: "range",
    group: Object.hasOwn(shape, key) ? "Alignment" : max === 0xffffff ? "Finishes" : "Structure",
    ...(max === 0xffffff ? { display: "color" } : {}),
  }),
);
const presets: readonly [string, string, GalleryValues][] = [
  [
    "Harbour stays",
    "One mast pair, an open navigation span and steel fan stays.",
    {
      length: 68,
      piers: 1,
      towerHeight: 14,
      stays: 9,
      member: 0.26,
      frameColor: 0x2d6073,
      trimColor: 0xf4d5a1,
    },
  ],
  [
    "Hillside slip road",
    "A descending, cambered viaduct with paired piers.",
    { length: 74, turn: -71, bank: 4, rise: -4, elevation: 11, piers: 4, railRows: 3 },
  ],
  [
    "Riveted crossing",
    "Short panels, structural diagonals and oxidised paint.",
    {
      length: 41,
      trussHeight: 4.2,
      panelLength: 4,
      frameColor: 0x9a4a31,
      trimColor: 0xdee1ca,
      metal: 0.7,
      wear: 0.75,
      piers: 1,
    },
  ],
  [
    "Stone footway",
    "Short single span with no intermediate foundations.",
    {
      length: 12,
      width: 3.2,
      deckColor: 0xb9a37f,
      frameColor: 0x675847,
      trimColor: 0x8c7559,
      metal: 0.05,
      piers: 0,
      girderCount: 0,
      girderDepth: 0,
      railRows: 3,
      panelLength: 2,
    },
  ],
  [
    "Lightline",
    "A high arc with emissive edge markers and one shaft per seat.",
    {
      turn: 60,
      piers: 2,
      shaftSpread: 0,
      glow: 2.4,
      trimColor: 0x58fafd,
      frameColor: 0x243846,
      deckColor: 0x657187,
      wear: 0,
      trussHeight: 1.8,
    },
  ],
  [
    "Bare heavy transfer",
    "A stripped down platform carrying a separate deck profile.",
    { length: 54, width: 16, piers: 2, railHeight: 0, railRows: 0, girderCount: 7, pierWidth: 2.1 },
  ],
];
/** Public gallery leaf: no placement, World writes or asynchronous nested workers. */
export const bridges: GalleryBuilder = {
  id: "bridges",
  name: "Bridges & flyovers",
  category: "Routes",
  tags: ["bridge", "viaduct", "trestle", "truss", "cable", "deck"],
  heavy: true,
  previewImage: new URL("./examples.jpg", import.meta.url).href,
  description:
    "Sweep a structural deck with editable piers, diagonal webs, stays and edge hardware.",
  fields,
  presets: presets.map(([name, description, edits]) => ({
    name,
    description,
    values: { ...values, ...edits },
  })),
  async build(input) {
    const v = checkedGalleryValues({ fields }, input);
    const structure = bridgeSettings(
      Object.fromEntries(Object.keys(bridgeFields).map((key) => [key, Number(v[key])])),
    );
    const path = {
      length: Number(v.length),
      origin: [0, Number(v.elevation), 0] as const,
      rise: Number(v.rise),
      bend: Number(v.turn),
      bank: Number(v.bank),
      easing: Number(v.easing),
    };
    const out = await buildBridge(path, Number(v.width), structure, Number(v.lod) as 0 | 1 | 2);
    return {
      meshes: out.meshes,
      facts: {
        LOD: Number(v.lod),
        Triangles: out.stats.triangles,
        "Static faces": out.contact.length / 9,
        Ports: out.ports.length,
        Shafts: out.supports.length,
      },
    };
  },
};
export default [bridges];
