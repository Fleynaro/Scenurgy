import type { Area, Context, Line, VectorMap, XZ } from "@scenurgy/generation-pack";

type Pairs = readonly (readonly [number, number])[];
/** @param pairs - Signed survey coordinates in XZ metres. @returns Vector vertices. */
const points = (pairs: Pairs): XZ[] => pairs.map(([x, z]) => ({ x, z }));

/** @param id - Stable readable feature key. @param role - Area purpose.
 * @param vertices - Unclosed XZ ring. @param context - Optional local overrides.
 * @returns An ordinary polygon, equally editable in the authoring board. */
const area = (id: string, role: Area["role"], vertices: Pairs, context?: Context): Area => ({
  kind: "area",
  id,
  role,
  points: points(vertices),
  ...(context ? { context } : {}),
});

/** @param id - Stable readable feature key. @param role - Route domain.
 * @param vertices - Open centre line in metres. @param width - Route envelope, metres.
 * @param height - Optional rail deck height above grade. @returns An editable line. */
const line = (
  id: string,
  role: Line["role"],
  vertices: Pairs,
  width: number,
  height?: number,
): Line => ({
  kind: "line",
  id,
  role,
  points: points(vertices),
  width,
  ...(height === undefined ? {} : { height }),
});

/** @param seed - Terrain and stock seed. @param context - Profile axes.
 * @param features - Editable demand, transport and land sketches. @returns The normal generator input. */
const map = (seed: number, context: Context, features: VectorMap["features"]): VectorMap => ({
  version: 1,
  mode: "exterior",
  seed,
  context: { era: "modern", urbanDetail: 1, ...context },
  features,
});

