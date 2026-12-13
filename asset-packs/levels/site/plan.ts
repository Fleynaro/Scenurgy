import { sitePalette, sitePedestrian, type SiteStyle } from "@scenurgy/settlement-pack";
import { steppedPitch } from "@scenurgy/settlement-pack/fit-out";
import type { BoundedGraph } from "@scenurgy/contracts";
import { circulation, type CircuitFit, type TrialProbe, type TierPitches } from "./circulation";
import { matchPassageEndpoint } from "../plan/connection";
import { fraction, planLevel } from "../plan/search";
import { baseFinish, type Finish, type Passage, type Profile, type Room } from "../plan/spec";
import { cell, offset, seat, type Run, type Socket } from "../plan/spatial";

/** Site poses put a real road terminal at local +Z. Keep a mildly raised
 * floor so a graded terrain triangle never fights the room surface. */
export const datum = 0.09;
export const storey = 3.2;
export const stairCount = Math.ceil(storey / (sitePedestrian.stepMetres - 0.001));
export const nativeStorey = steppedPitch(storey, storey - 0.02, storey + 0.02, stairCount);
export const landing = 0.86;
export const serviceFloor = "cell.core.floor.deck";
export const clearWidth = 1.14;
export const clearHeight = 2.72;

/** @param style - Director's inherited or explicitly overridden axes.
 * @param seed - Stable instance address, never a district traversal counter.
 * @returns Independent native material, masonry, glazing and lighting controls.
 * In particular, changing the era does not reset the local palette or richness. */
export function lining(style: SiteStyle, seed: number): Finish {
  const p = sitePalette(style, seed);
  const { period, richness } = style;
  return {
    ...baseFinish,
    wall: p.render,
    deck: p.stone,
    rib: p.metal,
    accent: p.accent,
    glassTint: p.glass,
    wainscot: p.cloth,
    light: p.accent,
    basalt: p.stone,
    bay: 2.3 + 1.5 * fraction(seed, "bay"),
    metal: 0.06 + period * 0.75,
    roughness: 0.86 - richness * 0.47,
    abandonment: (1 - richness) * 0.24,
    damage: (1 - richness) * 0.07,
    pipes: 0,
    overhead: Math.floor(period * 1.8),
    lamps: Math.round(period + richness * 0.6),
    guidance: Math.max(0, 2 * period - 1),
    portalLight: Math.round(period),
    ribs: 0.2 + 0.75 * richness,
    panels: 0.25 + period * 0.64,
    windows: 0.19 + 0.54 * period,
    mullions: Math.round(2 * richness),
    passageWindows: 0.55 * period,
    dado: 0.22 + richness * 0.15,
    courses: Math.round(4 * (1 - period) ** 2),
    stone: 1 - period,
    archPoint: (1 - period) * richness,
    blockLength: 0.87 + richness * 0.53,
    rings: 0,
    deckJoints: 0,
    edgeTrim: Math.round(period),
    stripes: 0,
    grille: 0,
  };
}

/** The degree counts the incoming connector as well as all free branches.
 * The zero value preserves the original one-axis offer and its exact pins. */
export type Junction = 0 | 3 | 4;

/** @param seed - Provider subseed. @param style - Local finish contract.
 * @param floors - Exact measured number of elevations.
 * @param depth - Odd-cell parcel depth, in metres.
 * @param extended - Whether the lot reserves additional attached bays.
 * @param degree - Required portal count at the common landing; never a preset id.
 * @param graphDemand - Optional installed internal connectivity, not a road graph.
 * @param close - Optional bounded circuit planner from this provider edition.
 * @param probe - Optional shared search meter for registered component providers.
 * @param pitch - Exact structural pitch under the installed contact edition.
 * @param relay - This recipe can assign a second independently landed flight.
 * @returns A connected instance of the normal Levels graph grammar. The
 * central, rectangular bay is the survey's measured furnishing host. Extra
 * cells grow independently at the two free ends of its required through aisle;
 * the endpoint on the road side may itself be circular, never a guessed wall.
 * This is a constrained offer, not the standalone arbitrary-graph entry. */
