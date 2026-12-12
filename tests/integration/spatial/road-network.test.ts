import { parseDurableId } from "@scenurgy/contracts";
import { verifyDirectedRoadNetwork } from "@scenurgy/generation/routes/road-network";
import type { RoadNetworkDemand } from "@scenurgy/generation/routes/road-network";
import type { Point, RouteMesh } from "@scenurgy/generation/routes/mesh";
import { buildPlanarRoadDeck } from "@scenurgy/settlement-pack/transport/planar-deck";
import { expect, it } from "vitest";

const id = (name: string) => parseDurableId("test:" + name, "");
const frame = id("district");

// These are independent materialized inputs, not poses chosen by the verifier.
function strip(a: Point, b: Point) {
  const alongX = a[2] === b[2];
  const edge = (p: Point, side: number): Point =>
    alongX ? [p[0], p[1], p[2] + side * 2.5] : [p[0] + side * 2.5, p[1], p[2]];
  const left = edge(a, -1);
  const right = edge(a, 1);
  const check = edge(b, 1);
  const far = edge(b, -1);
  const mesh: RouteMesh = {
    positions: new Float32Array([left, right, check, far].flat()),
    indices: alongX ? new Uint16Array([0, 1, 2, 0, 2, 3]) : new Uint16Array([0, 2, 1, 0, 3, 2]),
  };
  return { frame, geometry: mesh, collision: mesh };
}
const stops = [
  { id: id("west"), atMm: [-8000, 0, 0] as Point },
  { id: id("lower-landing"), atMm: [0, 0, 0] as Point },
  { id: id("upper-landing"), atMm: [50000, 5000, 0] as Point },
  { id: id("east"), atMm: [58000, 5000, 0] as Point },
] as const;
const route: RoadNetworkDemand = {
  frame,
  stops,
  links: [
    {
      id: id("lower"),
      from: id("west"),
      to: id("lower-landing"),
      mode: "level",
      traffic: "both",
      mesh: strip([-8, 0, 0], [0, 0, 0]),
    },
    {
      id: id("ramp"),
      from: id("lower-landing"),
      to: id("upper-landing"),
      mode: "ramp",
      traffic: "forward",
      mesh: strip([0, 0, 0], [50, 5, 0]),
    },
    {
      id: id("upper"),
      from: id("upper-landing"),
      to: id("east"),
      mode: "level",
      traffic: "both",
      mesh: strip([50, 5, 0], [58, 5, 0]),
    },
  ],
  required: [{ from: id("west"), to: id("east") }],
  widthMm: 4000,
  headroomMm: 3500,
  gradePermille: 100,
};

it("links levels only through real directed road surfaces and a supported ramp", () => {
  expect(verifyDirectedRoadNetwork(route)).toEqual({
    kind: "Verified",
    paths: [[id("lower"), id("ramp"), id("upper")]],
  });
  expect(
    verifyDirectedRoadNetwork({
      ...route,
      required: [{ from: id("east"), to: id("west") }],
    }),
  ).toEqual({ kind: "Rejected", reason: "Disconnected" });
});

it("checks forbidden paths against the same measured ramps as required paths", () => {
  const reverse = { from: id("east"), to: id("west") };
  expect(verifyDirectedRoadNetwork({ ...route, forbidden: [reverse] })).toEqual({
    kind: "Verified",
    paths: [[id("lower"), id("ramp"), id("upper")]],
  });
  expect(
    verifyDirectedRoadNetwork({
      ...route,
      forbidden: [reverse],
      links: route.links.map((link) => ({ ...link, traffic: "both" })),
    }),
  ).toEqual({ kind: "Rejected", reason: "ForbiddenPath", trip: reverse });
  expect(
    verifyDirectedRoadNetwork({
      ...route,
      forbidden: [{ ...reverse, to: id("missing-station") }],
    }),
  ).toEqual({ kind: "Rejected", reason: "Graph" });
  expect(
    verifyDirectedRoadNetwork({ ...route, forbidden: Array.from({ length: 32 }, () => reverse) }),
  ).toEqual({ kind: "Rejected", reason: "BudgetExceeded" });
});

it("does not invent a turn between two real grade-separated roads in the same frame", () => {
  const crossing: RoadNetworkDemand = {
    ...route,
    stops: [
      { id: id("west"), atMm: [-6000, 0, 0] },
      { id: id("east"), atMm: [6000, 0, 0] },
      { id: id("south"), atMm: [0, 5000, -6000] },
      { id: id("north"), atMm: [0, 5000, 6000] },
    ],
    links: [
      {
        id: id("lower"),
        from: id("west"),
        to: id("east"),
        mode: "level",
        traffic: "both",
        mesh: strip([-6, 0, 0], [6, 0, 0]),
      },
      {
        id: id("upper"),
        from: id("south"),
        to: id("north"),
        mode: "level",
        traffic: "both",
        mesh: strip([0, 5, -6], [0, 5, 6]),
      },
    ],
    required: [
      { from: id("west"), to: id("east") },
      { from: id("south"), to: id("north") },
    ],
  };
  const localIsolation = { from: id("west"), to: id("north") };
  expect(verifyDirectedRoadNetwork({ ...crossing, forbidden: [localIsolation] })).toMatchObject({
    kind: "Verified",
  });
  expect(
    verifyDirectedRoadNetwork({ ...crossing, required: [], forbidden: [localIsolation] }),
  ).toEqual({ kind: "Verified", paths: [] });
  expect(
    verifyDirectedRoadNetwork({
      ...crossing,
      required: [{ from: id("west"), to: id("north") }],
    }),
  ).toEqual({ kind: "Rejected", reason: "Disconnected" });
});

