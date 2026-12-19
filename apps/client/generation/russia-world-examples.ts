import type { Area, Context, Line, VectorMap } from "@scenurgy/generation-pack";

type Ring = readonly (readonly [number, number])[];
const points = (path: Ring) => path.map(([x, z]) => ({ x, z }));

/** Use the authored map seam and street graph, never a recipe-local override
 * on the generated asset. The same plans exercise the normal editor and Worker. */
function area(
  id: string,
  role: Area["role"],
  shape: Ring,
  context?: Context,
): Area {
  return {
    id,
    kind: "area",
    role,
    points: points(shape),
    ...(context && { context }),
  };
}
function road(id: string, width: number, path: Ring): Line {
  return { id, kind: "line", role: "road", points: points(path), width };
}
function plan(
  seed: number,
  context: Context,
  features: VectorMap["features"],
): VectorMap {
  return {
    version: 1,
    seed,
    mode: "exterior",
    context: { era: "modern", region: "russia", urbanDetail: 0.85, ...context },
    features,
  };
}

const riverTown: VectorMap["features"] = [
  area("River-town", "city", [
    [-397, -269],
    [231, -302],
    [342, -166],
    [298, 304],
    [-327, 358],
    [-425, 138],
  ]),
  area(
    "South-lanes",
    "district",
    [
      [-318, -220],
      [-38, -236],
      [-21, -114],
      [-300, -84],
    ],
    {
      centrality: 0.12,
      density: 0.27,
      cost: 0.4,
    },
  ),
  area(
    "Upper-yard-pocket",
    "district",
    [
      [118, 154],
      [218, 144],
      [246, 244],
      [138, 259],
    ],
    {
      centrality: 0.33,
      density: 0.26,
      cost: 0.56,
    },
  ),
  area(
    "River-park",
    "field",
    [
      [297, -134],
      [389, -135],
      [365, 149],
      [310, 223],
    ],
    { plantCover: 0.48, cultivation: 0, parkPaths: 0.82 },
  ),
  // Positive on the west reach only. The polygon crosses the bank
  // so the paved margin does not fade out just short of the shore.
  area(
    "West-quay",
    "context",
    [
      [303, -232],
      [395, -232],
      [420, -55],
      [398, 99],
      [431, 228],
      [332, 236],
      [289, 99],
      [309, -57],
    ],
    { riverfront: 1 },
  ),
  {
    kind: "line",
    id: "Sikora-river",
    role: "river",
    width: 42,
    points: points([
      [442, -384],
      [379, -229],
      [410, -53],
      [383, 97],
      [418, 258],
      [483, 427],
    ]),
  },
  road("Main-boulevard", 15, [
    [-358, 23],
    [-224, 29],
    [-83, 6],
    [61, 18],
    [177, 11],
    // The boulevard joins the quay road at a T. Its continuation to the
    // water is a public walk, not a four-lane stub across the bank.
    [288, 52],
    [324, 51],
  ]),
  road("Station-street", 11, [
    [-164, -255],
    [-177, -119],
    [-224, 29],
    [-216, 144],
    [-249, 280],
  ]),
  road("Central-street", 11, [
    [92, -247],
    [61, -108],
    [61, 18],
    [101, 104],
    [138, 213],
    [153, 291],
  ]),
  road("Upper-yard-access", 7, [
    [101, 104],
    [181, 124],
    [233, 183],
    [214, 248],
  ]),
  road("West-quay-road", 9, [
    [321, -98],
    [324, 51],
    [319, 123],
    [337, 216],
  ]),
  road("South-service", 6, [
    [-164, -255],
    [-220, -219],
    [-242, -165],
    [-177, -119],
  ]),
];

