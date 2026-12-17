import { walledBorough } from "./enclosure-example";
import type { VectorMap, XZ } from "@scenurgy/generation-pack";
import { ruralExample } from "./rural-examples";
import { russiaWorldExamples } from "./russia-world-examples";
import { urbanExamples } from "./urban-examples";
import { amusementCourtExamples } from "./amusement-court-examples";

/** Coordinates only; each example travels through exactly the same worker path as a sketch. */
const path = (...pairs: [number, number][]): XZ[] => pairs.map(([x, z]) => ({ x, z }));
export const examples: readonly { name: string; map: VectorMap }[] = [
  {
    name: "Metropolis",
    map: {
      version: 1,
      seed: 321,
      mode: "exterior",
      context: { era: "modern", cost: 0.69, density: 0.93 },
      features: [
        {
          id: "Core",
          kind: "area",
          role: "city",
          points: path([-510, -420], [510, -460], [635, 136], [225, 560], [-440, 380]),
        },
      ],
    },
  },
  {
    name: "Opposite banks",
    map: {
      version: 1,
      seed: 167,
      mode: "exterior",
      features: [
        {
          id: "Old-town",
          kind: "area",
          role: "settlement",
          context: { era: "medieval", gothic: 0.6 },
          points: path([-222, -68], [-62, -64], [-49, 47], [-90, 148], [-224, 119]),
        },
        {
          id: "New-town",
          kind: "area",
          role: "city",
          context: { era: "modern", density: 0.91 },
          points: path([87, -136], [235, -171], [241, 90], [114, 84], [72, 16]),
        },
        {
          id: "Water",
          kind: "line",
          role: "river",
          width: 18,
          points: path([30, -283], [-11, -101], [13, 52], [48, 124], [-18, 259]),
        },
        { id: "Crossing", kind: "line", role: "road", width: 7, points: path([-45, 4], [63, 22]) },
      ],
    },
  },
  {
    name: "Highland grotto",
    map: {
      version: 1,
      seed: 817,
      mode: "exterior",
      features: [
        {
          id: "Massif",
          kind: "area",
          role: "mountain",
          points: path([-98, -98], [272, -118], [240, 233], [60, 260], [-94, 175]),
        },
        {
          id: "Woods",
          kind: "area",
          role: "forest",
          points: path([-110, -140], [21, -40], [3, 78], [-112, 133]),
        },
        { id: "Mouth", kind: "point", role: "cave", at: { x: 64, z: 48 }, yaw: 0 },
      ],
    },
  },
  {
    name: "Furnished rooms",
    map: {
      version: 1,
      seed: 321,
      mode: "interior",
      context: { era: "modern", gothic: 0.4, cost: 0.64 },
      features: [
        { id: "Entrance", kind: "point", role: "entry", at: { x: 24, z: 22 }, yaw: 0 },
        { id: "Destination", kind: "point", role: "exit", at: { x: 68, z: 79 } },
        {
          id: "Seat",
          kind: "point",
          role: "object",
          at: { x: 32, z: 46 },
          need: { classId: "sofa", context: { royal: 0.9 } },
        },
      ],
    },
  },
  {
    name: "Bent corridor",
    map: {
      version: 1,
      seed: 63,
      mode: "interior",
      features: [
        { id: "Library", kind: "point", role: "room", at: { x: 24, z: 42 }, width: 12, depth: 10 },
        { id: "Archive", kind: "point", role: "room", at: { x: 64, z: 72 }, width: 14, depth: 12 },
        {
          id: "Passage",
          kind: "line",
          role: "corridor",
          points: path([24, 42], [64, 42], [64, 72]),
          width: 3,
        },
      ],
    },
  },
  { name: "Seed only · exterior", map: { version: 1, seed: 372, mode: "exterior", features: [] } },
  { name: "Seed only · interior", map: { version: 1, seed: 372, mode: "interior", features: [] } },
  {
    name: "Timber Merchant Town",
    map: {
      version: 1,
      mode: "exterior",
      seed: 1877,
      context: {
        era: "medieval",
        tradition: "timber-merchant",
        density: 0.88,
        urbanSpread: 0,
        urbanDetail: 1,
        cost: 0.57,
        warmth: 0.47,
      },
      features: [
        {
          id: "Guild-borough",
          kind: "area",
          role: "city",
          points: path(
            [-157, -91],
            [-32, -152],
            [159, -127],
            [261, -41],
            [274, 139],
            [182, 250],
            [27, 263],
            [-104, 204],
            [-153, 81],
          ),
        },
        {
          id: "Dyers-lane",
          kind: "line",
          role: "road",
          width: 5.5,
          points: path([-127, 7], [3, 34], [53, 58]),
        },
        {
          id: "Cloth-market",
          kind: "line",
          role: "road",
          width: 8,
          points: path([53, 58], [99, 42], [165, 38], [228, 22]),
        },
        {
          id: "Mill-lane",
          kind: "line",
          role: "road",
          width: 4.8,
          points: path([53, 58], [90, 104], [123, 173]),
        },
        {
          id: "Guild-well",
          kind: "point",
          role: "object",
          at: { x: 68, z: 63 },
          need: { classId: "draw-well" },
        },
        {
          id: "Carters-inn",
          kind: "point",
          role: "object",
          at: { x: 120, z: 56 },
          yaw: Math.PI + Math.atan2(4, 66),
          need: {
            classId: "coaching-inn",
            params: { width: 14.1, depth: 17.2, floors: 3, emblem: "key" },
          },
        },
      ],
    },
  },
  {
    name: "Warm Masonry Hilltown",
    map: {
      version: 1,
      mode: "exterior",
      seed: 342,
      context: {
        era: "medieval",
        tradition: "warm-masonry",
        cost: 0.62,
        density: 0.47,
        urbanDetail: 1,
        urbanSpread: 0,
        urbanRelief: 1,
        warmth: 0.82,
      },
      features: [
        {
          id: "Terrace-borough",
          kind: "area",
          role: "city",
          points: path(
            [-150, 73],
            [-102, 23],
            [37, 5],
            [136, 38],
            [188, 91],
            [203, 165],
            [122, 262],
            [32, 308],
            [-104, 277],
            [-149, 208],
          ),
        },
        // The old ridge road separates long western parcels from broken,
        // shorter east lanes. Both contour ways meet the ridge at real nodes.
        {
          id: "Ridge-way",
          kind: "line",
          role: "road",
          width: 5.5,
          points: path([25, 37], [32, 91], [32, 153.4], [32, 172], [32, 232], [24, 275]),
        },
        {
          id: "Vintners-row",
          kind: "line",
          role: "road",
          width: 4,
          points: path([-128, 153.4], [-29, 153.4], [32, 153.4]),
        },
        {
          id: "High-row",
          kind: "line",
          role: "road",
          width: 4,
          points: path([-29, 172], [32, 172]),
        },
        {
          id: "West-spine",
          kind: "line",
          role: "road",
          width: 5.5,
          points: path([-35, 51], [-29, 91], [-29, 153.4], [-29, 172], [-30, 232], [-37, 262]),
        },
        {
          id: "South-bank",
          kind: "line",
          role: "road",
          width: 4.6,
          points: path([-124, 94], [-79, 92], [-29, 91], [32, 91], [83, 72], [130, 101]),
        },
        {
          id: "North-bank",
          kind: "line",
          role: "road",
          width: 4.6,
          points: path([-119, 228], [-82, 230], [-30, 232], [32, 232], [75, 213], [131, 231]),
        },
        {
          id: "Stone-market",
          kind: "line",
          role: "road",
          width: 5,
          points: path([32, 153.4], [83, 134], [130, 101], [159, 117]),
        },
        {
          id: "Potters-loop",
          kind: "line",
          role: "road",
          width: 4.2,
          points: path([75, 213], [66, 183], [83, 134]),
        },
        {
          id: "Old-gate",
          kind: "line",
          role: "road",
          width: 4,
          points: path([66, 183], [117, 164], [162, 172], [185, 156]),
        },
        // Real receiving streets at the outer terminals avoid speculative
        // joins through the same narrow wall-side block.
        {
          id: "Weavers-row",
          kind: "line",
          role: "road",
          width: 4.1,
          points: path([-79, 92], [-82, 230]),
        },
        {
          id: "Tanners-link",
          kind: "line",
          role: "road",
          width: 4.2,
          points: path([83, 134], [117, 164]),
        },
        {
          id: "West-fold",
          kind: "line",
          role: "road",
          width: 4.1,
          points: path([-124, 94], [-128, 153.4], [-119, 228]),
        },
        {
          id: "Shearers-way",
          kind: "line",
          role: "road",
          width: 4.1,
          points: path([159, 117], [185, 156]),
        },
        {
          id: "Dyers-way",
          kind: "line",
          role: "road",
          width: 4.1,
          points: path([131, 231], [149, 207], [162, 172]),
        },
        {
          id: "Lower-circuit",
          kind: "line",
          role: "road",
          width: 4.4,
          points: path([-35, 51], [25, 37]),
        },
        {
          id: "Upper-circuit",
          kind: "line",
          role: "road",
          width: 4.4,
          points: path([-37, 262], [24, 275]),
        },
      ],
    },
  },
  ruralExample,
  {name:"Double-wall Borough",map:walledBorough()},
  ...urbanExamples,
  ...russiaWorldExamples,
  ...amusementCourtExamples,
];
