import type { BoundedGraph } from "@scenurgy/contracts";
import { fraction } from "../plan/search";
import { embedCircuit, supportedNetwork } from "./circuit";
import type { Arrangement, CircuitFit, TrialProbe } from "./circulation";

/** Keep >=0.69 m between neighbouring 5.2 m chambers on an 8 m pitch,
 * allowing for a 6 mm circumscription beyond the round outline. The lower
 * bound produces a perceptible bend even on the long stair interval.
 * These are terminal offsets, in metres, not angle or style categories. */
export const swing = { min: 1.6, max: 2.1 } as const;

/** @param graph - Requested connectivity. A round terminal with one free
 * horizontal approach can move without pulling any other socket out of
 * alignment. Neither cutting a loop nor curving the single flight is legal.
 * @returns Compatible incidence together with eligible terminals and stairs.
 * A unique leaf may not be consumed by a stair when another rise can fit. */
export function turningNetwork(graph: BoundedGraph) {
  const fit = supportedNetwork(graph);
  if (!fit) return;
  const leaves = graph.edges.filter((e) => fit.neighbours.get(e.to)?.length === 1);
  if (!leaves.length) return;
  const flights = fit.flights.filter((f) => leaves.some((e) => e !== f));
  return { ...fit, leaves, flights };
}

/** Keep the graph solver's station occupancy and paid trial budget. A
 * movable leaf is selected only after a legal entrance and axial flight
 * have been found. At the lot boundary, swing into the parcel rather than
 * into the street/service core or out beyond the side or rear reservation. */
export const planTurns: CircuitFit = (graph, seed, floors, probe) => {
  const fit = turningNetwork(graph);
  if (!fit) throw RangeError("A curved approach needs a free horizontal terminal");
  const pattern = embedCircuit(graph, seed, floors, () => fit, { probe });
  const branch = fit.leaves
    .filter((e) => e !== pattern.primary)
    .sort((a, b) => fraction(seed, "arc/" + a.id) - fraction(seed, "arc/" + b.id))[0];
  if (!branch) throw RangeError("No free curved approach");
  // Keep the 1.7.0 single-turn hand and cost unchanged.
  return bend(pattern, [branch], seed, floors);
};

type Edge = BoundedGraph["edges"][number];
export const curveAt = "rooms:curveAt";
export const turnLimit = 2;

/** @param ids - Stable edge IDs, already rejoined to their exact endpoints.
 * @returns A bounded fitter. Reserve all requested terminal links before
 * choosing a flight. A branch in a loop cannot be silently replaced by a
 * different leaf, even if the same two nodes are otherwise reachable. */
export function selectedTurns(ids: readonly string[]): CircuitFit {
  return (graph, seed, floors, probe) => {
    const fit = turningNetwork(graph);
    const branches = fit?.leaves.filter((e) => ids.includes(e.id));
    if (
      !fit ||
      !branches ||
      !branches.length ||
      branches.length > turnLimit ||
      branches.length !== ids.length
    )
      throw RangeError("Turn requires a named horizontal terminal");
    const flights = fit.flights.filter((edge) => !branches.includes(edge));
    const pattern = embedCircuit(graph, seed, floors, () => ({ ...fit, flights }), { probe });
    return bend(pattern, branches, seed, floors, probe);
  };
}

/** @param pattern - Solved occupancy before any local deflection.
 * @param branch - Exact terminal. @param seed - Physical variation address.
 * @param floors - Number of levels, which determines longitudinal pitch.
 * @returns Preferred signed offset and its translation in the lot frame. */
function offsetDomain(pattern: Arrangement, branch: Edge, seed: number, floors: number) {
  const a = pattern.cells.get(branch.from),
    b = pattern.cells.get(branch.to);
  if (!a || !b) throw RangeError("Unseated turn");
  // A positive turn displaces the endpoint along (-dz, dx). Its dot
  // product with the inward normal selects the sign at that boundary.
  const dx = b[0] - a[0],
    dz = b[1] - a[1];
  const inward = dz * b[0] * Number(Math.abs(b[0]) === 2) - dx * (b[1] + 1);
  const sign = Math.sign(inward) || (fraction(seed, "hand/" + branch.id) < 0.5 ? -1 : 1);
  const deflection =
    sign * (swing.min + (swing.max - swing.min) * fraction(seed, "swing/" + branch.id));
  const z = 8 * b[1] - Math.min(floors - 1, -b[1]) * 6.7;
  return { id: branch.to, deflection, reversible: inward === 0, x: 8 * b[0], z, dx, dz };
}

/** @param pattern - Shared complete assignment. @param branches - One or
 * two named links in the graph's canonical order. @param seed - Stable
 * variation. @param floors - Deck count. @param probe - Shared work meter.
 * @returns A simultaneous solution, never two greedily placed end rooms.
 * A fixed neighbour is at least 8–2.1 m away. Only TWO moved stations can
 * exhaust the paired 2.61 m radial reserves. Try at most four combinations
 * without re-running the station search. The native solver still checks
 * every swept segment and fitted room by SAT after this cheap filter. */
export function bend(
  pattern: Arrangement,
  branches: readonly Edge[],
  seed: number,
  floors: number,
  probe?: TrialProbe,
): Arrangement {
  const first = branches[0];
  if (!first || branches.length > turnLimit) throw RangeError("Invalid turn count");
  const choices = branches.map((edge) => offsetDomain(pattern, edge, seed, floors));
  trial: for (let mask = 0; mask < 1 << choices.length; mask++) {
    probe?.("trial");
    const deflections = new Map<string, number>();
    let prior: readonly [number, number] | undefined;
    for (const [i, c] of choices.entries()) {
      const reverse = (mask & (1 << i)) !== 0;
      if (reverse && !c.reversible) continue trial;
      const shift = reverse ? -c.deflection : c.deflection;
      const x = c.x - c.dz * shift,
        z = c.z + c.dx * shift;
      if (prior && Math.hypot(x - prior[0], z - prior[1]) < 5.22) continue trial;
      prior = [x, z];
      deflections.set(c.id, shift);
    }
    return { ...pattern, drum: first.to, through: false, deflections };
  }
  throw RangeError("No separated terminal pair");
}

/** @param forward - Remaining axial displacement from the first socket
 * plane to the terminal centre, metres. @param seat - Terminal apothem.
 * @param side - Signed lateral displacement, metres.
 * @returns One native circular sweep with a true oblique receiving chord.
 * For radius R and turn t, forward = R sin t + seat cos t and
 * side = R (1 - cos t) + seat sin t. Eliminating R yields the half-angle
 * identity below. run is arc length, not the shorter endpoint chord. */
export function swingTo(forward: number, seat: number, side: number) {
  const t = 2 * Math.atan2(side, forward + seat);
  return { turn: (t * 180) / Math.PI, run: ((forward - seat * Math.cos(t)) * t) / Math.sin(t) };
}