const mixed: VectorMap["features"] = [
  area("Border-towns", "city", [
    [-530, -245],
    [538, -233],
    [487, 356],
    [-483, 334],
  ]),
  area(
    "American-bank",
    "context",
    [
      [55, -265],
      [550, -252],
      [511, 372],
      [63, 363],
    ],
    {
      region: "american",
      cost: 0.55,
    },
  ),
  area(
    "Historical-centre",
    "district",
    [
      [-282, -67],
      [-78, -81],
      [-56, 107],
      [-243, 130],
    ],
    {
      centrality: 1,
      cost: 0.79,
    },
  ),
  area(
    "Wet-workyards",
    "context",
    [
      [-400, 137],
      [-278, 141],
      [-266, 235],
      [-401, 229],
    ],
    {
      wetness: 0.76,
      roadWear: 0.72,
    },
  ),
  area(
    "Restored-centre",
    "context",
    [
      [-231, -46],
      [-122, -36],
      [-115, 74],
      [-224, 69],
    ],
    {
      wetness: 0,
      roadWear: 0,
    },
  ),
  // Existing editor stroke, now wide enough for a real pair of lanes in
  // both directions. The Russian/US overlay changes paint, not its width.
  road("Cross-town", 18, [
    [-478, 20],
    [-294, 7],
    [-129, 17],
    [55, 33],
    [203, 45],
    [479, 46],
  ]),
  road("Russian-market-street", 10, [
    [-166, -194],
    [-129, 17],
    [-137, 139],
    [-171, 273],
  ]),
  road("Western-courts", 7, [
    [-294, 7],
    [-330, 123],
    [-317, 223],
    [-277, 286],
  ]),
  road("Eastern-collector", 12, [
    [225, -186],
    [203, 45],
    [236, 149],
    [220, 298],
  ]),
];

// Two independently editable feeders meet the same avenue at different
// stations. Retain a gentle tangent change at both authored knots so they
// cannot turn into unintended four-way intersections or unowned stubs.
const staggeredMarket: VectorMap["features"] = [
  area("Staggered-market", "city", [
    [-246, -219], [251, -210], [222, 229], [-227, 218],
  ]),
  area("Eastern-district", "context", [
    [1, -236], [284, -234], [284, 244], [1, 243],
  ], { region: "american", cost: 0.52 }),
  road("Market-avenue", 18, [
    [-197, -14], [-44, 0], [34, 10], [202, 20],
  ]),
  road("South-market-feed", 10.6, [
    [-44, 0], [-104, -146], [-161, -188],
  ]),
  road("North-workshop-feed", 10.6, [
    [34, 10], [81, 149], [158, 199],
  ]),
];

// A deliberate service reserve outside the housing contour, at the far end
// of the drawn streetcar line. Edit the zone to Mixed to remove only the yard.
const tramServiceYard = plan(1467, { density: 0.78, urbanRelief: 0 }, [
  area("Depot-banks", "city", [
    [-742, -653], [-171, -726], [679, -661], [774, 132], [519, 714], [-614, 758],
  ]),
  { id: "Meander", kind: "line", role: "river", width: 49, points: points([
    [-390, -900], [-234, -486], [-104, -287], [125, 331], [290, 610], [458, 926],
  ]) },
  { id: "Quayside-line", kind: "line", role: "tram", width: 12, points: points([
    [-550, -280], [-185, -217], [227, -153], [881, -105],
  ]) },
  // Authored ground preparation for a transport campus, not another town:
  // a zero-density settlement supplies its existing bed without any infill.
  area("Service-ground", "settlement", [
    [838, -177], [1036, -164], [1033, -19], [840, -33],
  ], { density: 0, urbanRelief: 0 }),
  area("East-service-yard", "context", [
    [853, -156], [1007, -147], [1007, -38], [853, -51],
  ], { landUse: "service" }),
  road("Workshop-access", 9, [[851, -156], [1005, -146]]),
]);
// A tram and utility corridor already exist on both urban networks. The
// Director reserves the site, but does not choose the shed transform, fence
// orientation, private road or junction. Change the works district to
// Residential to leave the tram and motor streets without a depot campus.
const tramIndustrialDistrict = plan(39, { density: 0.68, urbanRelief: 0 }, [
  area("Terminal-city", "city", [[-550,-460], [550,-460], [550,480], [-550,480]]),
  area("Service-zone", "district", [[-155,92], [164,92], [164,258], [-155,258]], {
    landUse: "industrial", density: 0.58, centrality: 0.24,
  }),
  { id: "Works-tram", kind: "line", role: "tram", width: 12, points: points([[-37,-146], [-37,119]]) },
  road("Plant-road", 9, [[30,-21], [30,261]]),
  road("City-collector", 12, [[-202,77], [134,77]]),
]);