it("rejects a ramp missing its final collider and a non-collinear turn without junction evidence", () => {
  expect(
    verifyDirectedRoadNetwork({
      ...route,
      links: route.links.map((link) =>
        link.mode !== "ramp"
          ? link
          : {
              ...link,
              mesh: { ...link.mesh, collision: strip([0, 0, 0], [25, 2.5, 0]).collision },
            },
      ),
    }),
  ).toMatchObject({
    kind: "Rejected",
    reason: "Geometry",
    link: id("ramp"),
    physical: { reason: "MissingSupport", stream: "collision" },
  });
  expect(
    verifyDirectedRoadNetwork({
      ...route,
      stops: route.stops.map((s) =>
        s.id === id("east") ? { ...s, atMm: [50000, 5000, 8000] } : s,
      ),
    }),
  ).toEqual({ kind: "Rejected", reason: "NeedsJunction" });
});

function multipartWitness() {
  const stops = [
    { id: id("scrub-apron"), atMm: [-56000, 0, 0] as Point },
    { id: id("quay-in"), atMm: [-4000, 5000, 0] as Point },
    { id: id("museum-out"), atMm: [0, 5000, -4000] as Point },
    { id: id("courtyard-out"), atMm: [4000, 5000, 0] as Point },
    { id: id("north-market"), atMm: [0, 5000, -16000] as Point },
    { id: id("east-market"), atMm: [18000, 5000, 0] as Point },
    { id: id("lower-alley-west"), atMm: [-9000, 0, -9000] as Point },
    { id: id("lower-alley-east"), atMm: [13000, 0, -9000] as Point },
  ] as const;

  const stock = (fromMm: Point, toMm: Point, widthMm = 2500) =>
    buildPlanarRoadDeck({ frame, fromMm, toMm, widthMm, thicknessMm: 500 });
  const lane = (name: string, a: (typeof stops)[number], b: (typeof stops)[number]) =>
    ({
      id: id(name),
      mode: a.atMm[1] === b.atMm[1] ? "level" : "ramp",
      from: a.id,
      to: b.id,
      traffic: "forward",
      mesh: stock(a.atMm, b.atMm),
    }) as const;
  const [hill, quay, museum, courtyard, park, market, alley, dock] = stops;
  const centreMm: Point = [0, 5000, 0];
  const junctionId = id("roof-square");
  const junction = {
    id: junctionId,
    mesh: stock(quay.atMm, courtyard.atMm, 8000),
    demand: {
      centreMm,
      sideMm: 8000,
      ports: [
        { id: quay.id, edge: "west", atMm: quay.atMm, traffic: "in" },
        { id: museum.id, edge: "north", atMm: museum.atMm, traffic: "out" },
        { id: courtyard.id, edge: "east", atMm: courtyard.atMm, traffic: "out" },
      ],
      required: [
        { from: quay.id, to: museum.id },
        { from: quay.id, to: courtyard.id },
      ],
    },
  } as const;
  const input: RoadNetworkDemand = {
    frame,
    stops,
    links: [
      lane("climb", hill, quay),
      lane("museum-deck", museum, park),
      lane("courtyard-paving", courtyard, market),
      lane("low-arch", alley, dock),
    ],
    junctions: [junction],
    required: [
      { from: hill.id, to: park.id },
      { from: hill.id, to: market.id },
      { from: alley.id, to: dock.id },
    ],
    widthMm: 2250,
    headroomMm: 3500,
    gradePermille: 100,
  };
  return { input, junction, alley, hill, park, courtyard };
}

it("uses actual external ramp, pad and fork owners without enabling turns onto the lower road", () => {
  const { input, junction, alley, park } = multipartWitness();
  const match = {
    kind: "Verified",
    paths: [
      [id("climb"), junction.id, id("museum-deck")],
      [id("climb"), junction.id, id("courtyard-paving")],
      [id("low-arch")],
    ],
  };
  expect(verifyDirectedRoadNetwork(input)).toEqual(match);
  expect(
    verifyDirectedRoadNetwork({
      ...input,
      stops: [...input.stops].reverse(),
      links: [...input.links].reverse(),
      junctions: [
        {
          ...junction,
          demand: { ...junction.demand, ports: [...junction.demand.ports].reverse() },
        },
      ],
    }),
  ).toEqual(match);
  expect(
    verifyDirectedRoadNetwork({ ...input, required: [{ from: alley.id, to: park.id }] }),
  ).toEqual({
    kind: "Rejected",
    reason: "Disconnected",
  });
});

