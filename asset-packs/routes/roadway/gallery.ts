import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import type { GalleryBuilder, GalleryField, GalleryValues } from "@scenurgy/asset-sdk";
import { buildInterchange, buildRoadway, diamond, dividedCrossing, market, orbital, readNetwork, roundabout } from "./index";
import { decodeStrictJson } from "@scenurgy/contracts";
import { courses, roadFields, roadSettings } from "./section";
import type { RoadEdits } from "./section";

/** A single asset-local alignment. The network workshop owns its own graph
 * controls instead of silently overriding these values. */
const shape = {
  length: [2, 250, 0.5, 44, "Horizontal length (m)"],
  bend: [-200, 200, 1, 31, "Signed turn (°)"],
  rise: [-30, 30, 0.1, 1.8, "Rise (m)"],
  bank: [-20, 20, 0.5, 0, "Bank (°)"],
  easing: [0, 1, 0.05, 1, "Level landing blend"],
} as const;
export const detail: GalleryField = {
  key: "lod",
  label: "Detail · 0 near, 2 far",
  kind: "range",
  min: 0,
  max: 2,
  step: 1,
  group: "Inspection",
};
export const sectionFields: GalleryField[] = [
  {
    key: "course",
    label: "Surface substance",
    kind: "select",
    group: "Paving",
    options: courses.map((value) => ({ value, label: value })),
  },
  ...Object.entries(roadFields).map(
    ([key, [min, max, step, , label, group]]): GalleryField => ({
      key,
      label,
      group,
      kind: "range",
      min,
      max,
      step,
      ...(max === 0xffffff ? { display: "color" } : {}),
    }),
  ),
];
const fields: GalleryField[] = [
  detail,
  ...Object.entries(shape).map(
    ([key, [min, max, step, , label]]): GalleryField => ({
      key,
      min,
      max,
      step,
      label,
      group: "Alignment",
      kind: "range",
    }),
  ),
  ...sectionFields,
];
const plain = { stripe: 0, reflectorPitch: 0, shoulder: 0 };
const rural = { ...plain, walkLeft: 0, walkRight: 0, lanes: 1 };
const examples: readonly [string, string, GalleryValues][] = [
  [
    "Civic boulevard",
    "Four lanes climb past a pair of crossing bands. Edit either footway separately.",
    { lanes: 4, crossing: 3, walkLeft: 2.6, walkRight: 2.2, bend: -42, length: 48 },
  ],
  [
    "Winter damage",
    "Failed asphalt, deep basins, cracks and a single raised pavement.",
    {
      length: 23,
      walkLeft: 0,
      holes: 0.35,
      wear: 0.9,
      holeDepth: 0.2,
      holeSize: 1,
      crackDensity: 0.9,
      lineColor: 0xc6bba5,
      medianColor: 0xd09945,
    },
  ],
  [
    "Tollway curve",
    "Cambered six-lane bend with hard shoulders and no footways.",
    {
      length: 82,
      lanes: 6,
      walkLeft: 0,
      walkRight: 0,
      bend: 72,
      shoulder: 2.5,
      bank: -5,
      rise: 6,
      opposing: 0,
    },
  ],
  [
    "Clay farm track",
    "One narrow earthen course without painted markings.",
    {
      ...rural,
      laneWidth: 3.1,
      course: "clay",
      pavement: 0xad7851,
      baseColor: 0x774e31,
      damageColor: 0x754c32,
      holes: 0.22,
      wear: 0.75,
      crackDensity: 0.4,
      bend: 85,
      length: 26,
    },
  ],
  [
    "Cut stone passage",
    "A course of small dressed blocks with dark joints.",
    {
      ...plain,
      lanes: 1,
      course: "stone",
      pavement: 0xa69b84,
      walkColor: 0xbbac8e,
      curb: 0.09,
      jointPitch: 0.5,
      jointColumns: 7,
      length: 15,
      rise: 0,
      bend: 24,
      wear: 0.45,
    },
  ],
  [
    "Timber cartway",
    "A short planked causeway with unpainted edges.",
    {
      ...rural,
      course: "timber",
      pavement: 0x866346,
      baseColor: 0x59402a,
      jointPitch: 0.25,
      jointColumns: 2,
      length: 15,
      bend: 0,
      rise: 1,
      wear: 0.55,
      crackDensity: 0,
    },
  ],
  [
    "Arcology guideway",
    "Luminous cyan separators on steel plates with raised dark rims.",
    {
      course: "steel",
      metallic: 0.55,
      roughness: 0.4,
      pavement: 0x293346,
      walkColor: 0x45536b,
      curbColor: 0x638593,
      medianColor: 0xff7134,
      lineColor: 0x58f9ff,
      emission: 2.6,
      jointPitch: 3,
      jointColumns: 3,
      opposing: 0,
      dash: 5,
      gap: 1,
      wear: 0,
      crackDensity: 0,
      lanes: 3,
      rise: 4,
      bend: 67,
    },
  ],
  [
    "Freight apron",
    "Wide concrete bays, no opposite flow and a short broken white line.",
    {
      course: "concrete",
      lanes: 3,
      laneWidth: 4.2,
      pavement: 0x96938b,
      walkRight: 0,
      opposing: 0,
      shoulder: 1,
      jointPitch: 4,
      jointColumns: 2,
      bend: 0,
      rise: 0,
      dash: 1,
      gap: 2,
      wear: 0.4,
    },
  ],
  [
    "Rough gravel pass",
    "Broken high road, no curb and a sharp return.",
    {
      ...rural,
      course: "gravel",
      pavement: 0x817663,
      damageColor: 0x524a3c,
      holes: 0.35,
      wear: 0.9,
      crackDensity: 0.25,
      length: 46,
      bend: -154,
      rise: 5,
      bank: 3,
    },
  ],
];
const defaults = {
  lod: 0,
  ...roadSettings(),
  ...Object.fromEntries(Object.entries(shape).map(([k, r]) => [k, r[3]])),
};
/** @param v - SDK-admitted editor values. @returns Sparse road inputs. */
export function readSection(v: GalleryValues): RoadEdits {
  return Object.fromEntries(sectionFields.map((f) => [f.key, v[f.key]])) as RoadEdits;
}
/** Resident leaf. Configuration is completely reproducible from the preset data. */
export const roadway: GalleryBuilder = {
  id: "roadway",
  name: "Roadway & sidewalks",
  previewImage: new URL("./examples.jpg", import.meta.url).href,
  category: "Routes",
  heavy: true,
  description:
    "Layer travelled lanes, sections, footways, markings and worn courses on one curved alignment.",
  tags: ["street", "highway", "crosswalk", "road", "ramp", "pothole", "sidewalk", "track"],
  fields,
  presets: examples.map(([name, description, edits]) => ({
    name,
    description,
    values: { ...defaults, ...edits },
  })),
  async build(input) {
    const v = checkedGalleryValues({ fields }, input);
    const path = {
      length: Number(v.length),
      bend: Number(v.bend),
      rise: Number(v.rise),
      bank: Number(v.bank),
      easing: Number(v.easing),
    };
    const out = await buildRoadway(path, readSection(v), Number(v.lod) as 0 | 1 | 2);
    return {
      meshes: out.meshes,
      facts: {
        LOD: Number(v.lod),
        Triangles: out.stats.triangles,
        Lanes: Number(v.lanes),
        Ports: out.ports.length,
        "Damaged bays": out.damaged,
      },
    };
  },
};

