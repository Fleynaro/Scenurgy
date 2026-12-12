import { parseDurableId } from "@scenurgy/contracts";
import { buildPlanarRoadDeck } from "@scenurgy/settlement-pack/transport/planar-deck";
import type { Point } from "@scenurgy/generation/routes/mesh";
import {
  verifyDirectedRoadNetwork,
  type RoadNetworkDemand,
} from "@scenurgy/generation/routes/road-network";
import { expect, it } from "vitest";
import { withNativeContacts } from "../physics/native-contact-chamber";

const id = (name: string) => parseDurableId("three-level:" + name, "");
type Link = RoadNetworkDemand["links"][number];
type Pad = NonNullable<RoadNetworkDemand["junctions"]>[number];
type Stop = RoadNetworkDemand["stops"][number];
type Edge = Pad["demand"]["ports"][number]["edge"];
const widthMm = 3000;
const halfPad = 4000;
const rise = 5500;

function metropolis(turn: boolean) {
  const frame = id(turn ? "rotated" : "original");
  const at = (x: number, y: number, z: number): Point =>
    turn ? [z - 1375, y + 875, -x + 6750] : [x - 7625, y - 625, z + 3125];
  const turns: Record<Edge, Edge> = { west: "south", east: "north", north: "west", south: "east" };
  const stop = (name: string, x: number, y: number, z: number): Stop => ({
    id: id(name),
    atMm: at(x, y, z),
  });
  const west = stop("west-terminal", -26000, 0, 0);
  const east = stop("east-terminal", 56000, 0, 0);
  const highNorth = stop("roof-terminal-north", 0, rise, -18000);
  const highWest = stop("roof-terminal-west", -20000, rise, 0);
  const tunnelNorth = stop("tunnel-north", 0, -rise, -17000);
  const tunnelSouth = stop("tunnel-south", 0, -rise, 22000);
  const stopList: Stop[] = [west, east, highNorth, highWest, tunnelNorth, tunnelSouth];
  const stock = (a: Point, b: Point, width = widthMm) =>
    buildPlanarRoadDeck({ frame, fromMm: a, toMm: b, widthMm: width, thicknessMm: 500 });
  function plaza(
    name: string,
    x: number,
    y: number,
    z: number,
    access: Partial<Record<Edge, "in" | "out">>,
    motions: readonly (readonly [Edge, Edge])[],
  ) {
    const points = {
      west: [x - halfPad, y, z],
      east: [x + halfPad, y, z],
      north: [x, y, z - halfPad],
      south: [x, y, z + halfPad],
    } as const;
    const ports = (Object.keys(points) as Edge[]).map((side) => ({
      id: id(name + "-" + side),
      atMm: at(...points[side]),
      edge: turn ? turns[side] : side,
      traffic: access[side],
      side,
    }));
    const selected = ports.flatMap(({ id, atMm, edge, traffic }) =>
      traffic ? [{ id, atMm, edge, traffic }] : [],
    );
    stopList.push(...selected.map(({ id, atMm }) => ({ id, atMm })));
    const pad: Pad = {
      id: id(name),
      mesh: stock(at(...points.west), at(...points.east), halfPad * 2),
      demand: {
        centreMm: at(x, y, z),
        sideMm: halfPad * 2,
        ports: selected,
        required: motions.map(([from, to]) => ({
          from: id(name + "-" + from),
          to: id(name + "-" + to),
        })),
      },
    };
    function port(side: Edge): Stop {
      const found = ports.find((p) => p.side === side && p.traffic);
      if (!found) throw Error("Missing occupied port");
      return found;
    }
    return { pad, port };
  }
  const unload = plaza("unload", 48000, 0, 0, { west: "in", east: "out", south: "out" }, [
    ["west", "east"],
    ["west", "south"],
  ]);
  const bendA = plaza("bend-a", 48000, rise, 55000, { north: "in", west: "out" }, [
    ["north", "west"],
  ]);
  const bendB = plaza("bend-b", 0, rise, 55000, { east: "in", north: "out" }, [["east", "north"]]);
  const roof = plaza("roof", 0, rise, 0, { south: "in", north: "out", west: "out" }, [
    ["south", "north"],
    ["south", "west"],
  ]);
  const lane = (name: string, a: Stop, b: Stop, traffic: Link["traffic"] = "forward"): Link => ({
    id: id(name),
    from: a.id,
    to: b.id,
    mode: a.atMm[1] === b.atMm[1] ? "level" : "ramp",
    traffic,
    mesh: stock(a.atMm, b.atMm),
  });
  const trunk = lane("main-level", west, unload.port("west"));
  const climb = lane("long-grade", unload.port("south"), bendA.port("north"));
  const viaduct = lane("cross-viaduct", bendA.port("west"), bendB.port("east"));
  const sky = lane("roof-approach", bendB.port("north"), roof.port("south"));
  const subway = lane("independent-tunnel", tunnelNorth, tunnelSouth, "both");
  const exits = [
    lane("main-east", unload.port("east"), east),
    lane("roof-run", roof.port("north"), highNorth),
    lane("roof-sidelink", roof.port("west"), highWest),
  ] as const;
  const pads = [unload.pad, bendA.pad, bendB.pad, roof.pad];
  const links = [trunk, climb, viaduct, sky, subway, ...exits];
  const demand: RoadNetworkDemand = {
    frame,
    stops: stopList,
    links,
    junctions: pads,
    required: [
      { from: west.id, to: east.id },
      { from: west.id, to: highNorth.id },
      { from: west.id, to: highWest.id },
      { from: tunnelSouth.id, to: tunnelNorth.id },
    ],
    widthMm,
    gradePermille: 118,
    headroomMm: 4000,
  };
  const transfer = [
    trunk.id,
    unload.pad.id,
    climb.id,
    bendA.pad.id,
    viaduct.id,
    bendB.pad.id,
    sky.id,
    roof.pad.id,
  ];
  return {
    at,
    climb,
    demand,
    highNorth,
    links,
    pads,
    subway,
    trunk,
    roof,
    tunnelNorth,
    west,
    paths: [
      [trunk.id, unload.pad.id, exits[0].id],
      [...transfer, exits[1].id],
      [...transfer, exits[2].id],
      [subway.id],
    ],
  };
}

