import type { RoadNetwork } from "./plan";

/** Independent gallery documents, never inspected by the solver. The
 * carriageway and four sloping chords form an explicitly connected diamond.
 * The central crossing itself is NOT a node. Only its four exits are. */
const highway = { lanes: 4, walkLeft: 0, walkRight: 0, shoulder: 0.55 };
const branch = { lanes: 1, walkLeft: 0, walkRight: 0, opposing: 0, shoulder: 0.25 };
const elevated = {
  piers: 1,
  pierWidth: 1,
  shaftSpread: 0,
  depth: 0.4,
  girderCount: 2,
  girderDepth: 0.4,
  railHeight: 1,
  railRows: 2,
  panelLength: 4,
};
export const diamond: RoadNetwork = {
  clearance: 4.8,
  nodes: [
    { id: "west", at: [-162, 0, 0] },
    { id: "upperWest", at: [-78, 8, 0], footY: 0 },
    { id: "upperEast", at: [78, 8, 0], footY: 0 },
    { id: "east", at: [162, 0, 0] },
    { id: "north", at: [0, 0, 113] },
    { id: "northGate", at: [0, 0, 58] },
    { id: "southGate", at: [0, 0, -58] },
    { id: "south", at: [0, 0, -113] },
  ],
  edges: [
    { id: "climb", from: "west", to: "upperWest", section: highway, bridge: elevated },
    {
      id: "express",
      from: "upperWest",
      to: "upperEast",
      section: highway,
      bridge: { ...elevated, piers: 2, shaftSpread: 0.5, girderDepth: 1.1, girderCount: 5 },
    },
    { id: "descent", from: "upperEast", to: "east", section: highway, bridge: elevated },
    { id: "lowerA", from: "south", to: "southGate", section: { crossing: 2 } },
    { id: "lowerB", from: "southGate", to: "northGate", section: { crossing: 3 } },
    { id: "lowerC", from: "northGate", to: "north", section: { crossing: 1 } },
    {
      id: "rampNW",
      from: "upperWest",
      to: "northGate",
      section: branch,
      bridge: elevated,
      bend: 10,
    },
    {
      id: "rampNE",
      from: "northGate",
      to: "upperEast",
      section: branch,
      bridge: elevated,
      bend: 10,
    },
    {
      id: "rampSW",
      from: "southGate",
      to: "upperWest",
      section: branch,
      bridge: elevated,
      bend: 10,
    },
    {
      id: "rampSE",
      from: "upperEast",
      to: "southGate",
      section: branch,
      bridge: elevated,
      bend: 10,
    },
  ],
};
/** Oblique multi-arm street with non-uniform widths and two curved feeders. */
export const market: RoadNetwork = {
  nodes: [
    { id: "forum", at: [0, 0, 0] },
    { id: "jetty", at: [2, -2, 43] },
    { id: "city", at: [51, 2, 12] },
    { id: "field", at: [26, 0, -39] },
    { id: "harbour", at: [-28, 0, -37] },
    { id: "yard", at: [-40, 1, 13] },
  ],
  edges: [
    { id: "lane", from: "forum", to: "jetty", section: { lanes: 1, opposing: 0, crossing: 1 } },
    { id: "east", from: "city", to: "forum", bend: 17, section: { lanes: 3, crossing: 2 } },
    {
      id: "farm",
      from: "forum",
      to: "field",
      section: { lanes: 1, walkLeft: 0, walkRight: 0, stripe: 0, holes: 0.13 },
    },
    { id: "dock", from: "harbour", to: "forum", bend: -22, section: { lanes: 2, crossing: 2 } },
    { id: "service", from: "forum", to: "yard", section: { walkRight: 0, lanes: 2 } },
  ],
};
/** No upper helper or hidden crossings: an authored loop is complete if and
 * only if every arc physically meets its two adjoining cross-sections. */
export const orbital: RoadNetwork = {
  nodes: [
    { id: "n", at: [0, 0, 30] },
    { id: "e", at: [30, 1, 0] },
    { id: "s", at: [0, 2, -30] },
    { id: "w", at: [-30, 1, 0] },
    { id: "entry", at: [0, 0, 64] },
    { id: "exit", at: [-66, 0, 0] },
  ],
  edges: [
    { id: "ne", from: "n", to: "e", bend: 90, section: { opposing: 0 } },
    { id: "se", from: "e", to: "s", bend: 90, section: { opposing: 0 } },
    { id: "sw", from: "s", to: "w", bend: 90, section: { opposing: 0 } },
    { id: "nw", from: "w", to: "n", bend: 90, section: { opposing: 0 } },
    { id: "inlet", from: "entry", to: "n", section: { crossing: 2 } },
    { id: "outlet", from: "w", to: "exit", section: { crossing: 1 } },
  ],
};

/** Four real approaches with different lengths. The radius is a geometric
 * design input; oversized islands produce an explicit admission error. */
export const roundabout: RoadNetwork = {
  nodes: [
    { id: "circle", at: [0, 0, 0], setback: 13.5, roundaboutRadius: 5.2, roundaboutAnnular: true },
    { id: "north", at: [0, 0, 50] },
    { id: "east", at: [44, 0, 0] },
    { id: "south", at: [0, 0, -55] },
    { id: "west", at: [-42, 0, 0] },
  ],
  edges: [
    { id: "north", from: "circle", to: "north", section: { crossing: 1 } },
    { id: "east", from: "east", to: "circle", section: { crossing: 3 } },
    { id: "south", from: "circle", to: "south", section: { crossing: 1 } },
    { id: "west", from: "west", to: "circle", section: { crossing: 3 } },
  ],
};
