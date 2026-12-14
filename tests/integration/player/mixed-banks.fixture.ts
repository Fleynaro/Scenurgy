import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";

/** Coarse director input shared by the ordinary region and checkpoint proofs.
 * No road courses, building/vehicle poses, deck stations, or feeder mouths.
 * @param sealed - Close every possible path across the two role polygons,
 * without removing the river, the crossing requirement or either district. */
export function mixedBanks(sealed = false): SiteSketch {
  const size = 27;
  const zone = (id: string, x: number, z: number, east: number, south: number) => ({
    id,
    vertices: [
      [x, z],
      [east, z],
      [east, south],
      [x, south],
    ] satisfies Cell[],
  });
  return {
    size,
    cellSize: 5.85,
    relief: 3.2,
    vegetation: 0.32,
    lakes: 0,
    rivers: 0,
    style: { period: 0.72, richness: 0.69, hue: 171 },
    zones: [
      zone("channel", 10, 3, 15, size - 3),
      zone("freightward", 2, 3, 10, size - 3),
      zone("riders", 17, 3, size - 2, size - 3),
    ],
    features: [{ id: "estuary", kind: "river", crossing: true, zones: ["channel"] }],
    items: [
      { id: "freight", form: "move:Freight", uses: ["move:use.Road"], zones: ["freightward"] },
      { id: "commuter", form: "move:Transit", uses: ["move:use.Road"], zones: ["riders"] },
    ],
    links: [{ kind: "connect", from: "freight", to: "commuter", distance: 1, via: "estuary" }],
    samples: [
      // Keep both frontage sides dry. Neither the exact water course nor
      // the location/height of a road or bridge is specified.
      ...Array.from({ length: size }, (_, z) =>
        [0, size - 1].map((x) => ({ at: [x, z] as const, layer: "water" as const, value: 0 })),
      ).flat(),
      ...(sealed
        ? Array.from({ length: size }, (_, z) => ({
            at: [12, z] as const,
            layer: "road" as const,
            value: 0,
          }))
        : []),
    ],
    frontages: [
      {
        id: "escarpment",
        type: "built:MultiFamily",
        min: [size + 2, 3],
        end: [size + 38, 17],
        count: [2, 2],
        floors: [3, 4],
      },
      {
        id: "wharfworks",
        type: "built:Production",
        min: [-37, 4],
        end: [-3, 25],
        count: [2, 2],
        floors: [1, 2],
      },
    ],
  };
}
