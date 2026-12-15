import type { VectorMap } from "@scenurgy/generation-pack";
import { walledBorough } from "../../../apps/client/generation/enclosure-example";

/** Same editable district, a different era-compatible house stock and two
 * straight line constraints. No surveyed wall vertices or gate positions. */
export function inferredBorough(): VectorMap {
  const base = walledBorough();
  const source = base.features.find((f) => f.kind === "area" && f.role === "city");
  if (!source || source.kind !== "area") throw Error("No borough");
  return {
    ...base,
    seed: 1024,
    context: { ...base.context, tradition: "warm-masonry" },
    features: [
      { ...source, enclosure: { approach: "Straight" } },
      {
        kind: "line",
        role: "road",
        id: "Straight",
        width: 3.7,
        points: [
          { x: 33.8, z: -118.8 },
          { x: 33.8, z: -23.8 },
          { x: 33.8, z: 64.2 },
        ],
      },
      {
        kind: "line",
        role: "road",
        id: "Square",
        width: 5,
        points: [
          { x: -21, z: 64.2 },
          { x: 33.8, z: 64.2 },
          { x: 89, z: 64.2 },
        ],
      },
    ],
  };
}
