import type { VectorMap } from "@scenurgy/generation-pack";

/** Editable settlement envelope and its lane. The generator fits the strips;
 * no building, field or stock water point is pinned in this example. */
export const ruralExample: { name: string; map: VectorMap } = {
  name: "Medieval Croft Hamlet",
  map: {
    mode: "exterior",
    version: 1,
    seed: 3301,
    context: {
      era: "medieval",
      tradition: "rural-croft",
      density: 0.37,
      urbanDetail: 1,
      urbanSpread: 0,
    },
    features: [
      {
        kind: "area",
        role: "settlement",
        id: "Hamlet-grants",
        points: [
          { x: -192, z: -132 },
          { x: 256, z: -132 },
          { x: 256, z: 177 },
          { x: -192, z: 177 },
        ],
      },
      {
        kind: "line",
        role: "road",
        id: "Hamlet-lane",
        points: [
          { x: -180, z: 20 },
          { x: 30, z: 60 },
          { x: 92, z: 53 },
          { x: 245, z: 77 },
        ],
        width: 5.5,
      },
    ],
  },
};