/** Distinct survey sketches and profiles, never special-cased by the generator. */
export const urbanExamples: readonly { name: string; map: VectorMap }[] = [
  {
    name: "Hillside homes",
    map: map(
      909,
      {
        warmth: 0.8,
        cost: 0.76,
        density: 0.48,
        urbanSpread: 0.94,
        urbanRelief: 1,
      },
      [
        area("South-hub", "city", [
          [-345, -290],
          [370, -267],
          [476, 68],
          [225, 270],
          [-147, 290],
          [-371, 118],
        ]),
        area("Hill-seven", "mountain", [
          [-612, 204],
          [-240, 180],
          [264, 262],
          [485, 585],
          [-540, 643],
        ]),
        area(
          "Preserve",
          "context",
          [
            [-614, 388],
            [-106, 407],
            [97, 778],
            [-650, 789],
          ],
          { density: 0 },
        ),
        line(
          "Contour",
          "road",
          [
            [-448, 116],
            [-154, 106],
            [16, 166],
            [225, 196],
            [450, 135],
          ],
          9,
        ),
      ],
    ),
  },
  {
    name: "Island causeway",
    map: map(1409, { warmth: 0.92, cost: 0.66, density: 0.62, urbanSpread: 0.6 }, [
      area("Bay", "sea", [
        [-3300, -2900],
        [3200, -2900],
        [3450, 2920],
        [-3320, 3200],
      ]),
      area("Western-quay", "city", [
        [-1270, -430],
        [-660, -395],
        [-581, 193],
        [-745, 470],
        [-1300, 502],
      ]),
      area(
        "West-isle",
        "settlement",
        [
          [-485, -169],
          [-230, -184],
          [-195, 136],
          [-456, 173],
        ],
        { density: 0.46 },
      ),
      area(
        "East-isle",
        "city",
        [
          [-91, -203],
          [255, -194],
          [294, 157],
          [-50, 182],
        ],
        { density: 0.66 },
      ),
      area(
        "Ocean-point",
        "city",
        [
          [399, -396],
          [990, -443],
          [1077, 290],
          [950, 474],
          [431, 431],
        ],
        { density: 0.84 },
      ),
      line(
        "Cross-the-bay",
        "road",
        [
          [-940, 12],
          [-430, 21],
          [-200, 22],
          [172, 15],
          [442, 12],
          [813, 2],
        ],
        12,
      ),
    ]),
  },
  {
    name: "Beachfront promenade",
    map: map(588, { warmth: 0.96, cost: 0.61, density: 0.76, urbanSpread: 0.72 }, [
      area("Open-sea", "sea", [
        [-3900, -1980],
        [260, -2040],
        [200, -398],
        [141, -72],
        [176, 274],
        [82, 629],
        [-8, 2100],
        [-4030, 2090],
      ]),
      area("Seaside", "city", [
        [200, -570],
        [1079, -529],
        [1240, 434],
        [937, 782],
        [84, 722],
        [122, 570],
        [192, 286],
        [157, 38],
        [158, -170],
      ]),
      area(
        "Headland",
        "context",
        [
          [-132, 687],
          [383, 723],
          [432, 1257],
          [-105, 1208],
        ],
        { density: 0 },
      ),
      line(
        "Ocean-front",
        "road",
        [
          [292, -544],
          [243, -211],
          [234, 153],
          [228, 343],
          [163, 671],
        ],
        9,
      ),
      line(
        "Market-lane",
        "road",
        [
          [234, 153],
          [481, 182],
          [770, 135],
          [1140, 170],
        ],
        12,
      ),
    ]),
  },
  {
    name: "Tram boulevard",
    map: map(273, { warmth: 0.52, cost: 0.68, density: 0.92, urbanSpread: 0.83 }, [
      area("Civic-centre", "city", [
        [-540, -509],
        [400, -533],
        [592, -170],
        [589, 395],
        [281, 624],
        [-450, 519],
        [-624, 95],
      ]),
      line(
        "Market-tram",
        "tram",
        [
          [-559, 88],
          [-183, 80],
          [24, 80],
          [310, 110],
          [585, 126],
        ],
        14,
        0,
      ),
      line(
        "Rail-viaduct",
        "tram",
        [
          [-279, -510],
          [-278, -190],
          [-248, 137],
          [-228, 474],
        ],
        21,
        7.2,
      ),
      line(
        "Civic-collector",
        "road",
        [
          [-520, -110],
          [-120, -103],
          [187, -92],
          [507, -122],
        ],
        13,
      ),
    ]),
  },
  {
    name: "Freeway and construction corridor",
    map: map(1169, { warmth: 0.71, cost: 0.55, density: 0.79, urbanSpread: 0.84 }, [
      area("Exchange-city", "city", [
        [-630, -528],
        [700, -525],
        [836, -155],
        [622, 619],
        [-564, 510],
        [-739, 151],
      ]),
      area(
        "Fabrication",
        "district",
        [
          [335, -485],
          [742, -435],
          [634, -179],
          [311, -156],
        ],
        { cost: 0.28, density: 0.7 },
      ),
      line(
        "West-east-mainline",
        "road",
        [
          [-938, -58],
          [-415, -38],
          [130, -16],
          [589, -51],
          [1005, -59],
        ],
        27,
      ),
      line(
        "North-south-mainline",
        "road",
        [
          [26, -827],
          [48, -402],
          [130, -16],
          [164, 171],
          [209, 418],
          [272, 858],
        ],
        25,
      ),
      line(
        "Commercial-frontage",
        "road",
        [
          [-640, 148],
          [-217, 142],
          [164, 171],
          [670, 87],
        ],
        12,
      ),
    ]),
  },
  {
    name: "Mixed-use metro",
    map: map(1807, { warmth: 0.58, cost: 0.78, density: 0.89, urbanSpread: 0.9 }, [
      area("Central-metro", "city", [
        [-636, -485],
        [514, -598],
        [788, -188],
        [676, 446],
        [240, 686],
        [-553, 530],
        [-777, 152],
      ]),
      area(
        "Residential-terraces",
        "district",
        [
          [-598, 158],
          [-242, 137],
          [-65, 393],
          [-420, 509],
          [-611, 319],
        ],
        { density: 0.57, cost: 0.61 },
      ),
      area(
        "Undeveloped-slope",
        "context",
        [
          [518, 332],
          [886, 343],
          [885, 670],
          [694, 819],
          [496, 746],
        ],
        { density: 0 },
      ),
      line(
        "Grand-avenue",
        "road",
        [
          [-651, -68],
          [-282, -25],
          [75, -18],
          [454, -91],
          [753, -168],
        ],
        16,
      ),
      line(
        "Town-square-line",
        "tram",
        [
          [-390, -528],
          [-197, -175],
          [-43, -52],
          [152, 199],
          [361, 502],
        ],
        13,
      ),
    ]),
  },

  {
    name: "Market tram ring",
    map: map(418, { warmth: 0.57, cost: 0.67, density: 0.78, urbanSpread: 0.7 }, [
      area("Market-town", "city", [
        [-550, -510],
        [440, -542],
        [647, -201],
        [663, 345],
        [390, 590],
        [-471, 493],
      ]),
      line(
        "Market-ring",
        "tram",
        [
          [300, 40],
          [265, 165],
          [172, 261],
          [45, 295],
          [-82, 261],
          [-175, 165],
          [-210, 40],
          [-175, -85],
          [-82, -181],
          [45, -215],
          [172, -181],
          [265, -85],
          [300, 40],
        ],
        14,
      ),
      line(
        "Cross-town",
        "road",
        [
          [-600, -28],
          [45, -28],
          [642, -28],
        ],
        13,
      ),
    ]),
  },

  {
    name: "Snowbound neighbourhood",
    map: map(6225, { warmth: 0.15, snow: 0.86, cost: 0.53, density: 0.68, urbanSpread: 0.8 }, [
      area("Winter-town", "city", [
        [-385, -338],
        [345, -320],
        [466, -50],
        [351, 439],
        [-372, 381],
      ]),
      area(
        "Sheltered-yard",
        "district",
        [
          [70, -129],
          [251, -124],
          [265, 108],
          [93, 114],
        ],
        { snow: 0.25 },
      ),
      line(
        "Winter-avenue",
        "road",
        [
          [-442, 16],
          [-243, 31],
          [43, 17],
          [399, -13],
        ],
        12,
      ),
    ]),
  },
];