it.each([false, true])(
  "keeps three stacked streets independent except the real outer climb (%s)",
  async (turn) => {
    const local = metropolis(turn);
    const { at, demand, climb, roof, trunk, subway, highNorth, tunnelNorth, west } = local;
    const expected = { kind: "Verified", paths: local.paths };
    expect(verifyDirectedRoadNetwork(demand)).toEqual(expected);
    expect(
      verifyDirectedRoadNetwork({
        ...demand,
        links: [...demand.links].reverse(),
        stops: [...demand.stops].reverse(),
        junctions: [...local.pads].reverse(),
      }),
    ).toEqual(expected);
    for (const from of [highNorth, tunnelNorth]) {
      expect(
        verifyDirectedRoadNetwork({ ...demand, required: [{ from: from.id, to: west.id }] }),
      ).toEqual({ kind: "Rejected", reason: "Disconnected" });
    }
    expect(verifyDirectedRoadNetwork({ ...demand, gradePermille: 117 })).toMatchObject({
      kind: "Rejected",
      reason: "Geometry",
      link: climb.id,
      physical: { reason: "Grade" },
    });

    const pos = (x: number, y: number, z: number): Point => {
      const [a, b, c] = at(x, y, z);
      return [a / 1000, b / 1000, c / 1000];
    };
    for (const stream of ["geometry", "collision"] as const) {
      await withNativeContacts(
        {
          frame: demand.frame,
          covered: { min: [-96, -16, -96], max: [96, 18, 96] },
          bodies: [
            ...local.links.map(({ id, mesh }) => ({ owner: id, contact: mesh[stream] })),
            ...local.pads.map(({ id, mesh }) => ({ owner: id, contact: mesh[stream] })),
          ],
          profile: { radius: 0.25, height: 2.6, maxDistance: 110, endpointError: 1e-5 },
        },
        ({ ray, sweep }) => {
          // Same XZ, three real owner hits, no reliance on declared stop IDs to measure height.
          for (const [y, owner] of [
            [-rise, subway.id],
            [0, trunk.id],
            [rise, roof.pad.id],
          ] as const) {
            const hit = ray(pos(250, y + 125, -375), pos(250, y - 125, -375));
            expect(hit).toMatchObject({ kind: "Hit", owner });
            if (hit.kind === "Hit") expect(hit.position[1]).toBeCloseTo(pos(250, y, -375)[1], 4);
          }
          // Before/after each grade handoff, both shoulders and centre. The height field below
          // is the fixture's independent designed crown, not sampled from a network claim.
          const surface = (z: number) => rise * Math.max(0, Math.min(1, (z - 4000) / 47000));
          for (const side of [-1125, 0, 1125]) {
            for (const z of [3875, 4125, 14000, 26375, 38000, 50875, 51125]) {
              const y = surface(z);
              const owner = z < 4000 ? id("unload") : z > 51000 ? id("bend-a") : climb.id;
              const hit = ray(pos(48000 + side, y + 125, z), pos(48000 + side, y - 125, z));
              expect(hit).toMatchObject({ kind: "Hit", owner });
              if (hit.kind === "Hit") expect(hit.position[1]).toBeCloseTo(pos(48000, y, z)[1], 4);
            }
            for (const [a, b] of [
              [2000, 4000],
              [4000, 51000],
              [51000, 53000],
            ] as const) {
              const start = pos(48000 + side, surface(a) + 1350, a);
              const end = pos(48000 + side, surface(b) + 1350, b);
              expect(sweep(start, end)).toMatchObject({ kind: "Clear" });
            }
          }
        },
      );
    }
  },
);

it.each(["geometry", "collision"] as const)(
  "rejects an unseen missing grade shoulder in only %s",
  (stream) => {
    const { demand, climb } = metropolis(true);
    const original = climb.mesh[stream];
    expect(
      verifyDirectedRoadNetwork({
        ...demand,
        links: demand.links.map((link) =>
          link !== climb
            ? link
            : {
                ...climb,
                mesh: {
                  ...climb.mesh,
                  [stream]: { ...original, indices: original.indices.slice(3) },
                },
              },
        ),
      }),
    ).toMatchObject({
      kind: "Rejected",
      reason: "Geometry",
      link: climb.id,
      physical: { reason: "MissingSupport", stream },
    });
  },
);
