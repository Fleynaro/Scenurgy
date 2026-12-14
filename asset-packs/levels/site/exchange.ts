import type {
  SiteProviderLink,
  SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists/input";
import {
  pairSockets,
  sameRaisedSocket,
  type SiteItem,
  type UpperSocket,
  type RaisedSocket,
} from "@scenurgy/settlement-pack";
import { cell, slab, slices, conflict, type Cell, type Run, type Socket } from "../plan/spatial";
import { arrivingAt } from "./relay";
import { nodeId, seatLandings, type TierPitches } from "./circulation";
import { datum, lining, stairCount } from "./plan";
import { buildWing, mount } from "./project";
import { supportedNetwork } from "./circuit";
import { circulationOperation, verifyCirculation } from "./survey-network";
import { crossing, receives } from "./read-exchange";

const upperExit = "rooms:upperExit";

/** @param body - Actual rectangular arrival or receiving room.
 * @param port - One immutable opposed half-port. @param depth - Actual reserved metres.
 * @returns A cut wall and straight native sweep stopping exactly at the
 * shared exterior plane. Neither owner builds a face beyond that plane. */
function open(body: Cell, port: UpperSocket, depth: number) {
  const { x, side, y, width, height } = port;
  const lip = body.at[2] + (side * body.depth) / 2;
  const end = (side * depth) / 2;
  const length = (end - lip) * side;
  if (
    body.shape !== "box" ||
    Math.fround(body.at[0]) !== x ||
    Math.fround(body.at[1]) !== Math.fround(y) ||
    length < 0.5 ||
    length > 16
  )
    throw RangeError("Unserved boundary plane");
  const a: Socket = {
    via: crossing,
    yaw: (side * Math.PI) / 2,
    width,
    height,
    profile: "square",
    at: [x, y, lip],
  };
  const opened = cell(body.at, body, [...body.ports, a]);
  if (!opened) throw RangeError("Occupied landing");
  const run: Run = {
    id: crossing,
    from: body.id,
    to: "boundary",
    a,
    b: { ...a, at: [x, y, end], yaw: -a.yaw },
    length,
    steps: 0,
    turn: 0,
    door: "none",
    open: true,
    // One rigid untiled floor quad, without trim straddling the ownership
    // boundary. The room and both side walls retain the local palette.
    finish: {
      ...body.finish,
      bay: 16,
      overhead: 0,
      ribs: 0,
      portalLight: 0,
      passageWindows: 0,
      mullions: 0,
      edgeTrim: 0,
      lamps: 0,
      panels: 0,
      guidance: 0,
    },
  };
  return { opened, run };
}

function selection(item: SiteItem) {
  const pick = item.topology?.selection;
  if (pick?.operation !== upperExit || pick.edges.length !== 1) return;
  return item.topology?.graph.edges.find((e) => e.id === pick.edges[0]);
}

/** @param pack - Closed, calibrated three-storey pack. @param form - Exact eligible recipe.
 * @param pitches - The two independently verified rises, in metres.
 * @param column - One immutable off-axis position in the station domain.
 * @param shared - Install the independent cross-pack 3 m aperture contract.
 * @returns A distinct, opt-in reader. The exterior half depends on the
 * named graph edge, never on a room label or a relative street offset. */
export function connectRelay(
  pack: SiteProviderPack,
  form: string,
  pitches: TierPitches,
  column: number,
  shared = false,
): SiteProviderPack {
  const relay = pack.recipes.find((r) => r.form === form);
  if (!relay || ![-2, -1, 1, 2].includes(column)) throw RangeError("Invalid landing station");
  const version =
    (shared ? "1.16.0-" : "1.15.0-") +
    pitches.map((m) => (m * 512) / stairCount).join(".") +
    "." +
    String(column + 2);
  const source: UpperSocket = {
    side: -1,
    x: column * 8,
    y: datum + pitches[0] + pitches[1],
    width: 2.5,
    height: shared ? 3 : 2.625,
  };
  const target: UpperSocket = { ...source, side: 1, x: 0 };
  const departure: RaisedSocket | undefined = shared
    ? Object.freeze({ ...source, contract: "opposed-upper/v1" as const })
    : undefined;
  const arrival: RaisedSocket | undefined = shared
    ? Object.freeze({ ...target, contract: "opposed-upper/v1" as const })
    : undefined;
  const issuer: SiteProviderLink = {
    ...(departure && { raisedSocket: departure }),
    ...relay,
    version,
    graphSelection: { operation: upperExit, maxEdges: 1 },
    build(frame, item, ...args) {
      if (!item.topology?.selection) {
        relay.build(frame, item, ...args);
        return;
      }
      const edge = selection(item);
      if (!edge) throw RangeError("Expected exactly one named arrival");
      const project = buildWing(
        true,
        true,
        0,
        circulationOperation,
        seatLandings(arrivingAt(edge.id, column)),
        true,
        true,
        pitches,
        ({ cells, runs }, depth) => {
          const i = cells.findIndex((c) => c.id === nodeId(edge.to)),
            body = cells[i];
          if (!body) throw RangeError("No arrival");
          const { opened, run } = open(body, source, depth);
          const occupied = [...cells.map(slab), ...runs.flatMap(slices)];
          if (slices(run).some((piece) => occupied.some((v) => conflict(piece, v))))
            throw RangeError("Blocked exit");
          cells[i] = opened;
          runs.push(run);
        },
      );
      project(frame, item, ...args);
    },
    verify(item, mesh, installed) {
      if (!sameRaisedSocket(departure, installed)) return false;
      const topology = item.topology;
      if (!topology?.selection) return relay.verify(item, mesh);
      const edge = selection(item);
      if (item.floors !== 3 || !edge) return false;
      // Qualifiers name a *flight*, not a curved room. Strip only for the
      // internal graph proof, which still verifies that very edge's rise.
      const internal = {
        ...item,
        topology: { graph: topology.graph, operation: topology.operation },
      };
      return (
        verifyCirculation(internal, mesh, supportedNetwork, false, undefined, pitches, true, {
          edge: edge.id,
          run: crossing,
        }) && receives(mesh, item, nodeId(edge.to), source)
      );
    },
  };
  const receiver: SiteProviderLink = {
    ...(arrival && { raisedSocket: arrival }),
    form: "rooms:Annex",
    type: "rooms:Annex",
    provider: "rooms:build.Annex",
    version,
    services: [],
    width: 3,
    depth: 3,
    parcel: { widthM: 8, depthM: 8 },
    floors: 1,
    maxFloors: 1,
    water: false,
    entrance: false,
    useApproach: false,
    verifySlots: "native/v1",
    build(frame, item, _width, depth, seed) {
      const room = cell(
        [0, target.y, 0],
        {
          id: "landing",
          shape: "box",
          width: 6,
          depth: 6,
          height: 3.6,
          finish: lining(item.style, seed),
        },
        [],
      );
      if (!room) throw RangeError("Invalid receiving volume");
      const { opened, run } = open(room, target, depth);
      mount(frame, opened, seed, true, true, undefined, true);
      mount(frame, run, seed, true, true, undefined, true);
    },
    verify: (item, mesh, installed) =>
      sameRaisedSocket(arrival, installed) &&
      item.floors === 1 &&
      receives(mesh, item, "landing", target),
  };
  return {
    ...pack,
    version,
    symbols: [
      ...pack.symbols,
      { kind: "type", id: receiver.type, label: "Raised receiving chamber" },
      {
        kind: "provider",
        id: receiver.provider,
        label: "Build an opposing supported upper chamber",
        outputs: [receiver.type],
      },
      {
        kind: "operation",
        id: upperExit,
        label: "Mate a named arrival to an elevated receiving chamber",
        signature: { args: [{ kind: "entity" }, { kind: "graph" }], result: { kind: "boolean" } },
      },
    ],
    usage: {
      ...pack.usage,
      [upperExit]:
        "Name exactly one directed edge of the host circulation graph as the upper flight. Its arrival must mate with one opposing raised chamber in this survey.",
    },
    recipes: [...pack.recipes.map((r) => (r === relay ? issuer : r)), receiver],
    assessments: [
      ...(pack.assessments ?? []),
      ...(shared
        ? []
        : [
            pairSockets("rooms:pairedOpenings", version, (item) =>
              item.form === receiver.form
                ? target
                : item.form === issuer.form && selection(item)
                  ? source
                  : undefined,
            ),
          ]),
    ],
  };
}
