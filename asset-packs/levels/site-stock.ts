import type {
  SiteProviderLink,
  SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists/input";
import { connectRelay } from "./site/exchange";
import { withFootprints } from "./site/footprints";
import { calibrateRelay } from "./site/calibration";
import { clearWidth, nativeStorey, serviceFloor, stairCount } from "./site/plan";
import { buildWing } from "./site/project";
import { verifyBranches } from "./site/branches";
import { circulationOperation, verifyCirculation } from "./site/survey-network";
import {
  circuit,
  embedCircuit,
  network,
  planInteriorStations,
  stationCapacity,
  supportedNetwork,
} from "./site/circuit";
import { curveAt, planTurns, selectedTurns, turnLimit, turningNetwork } from "./site/turn";
import { relayStations, relayTurns } from "./site/relay";
import { rooted, seatLandings, treeFirst } from "./site/circulation";
import { verifyWing } from "./site/readback";

export { planInteriorStations };
export { planRaisedTerminal, residentFlight, type RaisedTerminal } from "./site/raised";

/** @param extended - A connected spine requires more reserve than a single
 * service volume. Site may backtrack to a smaller offer unless a hard type,
 * provider or floor demand forbids it. No furniture identity enters this pack.
 * @param version - The installed recipe, never a director-controlled rendering switch. */
function offer(extended: boolean, version: "1.0.0" | "1.1.0"): SiteProviderLink {
  const tag = extended ? "Wing" : "Gallery";
  return {
    form: "rooms:" + tag,
    type: "rooms:" + tag,
    provider: "rooms:build." + tag,
    version,
    services: ["rooms:Interior"],
    width: 3,
    depth: 3,
    water: false,
    entrance: true,
    useApproach: false,
    parcel: { widthM: 13, depthM: extended ? 39 : 14 },
    floors: 1,
    maxFloors: extended ? 2 : 1,
    build: buildWing(extended, version === "1.1.0"),
    verify: (item, mesh) => verifyWing(extended, item, mesh),
  };
}
const recipes = [offer(true, "1.0.0"), offer(false, "1.0.0")];
/** The old facing crossed arch chords. Retain that exact provider for locked
 * worlds; cosmetic corrections must not rewrite their measured surfaces. */
export const legacyRoomsV1: SiteProviderPack = {
  namespace: "rooms",
  version: "1.0.0",
  symbols: [
    { id: "rooms:Interior", kind: "type", label: "Furnishable modular interior" },
    {
      id: "rooms:use.Interior",
      kind: "operation",
      label: "Provide an accessible interior",
      signature: { args: [{ kind: "entity" }], result: { kind: "boolean" } },
    },
    ...recipes.flatMap((r) => [
      {
        id: r.type,
        kind: "type" as const,
        label: r.maxFloors > 1 ? "Connected modular wing" : "Modular gallery",
        parents: r.services,
      },
      {
        id: r.provider,
        kind: "provider" as const,
        label: "Construct " + r.type,
        outputs: [r.type],
      },
    ]),
  ],
  uses: [{ type: "rooms:Interior", operation: "rooms:use.Interior" }],
  contacts: ["site:Work", "site:Rest", "site:Storage", "site:Sleep", "site:Light"].map(
    (dependency) => ({
      parent: "rooms:Interior",
      dependency,
      interior: { surface: serviceFloor, margin: 0.48, headroom: 2.26, aisle: clearWidth },
    }),
  ),
  usage: {
    "rooms:Interior":
      "Modular accessible interior. Request site:servedBy(interior, item) to furnish its measured floor.",
    "rooms:Wing": "Connected rooms with through aisle. site:floors 1 or 2; two means real stairs.",
    "rooms:Gallery": "Compact, single-level service room with a swept entrance.",
  },
  recipes,
};
export const legacyRoomsV11: SiteProviderPack = {
  ...legacyRoomsV1,
  version: "1.1.0",
  recipes: [offer(true, "1.1.0"), offer(false, "1.1.0")],
};
/** @param degree - Number of incident walks at one physical landing.
 * @returns A topology offer, not a sequence of destinations. The step count
 * and approach consume the existing Wing depth; an extra axial arm needs
 * at most 5.3 m of run and 5.2 m of floor beyond that. The lateral envelope
 * allows two half-hubs plus both runs and end rooms, rounded up to 27 m. */
function junction(degree: 3 | 4): SiteProviderLink {
  const tag = degree === 3 ? "ThreeWay" : "FourWay";
  return {
    ...offer(true, "1.1.0"),
    form: "rooms:" + tag,
    type: "rooms:" + tag,
    provider: "rooms:build." + tag,
    services: ["rooms:Interior", "rooms:Branching"],
    version: "1.2.0",
    parcel: { widthM: 27, depthM: degree === 3 ? 39 : 60 },
    build: buildWing(true, true, degree),
    verify: (item, mesh) => verifyWing(true, item, mesh) && verifyBranches(degree, mesh),
  };
}
const branches = [junction(3), junction(4)];
export const legacyRoomsV12: SiteProviderPack = {
  ...legacyRoomsV11,
  version: "1.2.0",
  symbols: [
    ...legacyRoomsV11.symbols,
    {
      id: "rooms:Branching",
      kind: "type",
      label: "Accessible landing serving several wings",
      parents: ["rooms:Interior"],
    },
    {
      id: "rooms:use.Branching",
      kind: "operation",
      label: "Require a branching landing",
      signature: { args: [{ kind: "entity" }], result: { kind: "boolean" } },
    },
    ...branches.flatMap((r, i) => [
      {
        id: r.type,
        kind: "type" as const,
        label: String(i + 3) + "-way modular junction",
        parents: ["rooms:Branching"],
      },
      { id: r.provider, kind: "provider" as const, label: "Build " + r.type, outputs: [r.type] },
    ]),
  ],
  uses: [
    ...(legacyRoomsV11.uses ?? []),
    { type: "rooms:Branching", operation: "rooms:use.Branching" },
  ],
  usage: {
    ...legacyRoomsV11.usage,
    "rooms:Branching":
      "Connected landing with mixed round and rectangular destinations; optional stairs and furnished core.",
    "rooms:use.Branching": "Require a shared three- or four-way landing on an interior role.",
    "rooms:ThreeWay": "An arrival and two lateral corridors at one landing.",
    "rooms:FourWay": "An arrival, two lateral corridors and a through passage at one landing.",
  },
  recipes: [...legacyRoomsV11.recipes, ...branches],
};
/** One implementation of the existing Branching type with an explicit,
 * operator-bound internal graph. The 5-by-3 packing lattice covers at most
 * 2*8 + 2.6 m from the aisle and 9.3 + 14.7 + 8 + 2.6 m behind the datum,
 * plus the envelope trim. Missing graph: only the old scalar offers apply. */
const traced: SiteProviderLink = {
  ...offer(true, "1.1.0"),
  form: "rooms:Circulation",
  type: "rooms:Branching",
  provider: "rooms:build.Circulation",
  services: ["rooms:Interior", "rooms:Branching"],
  version: "1.3.0",
  graphOperation: circulationOperation,
  graphIssue: (graph) =>
    rooted(graph)
      ? undefined
      : "Use a directed tree of 3–8 rooms. Branch 2–3 ways from the entry, at most 3 elsewhere. Start each name with a letter. Use up to 20 ASCII letters, digits, underscores or hyphens.",
  parcel: { widthM: 39, depthM: 72 },
  build: buildWing(true, true, 0, circulationOperation),
  verify: (item, mesh) => verifyCirculation(item, mesh),
};
export const legacyRoomsV13: SiteProviderPack = {
  ...legacyRoomsV12,
  version: "1.3.0",
  symbols: [
    ...legacyRoomsV12.symbols,
    {
      id: circulationOperation,
      kind: "operation",
      label: "Require internal component connections",
      signature: { args: [{ kind: "entity" }, { kind: "graph" }], result: { kind: "boolean" } },
    },
    {
      id: traced.provider,
      kind: "provider",
      label: "Fit an authored room graph",
      outputs: [traced.type],
    },
  ],
  usage: {
    ...legacyRoomsV12.usage,
    [circulationOperation]:
      "Bind one directed tree of 3–8 local room IDs. The root has 2–3 children, others 0–3. site:floors 2 adds one real flight to a connected subtree. The engine chooses positions and section profiles.",
  },
  recipes: [...legacyRoomsV12.recipes, traced],
};
/** This edition admits one additional connection. Older
 * catalogs still receive the original planner, advisory and reader. */
const connected: SiteProviderLink = {
  ...traced,
  version: "1.4.0",
  graphIssue: (graph) =>
    rooted(graph) || circuit(graph)
      ? undefined
      : "Use a directed tree of 3–8 rooms or one even loop with branches. Start every name with a letter. Use up to 20 ASCII letters, digits, underscores or hyphens.",
  build: buildWing(
    true,
    true,
    0,
    circulationOperation,
    treeFirst((graph, seed, floors) => embedCircuit(graph, seed, floors)),
  ),
  verify: (item, mesh) => verifyCirculation(item, mesh, circuit),
};
export const legacyRoomsV14: SiteProviderPack = {
  ...legacyRoomsV13,
  version: "1.4.0",
  usage: {
    ...legacyRoomsV13.usage,
    [circulationOperation]:
      "Connect 3–8 named rooms in a directed tree or one even loop with optional branches. One entry must reach all rooms. A second floor needs a branch off the entry outside the loop. The engine fits chambers, sockets and stairs.",
  },
  recipes: [...legacyRoomsV12.recipes, connected],
};
/** The same inventory and measured receiver, with an incidence contract
 * instead of a cardinality test for a single extra edge. The planner and
 * reader share admissible topology, never chosen socket assignments. */
const linked: SiteProviderLink = {
  ...connected,
  version: "1.5.0",
  graphIssue: (graph) =>
    rooted(graph) || network(graph)
      ? undefined
      : "Use a directed tree or a connected network of even loops. Use 3–8 rooms, at most 8 links and one entry reaching all rooms. Start names with a letter and use up to 20 ASCII letters, digits, underscores or hyphens.",
  build: buildWing(
    true,
    true,
    0,
    circulationOperation,
    treeFirst((graph, seed, floors) => embedCircuit(graph, seed, floors, network)),
  ),
  verify: (item, mesh) => verifyCirculation(item, mesh, network),
};
export const legacyRoomsV15: SiteProviderPack = {
  ...legacyRoomsV14,
  version: "1.5.0",
  usage: {
    ...legacyRoomsV14.usage,
    [circulationOperation]:
      "Connect 3–8 named rooms with up to 8 directed links. One entry must reach all rooms. Loops must be even and may share rooms or passages. For two floors include an entry branch outside all loops. The engine fits portals and stairs.",
  },
  recipes: [...legacyRoomsV12.recipes, linked],
};
/** Keep one graph type, one compiler and one receiver. Only this recipe
 * owns the whole station inventory; never upgrade an older packet in place. */
const supported: SiteProviderLink = {
  ...linked,
  version: "1.6.0",
  graphNodeLimit: stationCapacity.nodes,
  graphEdgeLimit: stationCapacity.edges,
  graphIssue: (graph) =>
    supportedNetwork(graph)
      ? undefined
      : "Use 3–15 named rooms, up to 22 directed links and one entry that reaches every room. Loops must be even. Name rooms and links with up to 20 ASCII letters, digits, underscores or hyphens, starting with a letter.",
  build: buildWing(true, true, 0, circulationOperation, treeFirst(planInteriorStations)),
  verify: (item, mesh) => verifyCirculation(item, mesh, supportedNetwork),
};
const current: SiteProviderPack = {
  ...legacyRoomsV15,
  version: "1.6.0",
  usage: {
    ...legacyRoomsV15.usage,
    [circulationOperation]:
      "Fit 3–15 named rooms and at most 22 directed links in a 5 by 3 parcel. One entrance must reach every room. Four openings maximum, including the entrance. Use even loops and an independent entry branch for stairs. Keep names short: 1,536 bytes per graph.",
  },
  recipes: [...legacyRoomsV12.recipes, supported],
};
export default current;

/** Orthogonal and curved providers share one graph operation. This is a
 * constraint on the route without encoding geometry into node names.
 * A director can require the capability without naming its implementation. */
const turned: SiteProviderLink = {
  ...supported,
  form: "rooms:Swept",
  type: "rooms:Curved",
  provider: "rooms:build.Swept",
  version: "1.7.0",
  services: [...supported.services, "rooms:Curved"],
  graphIssue: (graph) =>
    turningNetwork(graph)
      ? undefined
      : "A swept route needs a terminal chamber outside any loops and an independent horizontal approach.",
  verifySlots: "native/v1",
  build: buildWing(true, true, 0, circulationOperation, planTurns, true),
  verify: (item, mesh) => verifyCirculation(item, mesh, turningNetwork, true),
};
/** Optional additional capability. Without it the same 1.6 catalog and all
 * earlier named readers remain available byte-for-byte for pinned worlds. */
export const turningRooms: SiteProviderPack = {
  ...current,
  version: "1.7.0",
  symbols: [
    ...current.symbols,
    {
      id: turned.type,
      kind: "type",
      label: "Modular circulation with a curved approach",
      parents: ["rooms:Branching"],
    },
    {
      id: "rooms:use.Curved",
      kind: "operation",
      label: "Require a curved room connection",
      signature: { args: [{ kind: "entity" }], result: { kind: "boolean" } },
    },
    {
      id: turned.provider,
      kind: "provider",
      label: "Turn into a terminal chamber",
      outputs: [turned.type],
    },
  ],
  uses: [...(current.uses ?? []), { type: turned.type, operation: "rooms:use.Curved" }],
  usage: {
    ...current.usage,
    [turned.type]:
      "A named network with a curved horizontal passage. Include rooms:circulation and a one-socket terminal separate from the stairs.",
    "rooms:use.Curved":
      "Require a non-axial chamber approach in the supplied circulation graph. The planner chooses the free horizontal terminal, handedness and angle.",
  },
  recipes: [...current.recipes, turned],
};

/** One optional directed subgraph qualifies the main graph, not another
 * independent layout. Unqualified requests keep the exact 1.7 path; the
 * same installed recipe still serves the existing broad capability. */
const selected: SiteProviderLink = {
  ...turned,
  version: "1.8.0",
  graphSelection: { operation: curveAt, maxEdges: turnLimit },
  build(frame, item, ...args) {
    const selection = item.topology?.selection;
    if (!selection) {
      turned.build(frame, item, ...args);
      return;
    }
    if (selection.operation !== curveAt) throw RangeError("Wrong edge authority");
    const project = buildWing(
      true,
      true,
      0,
      circulationOperation,
      selectedTurns(selection.edges),
      true,
    );
    project(frame, item, ...args);
  },
  verify: (item, mesh) => verifyCirculation(item, mesh, turningNetwork, true, curveAt),
};
export const directedRooms: SiteProviderPack = {
  ...turningRooms,
  version: "1.8.0",
  symbols: [
    ...turningRooms.symbols,
    {
      id: curveAt,
      kind: "operation",
      label: "Require curves on named connections",
      signature: { args: [{ kind: "entity" }, { kind: "graph" }], result: { kind: "boolean" } },
    },
  ],
  usage: {
    ...turningRooms.usage,
    [curveAt]:
      "Select one or two horizontal connections to single-socket rooms. Supply only their exact directed edges and endpoints from the same owner's rooms:circulation graph.",
  },
  recipes: [...current.recipes, selected],
};

/** A resident-capable edition of the same graph provider. Authored
 * edge names stay intact in physics, optics and all render tiers. */
export const walkableRooms: SiteProviderPack = {
  ...directedRooms,
  version: "1.9.0",
  recipes: [
    ...current.recipes,
    {
      ...selected,
      version: "1.9.0",
      stepsPerStorey: stairCount,
      stepSlots: "named-fans/v1",
      verify: (item, mesh) =>
        verifyCirculation(item, mesh, turningNetwork, true, curveAt, nativeStorey),
      build(frame, item, ...args) {
        const selection = item.topology?.selection;
        if (selection && selection.operation !== curveAt) throw RangeError("Wrong edge authority");
        buildWing(
          true,
          true,
          0,
          circulationOperation,
          selection ? selectedTurns(selection.edges) : planTurns,
          true,
          true,
        )(frame, item, ...args);
      },
    },
  ],
};

/** A different parcel envelope and proof make this a new opt-in edition.
 * Two longitudinal intervals of 14.7 m each fit behind the existing core.
 * 4.2 (core) + 2.5 (apron) + 2.6 (entry) + 29.4 + 2.61 (rear rim)
 * leaves 0.69 m in the 42 m half-depth. No old parcel borrows that space.
 * The same graph, selector and stock slots still drive all three tiers. */
export const relayRooms: SiteProviderPack = {
  ...walkableRooms,
  version: "1.10.0",
  usage: {
    ...walkableRooms.usage,
    [circulationOperation]:
      "Fit 3–15 rooms and up to 22 passages on three station rows. For three levels, require a curved interior and two nested cuts with separate landing rooms. Select only horizontal terminal turns. The planner chooses the flights and all poses.",
  },
  recipes: [
    ...current.recipes,
    {
      ...selected,
      version: "1.10.0",
      maxFloors: 3,
      parcel: { widthM: 39, depthM: 84 },
      stepsPerStorey: stairCount,
      stepSlots: "named-fans/v1",
      verify: (item, mesh) =>
        verifyCirculation(item, mesh, turningNetwork, true, curveAt, nativeStorey, true),
      build(frame, item, ...args) {
        const selection = item.topology?.selection;
        if (selection && selection.operation !== curveAt) throw RangeError("Wrong edge authority");
        buildWing(
          true,
          true,
          0,
          circulationOperation,
          relayTurns(selection?.edges),
          true,
          true,
          true,
        )(frame, item, ...args);
      },
    },
  ],
};

/** Same modular bodies as 1.10, separate verified support contract. Do not
 * replace an older reader or silently reinterpret an archived chair pose. */
export const sampledRooms: SiteProviderPack = {
  ...relayRooms,
  version: "1.11.0",
  contacts: (relayRooms.contacts ?? []).map((contact) => ({
    ...contact,
    ...(contact.interior && {
      interior: {
        ...contact.interior,
        bearing: "native-floor/v1" as const,
        sampling: "quarter-inset/v1" as const,
      },
    }),
  })),
};

/** The same named mechanical roles used by a swept terminal also fit
 * ordinary graph stairs. A loop with no free terminal must not have to
 * add a fake bend to obtain a working staircase. Keep the original 72 m
 * parcel, two-floor limit and graph operation; only explicit opt-in moves
 * the historical straight reader to the calibrated pitch and native slots.
 * This is not the default pack or an upgrade of a retained World. */
const measuredInterior: SiteProviderLink = {
  ...supported,
  version: "1.12.0",
  stepsPerStorey: stairCount,
  stepSlots: "named-fans/v1",
  verifySlots: "native/v1",
  build: buildWing(
    true,
    true,
    0,
    circulationOperation,
    seatLandings(treeFirst(planInteriorStations)),
    true,
    true,
  ),
  verify: (item, mesh) =>
    verifyCirculation(item, mesh, supportedNetwork, false, undefined, nativeStorey),
};
export const residentRooms: SiteProviderPack = {
  ...sampledRooms,
  version: "1.12.0",
  recipes: sampledRooms.recipes.map((row) => (row === supported ? measuredInterior : row)),
};

/** Explicit optional supplier. Registering this pack does not upgrade a
 * saved room, add a menu or change the rights of a player or worker. */
export const profiledRooms = withFootprints(residentRooms, measuredInterior);

/** A two-cut graph does not imply a horizontal bend. Use an additional
 * three-storey-only footprint, not an enlarged reservation for compact
 * 1.12 worlds. The type, graph, stair addresses, materials and contact
 * policies are all inherited. This offer has no directed turn authority.
 * The extra 12 m of parcel depth pays for the second 14.7 m station band
 * behind the central furnishing floor, exactly as in the swept variant. */
const stackedInterior: SiteProviderLink = {
  ...measuredInterior,
  form: "rooms:Relay",
  provider: "rooms:build.Relay",
  version: "1.13.0",
  parcel: { widthM: 39, depthM: 84, minFloors: 3 },
  floors: 3,
  maxFloors: 3,
  build: buildWing(
    true,
    true,
    0,
    circulationOperation,
    seatLandings(relayStations),
    true,
    true,
    true,
  ),
  verify: (item, mesh) =>
    item.floors === 3 &&
    verifyCirculation(item, mesh, supportedNetwork, false, undefined, nativeStorey, true),
};
export const stackedRooms: SiteProviderPack = {
  ...residentRooms,
  version: "1.13.0",
  symbols: [
    ...residentRooms.symbols,
    {
      id: stackedInterior.provider,
      kind: "provider",
      label: "Fit a vertical passage network",
      outputs: [stackedInterior.type],
    },
  ],
  usage: {
    ...residentRooms.usage,
    [circulationOperation]:
      "Fit 3–15 named rooms and up to 22 links. Use one entrance reaching every room, even loops and four openings maximum per room. For three levels, provide two nested cuts outside loops with four different landing rooms. Only curved routes need a free terminal.",
  },
  recipes: [...residentRooms.recipes, stackedInterior],
};

/** @param lowerM - Floor-to-floor distance of the entrance flight, metres.
 * @param upperM - Floor-to-floor distance of the independent second flight.
 * @returns A pinned optional relay contract. Only trusted installation
 * code chooses the pair. A director can still demand exact surveyed deck
 * elevations; neither a shape nor a retained command changes the pitch. */
export function calibratedRooms(lowerM: number, upperM: number): SiteProviderPack {
  return calibrateRelay(stackedRooms, stackedInterior, lowerM, upperM);
}

/** @param lowerM - Lower rise in metres. @param upperM - Upper rise in metres.
 * @param column - Signed lateral station, relative to the host front.
 * @param contract - Opt into a cross-pack 3 m opening; omission retains 1.15.
 * @returns A closed-by-default installation offering a matched external
 * landing. The old ground access contract and historical locks are unchanged. */
export function linkedRooms(
  lowerM: number,
  upperM: number,
  column: -2 | -1 | 1 | 2,
  contract?: "opposed-upper/v1",
): SiteProviderPack {
  if (contract !== undefined && !Object.is(contract, "opposed-upper/v1"))
    throw RangeError("Unsupported raised contract");
  return connectRelay(
    calibratedRooms(lowerM, upperM),
    stackedInterior.form,
    [lowerM, upperM],
    column,
    contract !== undefined,
  );
}