export function planWing(
  seed: number,
  style: SiteStyle,
  floors: number,
  depth: number,
  extended: boolean,
  degree: Junction = 0,
  graphDemand?: BoundedGraph,
  close?: CircuitFit,
  probe?: TrialProbe,
  pitch: number | TierPitches = storey,
  relay = false,
) {
  if (
    floors !== 1 &&
    !(extended && (floors === 2 || (relay && floors === 3 && graphDemand && close)))
  )
    throw RangeError("Unserved deck count");
  if (typeof pitch !== "number" && !(floors === 3 && relay && graphDemand && close))
    throw RangeError("Two independent pitches require a three-level graph");
  const finish = lining(style, seed);
  const aperture: Profile = fraction(seed, "vault") > style.period ? "arch" : "chamfer";
  const width = 2.64 + fraction(seed, "span") * 0.48;
  const height = clearHeight;
  const rooms: Room[] = [
    {
      id: "core",
      at: [0, datum, 0],
      shape: "box",
      width: 11.6 + fraction(seed, "coreWidth") * 0.52,
      depth: 7.6 + fraction(seed, "coreDepth") * 0.8,
      height: 3.6 + style.richness,
    },
  ];
  const links: Passage[] = [];
  // The Levels default (180 mm risers) is valid standalone, but exceeds
  // the Site pedestrian's smaller step. Reserve a full-depth run *before*
  // solving and refine only its longitudinal station count afterwards.
  const steps = stairCount;
  const add = (
    name: string,
    bearing: number,
    climb: boolean,
    from = "core",
    outline?: "round" | "box",
  ) => {
    const diameter = 4.6 + fraction(seed, name + ".diameter") * 0.6;
    rooms.push({
      id: name,
      shape: outline ?? (fraction(seed, name + ".curve") < 0.32 ? "round" : "box"),
      width: diameter,
      depth: diameter,
      height: 3.46 + style.richness * 0.6,
    });
    links.push({
      id: name,
      from,
      to: name,
      bearing,
      run: climb ? steps * 0.3 : 2.8 + 2.5 * fraction(seed, name + ".run"),
      ...(climb && { finish: { overhead: 0 } }),
      rise: climb ? (typeof pitch === "number" ? pitch : pitch[0]) : 0,
      stairs: climb,
      profile: aperture,
      endProfile:
        outline === "round"
          ? "round"
          : fraction(seed, name + ".adapter") > 0.5
            ? "square"
            : aperture,
    });
  };
  let mouth = "core";
  if (graphDemand) {
    const extendedGraph = circulation(
      graphDemand,
      seed,
      floors,
      width,
      height,
      aperture,
      pitch,
      close,
      probe,
    );
    rooms.push(...extendedGraph.rooms);
    links.push(...extendedGraph.links);
  } else if (extended) {
    // A branch node is beyond the measured furnishing floor. Local items
    // therefore keep the existing through aisle clear, independent of their
    // envelope and orientation; none can block an outward lateral portal.
    // Straight landing sides leave >= 74 cm beside a 3.12 m opening even
    // on the narrowest 4.6 m hub. Round outlets use the native chord cuts.
    add("rear", -90, floors > 1, "core", degree ? "box" : undefined);
    if (degree) {
      // Use one directed obligation per free socket. The returning direction
      // (+Z) already belongs to the incoming flight; expansion is coplanar.
      // Rotate which branch carries the circular cap without rerolling any
      // dimensions or tying a direction to an architectural style.
      const count = degree - 1;
      const round = Math.floor(fraction(seed, "round-port") * count);
      for (let i = 0; i < count; i++)
        add(
          "arm" + String(i),
          i === 2 ? -90 : i * 180,
          false,
          "rear",
          i === round ? "round" : "box",
        );
    }
    if (fraction(seed, "front") < 0.57) {
      add("front", 90, false);
      mouth = "front";
    }
  }
  const graph = planLevel({ rooms, links, finish, width, height, decks: floors }, seed);
  const front = graph.rooms.find((c) => c.id === mouth);
  if (!front) throw RangeError("Missing frontage");
  const yaw = Math.PI / 2;
  const a: Socket = {
    via: "entry",
    width,
    height,
    profile: aperture,
    yaw,
    at: offset(front.at, yaw, seat(front, yaw, width)),
  };
  const opened = cell(front.at, front, [...front.ports, a]);
  if (!opened) throw RangeError("No clear exterior port");
  const end = depth / 2 - landing;
  if (end - a.at[2] < 1) throw RangeError("No room for a real entrance");
  const entry: Run = {
    id: a.via,
    from: mouth,
    to: "street",
    a,
    b: { ...a, yaw: -yaw, at: [0, datum, end], profile: "square" },
    turn: 0,
    length: end - a.at[2],
    steps: 0,
    finish,
    door: "none",
    open: true,
  };
  const cells = graph.rooms.map((c) => (c.id === mouth ? opened : c));
  const runs = [...graph.links.map((run) => (run.steps ? { ...run, steps } : run)), entry];
  for (const c of cells)
    for (const port of c.ports) {
      const run = runs.find((link) => link.id === port.via);
      if (!run || (matchPassageEndpoint(port, run) === 0 ? run.from : run.to) !== c.id)
        throw RangeError("Unpaired interior port");
    }
  return { cells, runs, entry };
}
