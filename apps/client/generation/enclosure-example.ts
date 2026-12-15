import type { VectorMap, XZ } from "@scenurgy/generation-pack";

const line = (...row: [number, number][]): XZ[] =>
  row.map(([x, z]) => ({
    x: x + 29.8,
    z: z + 42.2,
  }));

/** Both gates straddle real owner seams. There are no pinned buildings,
 * inferred street endpoints masquerading as gate sockets, or display-only
 * paths; removing a street changes which frontages are eligible. */
export function walledBorough(): VectorMap {
  const road = (id: string, width: number, ...points: [number, number][]) => ({
    id,
    kind: "line" as const,
    role: "road" as const,
    width,
    points: line(...points),
  });
  return {
    version: 1,
    mode: "exterior",
    seed: 829,
    context: {
      era: "medieval",
      tradition: "timber-merchant",
      density: 0.68,
      urbanDetail: 1,
      urbanSpread: 0,
      urbanRelief: 0.16,
      warmth: 0.62,
      cost: 0.53,
    },
    features: [
      {
        id: "Upper-borough",
        kind: "area",
        role: "city",
        enclosure: { approach: "South-ascent", outer: "Low-trace", inner: "High-trace" },
        points: line(
          [-132, -104],
          [118, -104],
          [155, -49],
          [140, 76],
          [72, 137],
          [-59, 151],
          [-148, 84],
          [-176, -28],
        ),
      },
      {
        id: "Low-trace",
        kind: "area",
        role: "context",
        points: line(
          [-118, -83],
          [96, -83],
          [127, -46],
          [119, 59],
          [48, 115],
          [-71, 116],
          [-140, 59],
          [-146, -29],
        ),
      },
      {
        id: "High-trace",
        kind: "area",
        role: "context",
        points: line(
          [-88, -42],
          [65, -42],
          [96, -17],
          [87, 47],
          [38, 77],
          [-55, 80],
          [-104, 39],
          [-108, -13],
        ),
      },
      road(
        "South-ascent",
        4.15,
        [-30, -146],
        [-30, -70],
        [-11, -58],
        [-11, -8],
        [-11, 40],
        [-11, 63],
      ),
      road("Market-cross", 6.8, [-73, -6], [-51, -8], [-11, -8], [35, -8], [68, -6]),
      road("Weavers-cross", 4.2, [-69, 31], [-52, 38], [-11, 40], [32, 39], [62, 31]),
      road("Church-lane", 4.1, [-51, -8], [-52, 38]),
      road("West-close", 4, [-73, -6], [-78, 14], [-69, 31]),
      road("Bakers-lane", 4.1, [35, -8], [32, 39]),
      road("East-close", 3.9, [68, -6], [72, 10], [62, 31]),
      road("Upper-place", 4.6, [-52, 38], [-41, 59], [-11, 63], [21, 59], [32, 39]),
    ],
  };
}