/** Whole-network control. Each example is ordinary bounded director JSON;
 * editing nodes or sections never selects any code path by preset name. */
const documents = [
  [
    "Four-ramp diamond",
    "The express span crosses a lower street. Four climbing arms connect four hubs, not the crossing.",
    diamond,
    { reflectorPitch: 8, crackDensity: 0, laneWidth: 3.2 },
  ],
  [
    "Five-way market",
    "Different widths, walking strips and weathered approaches join a shared surface.",
    market,
    { course: "concrete", pavement: 0x887f70, lineColor: 0xffefbf, wear: 0.55, reflectorPitch: 0 },
  ],
  [
    "Hillside orbital",
    "Four curved spans form a closed ring with two exits and unequal elevations.",
    orbital,
    {
      walkLeft: 1.4,
      walkRight: 1.4,
      emission: 0.8,
      lineColor: 0x66dbff,
      medianColor: 0xfaa347,
      metallic: 0.3,
    },
  ],
  [
    "Skewed divided crossroads",
    "Two curved one-way approaches on each side of the avenue leave a real unpaved median; an oblique collector with two crossings meets the open junction.",
    dividedCrossing(),
    { reflectorPitch: 0, crackDensity: 0, lineColor: 0xeee9dd, medianColor: 0xeee9dd },
  ],
  [
    "Four-arm annular roundabout",
    "Curving outer kerbs and deflected mouths, with one circulating lane, a planted island and four lowered pedestrian crossings.",
    roundabout,
    { lanes: 2, laneWidth: 3.45, shoulder: 0.25, walkLeft: 1.85, walkRight: 1.85, lineColor: 0xeee9dd },
  ],
] as const;
const networkFields: GalleryField[] = [
  detail,
  {
    kind: "json",
    key: "graph",
    maxBytes: 32768,
    label: "Nodes, roundabout radii, road links and bridge spans",
    group: "Director graph",
  },
  ...sectionFields,
];
export const interchange: GalleryBuilder = {
  id: "interchange",
  name: "Junctions & interchanges",
  previewImage: new URL("./interchange/layouts.jpg", import.meta.url).href,
  category: "Routes",
  heavy: true,
  featured: true,
  description:
    "Edit one XYZ network: clipped junctions, walking strips, curves, slopes, support and grade separation.",
  tags: ["junction", "interchange", "roundabout", "flyover", "divided avenue", "ramps", "street", "network"],
  fields: networkFields,
  presets: documents.map(([name, description, graph, edits]) => ({
    name,
    description,
    values: { lod: 0, ...roadSettings(), ...edits, graph: JSON.stringify(graph, null, 2) },
  })),
  async build(input) {
    const v = checkedGalleryValues({ fields: networkFields }, input);
    const graph = readNetwork(decodeStrictJson(String(v.graph)));
    const out = await buildInterchange(graph, readSection(v), Number(v.lod) as 0 | 1 | 2);
    return {
      meshes: out.meshes,
      facts: {
        LOD: Number(v.lod),
        Links: out.plan.spans.length,
        "Measured joins": out.joins,
        Ports: out.ports.length,
        "Grade separations": out.gaps.length,
        Triangles: out.stats.triangles,
      },
    };
  },
};
export default [roadway, interchange];
