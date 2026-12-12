import { parseDurableId } from "@scenurgy/contracts";
import { verifyDirectedRoadNetwork } from "@scenurgy/generation/routes/road-network";
import type { RoadNetworkDemand } from "@scenurgy/generation/routes/road-network";
import type { Point, RouteMesh } from "@scenurgy/generation/routes/mesh";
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
  expect(verifyDirectedRoadNetwork(crossing)).toMatchObject({ kind: "Verified" });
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