it("refuses an unbound road arm, missing turning movement, or separate collider corner", () => {
  const { input, junction, courtyard } = multipartWitness();
  expect(
    verifyDirectedRoadNetwork({
      ...input,
      stops: input.stops.map((s) => (s.id === courtyard.id ? { ...s, atMm: [4250, 5000, 0] } : s)),
    }),
  ).toEqual({ kind: "Rejected", reason: "Graph", link: junction.id });
  expect(
    verifyDirectedRoadNetwork({
      ...input,
      junctions: [
        {
          ...junction,
          demand: { ...junction.demand, required: junction.demand.required.slice(0, 1) },
        },
      ],
    }),
  ).toEqual({ kind: "Rejected", reason: "Disconnected" });
  expect(
    verifyDirectedRoadNetwork({
      ...input,
      junctions: [
        {
          ...junction,
          mesh: {
            ...junction.mesh,
            collision: {
              ...junction.mesh.collision,
              indices: junction.mesh.collision.indices.slice(3),
            },
          },
        },
      ],
    }),
  ).toMatchObject({
    kind: "Rejected",
    reason: "Geometry",
    link: junction.id,
    junction: { physical: { stream: "collision", reason: "MissingSupport" } },
  });
});

it.each([
  { swapped: false, shift: 0 },
  { swapped: true, shift: -1875 },
])(
  "rejects two unjoined at-grade owners even when neither movement asks to turn: swapped=$swapped",
  ({ swapped, shift }) => {
    const transform = ([x, y, z]: Point): Point =>
      swapped ? [z + shift, y, x - shift] : [x + shift, y, z - shift];
    const ends = (h: number) =>
      [
        { id: id("bearing-a"), atMm: transform([-6250, 0, 0]) },
        { id: id("bearing-b"), atMm: transform([6250, 0, 0]) },
        { id: id("cross-a"), atMm: transform([1250, h, -6500]) },
        { id: id("cross-b"), atMm: transform([1250, h, 6500]) },
      ] as const;
    const demand = (h: number): RoadNetworkDemand => {
      const stops = ends(h);
      const [a, b, c, d] = stops;
      const link = (slug: string, from: (typeof stops)[number], to: (typeof stops)[number]) =>
        ({
          id: id(slug),
          from: from.id,
          to: to.id,
          mode: "level",
          traffic: "both",
          mesh: buildPlanarRoadDeck({
            frame,
            fromMm: from.atMm,
            toMm: to.atMm,
            widthMm: 3000,
            thicknessMm: 500,
          }),
        }) as const;
      return {
        ...route,
        stops,
        links: [link("lane-a", a, b), link("lane-b", c, d)],
        required: [
          { from: a.id, to: b.id },
          { from: c.id, to: d.id },
        ],
        widthMm: 2500,
        headroomMm: 3000,
      };
    };
    const atGrade = demand(0);
    const conflict = { kind: "Rejected", reason: "Overlap", link: id("lane-b") };
    expect(verifyDirectedRoadNetwork(atGrade)).toEqual(conflict);
    expect(verifyDirectedRoadNetwork({ ...atGrade, links: [...atGrade.links].reverse() })).toEqual(
      conflict,
    );
    expect(verifyDirectedRoadNetwork(demand(4500))).toEqual({
      kind: "Verified",
      paths: [[id("lane-a")], [id("lane-b")]],
    });
  },
);

it("rejects a ramp cutting through a level road between sampled footprint corners", () => {
  const stops = [
    { id: id("rise-start"), atMm: [-6250, -500, 0] as Point },
    { id: id("rise-end"), atMm: [6250, 500, 0] as Point },
    { id: id("cross-start"), atMm: [625, 0, -6500] as Point },
    { id: id("cross-end"), atMm: [625, 0, 6500] as Point },
  ] as const;
  const [a, b, c, d] = stops;
  const deck = (p: Point, q: Point) =>
    buildPlanarRoadDeck({ frame, fromMm: p, toMm: q, widthMm: 2500, thicknessMm: 500 });
  expect(
    verifyDirectedRoadNetwork({
      ...route,
      stops,
      links: [
        {
          id: id("a-rise"),
          from: a.id,
          to: b.id,
          mode: "ramp",
          traffic: "both",
          mesh: deck(a.atMm, b.atMm),
        },
        {
          id: id("b-flat"),
          from: c.id,
          to: d.id,
          mode: "level",
          traffic: "both",
          mesh: deck(c.atMm, d.atMm),
        },
      ],
      widthMm: 2500,
      required: [
        { from: a.id, to: b.id },
        { from: c.id, to: d.id },
      ],
    }),
  ).toEqual({ kind: "Rejected", reason: "Overlap", link: id("b-flat") });
});