export const russiaWorldExamples: readonly { name: string; map: VectorMap }[] =
  [
    {
      name: "Russian city · River town",
      map: plan(23041, { cost: 0.4, density: 0.63, warmth: 0.42 }, riverTown),
    },
    {
      name: "Russian city · River town in winter",
      map: plan(
        23041,
        { cost: 0.4, density: 0.63, warmth: 0.42, snow: 0.78, winter: 1 },
        riverTown,
      ),
    },
    {
      name: "Mixed city · American and Russian districts",
      map: plan(
        30691,
        { cost: 0.28, density: 0.68, warmth: 0.47, wetness: 0, roadWear: 0.22 },
        mixed,
      ),
    },
    {
      name: "Mixed city · Staggered market junctions",
      map: plan(36107, { cost: 0.36, density: 0.66, warmth: 0.47 }, staggeredMarket),
    },
    {
      name: "Russian city · Seeded market town",
      map: plan(101, { cost: 0.42, density: 0.71, warmth: 0.46 }, []),
    },
    {
      name: "Russian city · Seeded panel estates",
      map: plan(176, { cost: 0.42, density: 0.71, warmth: 0.46 }, []),
    },
    {
      name: "Russian city · Seeded long avenue",
      map: plan(138, { cost: 0.42, density: 0.71, warmth: 0.46 }, []),
    },

      {
        name: "Russian city · District sports yard",
        map: plan(3196, { cost: 0.48, density: 0.68, warmth: 0.5 }, [
          area("Training-neighbourhood", "city", [
            [-210,-142], [204,-155], [246,82], [156,212], [-198,188], [-237,64],
          ]),
          // One deliberate collector leaves the nearby generated junctions
          // room to terminate. The positive area is not an excuse to hide an
          // unsupported owner on the opposite side of the authored district.
          road("District-collector", 13, [[-185,24],[180,24]]),
          {
            ...area("Public-sports-reserve", "context", [
              [-39.5,-13], [-5.5,-13], [-5.5,19], [-39.5,19],
            ], { landUse: "mixed" }),
            required: [{ id: "Half-court", classId: "sports-court",
              params: { shade: true, rackCount: 3, finish: "rust" } }],
          },
        ]),
      },
    {
      name: "Russian city · District sports square",
      map: plan(151, { cost: 0.41, density: 0.72, warmth: 0.48 }, [
        area("District-Arena", "city", [
          [-340, -353], [310, -332], [339, -130], [311, 321], [-311, 345], [-355, 86],
        ]),
        road("Park-collector", 16, [[-282, 146], [281, 146]]),
      ]),
    },
    {
      name: "Russian city · Metropolitan sports esplanade",
      map: plan(152, { cost: 0.54, density: 0.82, warmth: 0.45 }, [
        area("Metropolitan-Arena", "city", [
          [-496, -410], [411, -433], [505, -202], [484, 419], [-437, 432], [-510, 142],
        ]),
        road("Arena-boulevard", 18, [[-427, -237], [452, -222]]),
      ]),
    },
    {
      // Larger urban footprint; the linear 138 town above stays compact.
      name: "Russian city · Capital avenue",
      map: plan(138, { cost: 0.45, density: 0.79, urbanDetail: 0.9 }, [
        area("Editor-Witness", "city", [
          [-550, -550], [550, -550], [550, 550], [-550, 550],
        ]),
      ]),
    },
    {
      // Keep this after Mixed: they share a seed, not the plan. The
      // short fringe deliberately exposes the gradient beyond the last
      // occupied street; translating the context border would move it.
      name: "Russian city · Kama hillside gardens",
      map: plan(
        30691,
        { cost: 0.39, density: 0.42, warmth: 0.46, urbanRelief: 1, urbanSpread: 0.08 },
        [
          area("Kama", "city", [
            [-322, -317],
            [337, -317],
            [337, 345],
            [-322, 345],
          ]),
          area("Hill-district", "context", [
            [-272, -275],
            [291, -275],
            [291, 294],
            [-272, 294],
          ], { density: 0.73, centrality: 0.44 }),
          road("North-road", 18, [
            [-317, 41],
            [312, 41],
          ]),
        ],
      ),
    },
    {
      name: "Mixed city · Western hillside quarter",
      map: plan(30691, { cost: 0.28, density: 0.68, warmth: 0.47, wetness: 0, roadWear: 0.22 }, [
        ...mixed,
        area("Western-hillside", "context", [
          [-468, 68],
          [-225, 68],
          [-225, 303],
          [-468, 303],
        ], { density: 0.42, urbanRelief: 1 }),
      ]),
    },
    { name: "Russian city · Tram service yard", map: tramServiceYard },
    { name: "Russian city · Industrial tram campus", map: tramIndustrialDistrict },
  ];
