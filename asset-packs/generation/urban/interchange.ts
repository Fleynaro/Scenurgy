import type { RouteSpec, StreetLink } from "./types";

/** Design ranges vary the available approach length, not the clearance law. */
export interface Crossing {
  /** Local block frontage (79–84 m). */
  readonly across: number;
  /** Local block depth (111–115 m). */
  readonly along: number;
  /** Deck rise above the lower street (6.4–6.48 m). */
  readonly rise: number;
  /** Arc sweep of the four slip lanes (8–15 degrees). */
  readonly turn: number;
  /** Number of ground transfers around busy diamond hubs. Omit in a compact district. */
  readonly feeders?: 2 | 4;
}

/** Widths include the same kerbs and shoulders at the receiving street. */
export const collectorWidth = 10.6;
export const trunkWidth = 13;
/** One 4 m lane with a separate 0.8 m paved recovery strip at each guardrail. */
const slipWidth = 5.6;

/**
 * @param layout - Block dimensions, free span height and ramp curvature.
 * @returns Four central hubs, optional distributor lanes and eight open approaches. There is no graph
 * vertex at the crossing: changing roads requires traversing a real ramp.
 * Each upper hub has its own pier. The even pier pair under the expressway
 * straddles the lower road, instead of blocking a lane on the centre line.
 *
 * With cubic grade easing the peak slope is 1.5×rise/usable-length, where
 * usable length excludes the junction trims. Leave more than a full block
 * for each outer climb and check the actual trimmed result in the adapter.
 */
export function raisedCrossing(layout: Crossing): RouteSpec {
  const { across, along, rise, turn } = layout;
  const nodes: RouteSpec["nodes"][number][] = [];
  const links: StreetLink[] = [];
  const pier = { piers: 1, baseY: -0.12 };
  // Stations share a local datum. A node number is private to the adapter,
  // never a reference from a Director drawing to an inferred city street.
  function add(x: number, z: number, y = 0) {
    return nodes.push({ x, y, z, ...(y > 0 && { supportY: pier.baseY }) }) - 1;
  }
  // An outer distributor relieves the central hubs: through traffic can
  // leave before the climb, and opposing traffic can join after the descent.
  // Keep the identical grid-facing axes and enough flat road for each mouth.
  const { feeders } = layout;
  const elevated = [-1, 1].map((side) => {
    const hub = add(side * 0.88 * across, 0, rise);
    const abscissa = feeders ? 2.48 * across : 1.9 * across + 39;
    const end = add(side * abscissa, 0);
    // Only an outward terminal is a grid socket. Orient the symmetric
    // approach inwards when its outer anchor becomes a receiving hub.
    const direction = feeders ? { from: end, to: hub } : { from: hub, to: end };
    links.push({ ...direction, width: trunkWidth, use: "trunk", deck: pier });
    if (feeders)
      links.push({
        from: end,
        to: add(side * (abscissa + 17), 0),
        width: trunkWidth,
        use: "trunk",
      });
    return { hub, side, end, abscissa };
  });
  const ground = [-1, 1].map((side) => {
    const hub = add(0, side * along);
    const end = add(0, side * 1.5 * along);
    links.push({ from: hub, to: end, width: collectorWidth });
    for (const high of elevated) {
      // The collector has two lateral exits as well as its through lane.
      // Connect those to the actual local street lattice, not to scenery.
      // The lighter treatment serves only one frontage, but still has a
      // feeder each way. Phase that decision by a physical design input.
      const served = feeders === 4 || (feeders === 2 && side === (turn < 11.5 ? -1 : 1));
      if (served) {
        const x = across * 0.46;
        const service = add(high.side * x, side * along);
        const outer = add(high.side * (x + 16), side * along);
        links.push(
          { from: service, to: hub, width: collectorWidth },
          { from: service, to: outer, width: collectorWidth },
        );
        // Opposite arcs of equal chord have a common tangent at the
        // inflection. The midpoint is not a new exit or a direction change.
        // Turning back towards each street leaves space for its lane fan
        // without an extremely acute merge through the adjacent sidewalk.
        const inflection = add((high.side * (x + high.abscissa)) / 2, (side * along) / 2);
        const [from, to] =
          side === high.side ? ([service, high.end] as const) : ([high.end, service] as const);
        const bend = high.side * side * (36 + turn);
        links.push(
          { from, to: inflection, width: slipWidth, use: "ramp", bend: -bend },
          { from: inflection, to, width: slipWidth, use: "ramp", bend },
        );
      } else {
        links.push({
          from: hub,
          to: add(high.side * 0.5 * across, side * along),
          width: collectorWidth,
        });
      }
      // Alternate climbing and descending links about the crossing. At
      // either end of either through road a driver has one on-ramp and
      // one off-ramp, not four ascents and no way down. Reversing both
      // traversal and signed curvature in the opposite quadrants leaves
      // the same sweep magnitude and sign in each driver's local frame.
      const enter = side === high.side;
      links.push({
        from: enter ? hub : high.hub,
        to: enter ? high.hub : hub,
        width: slipWidth,
        use: "ramp",
        bend: turn,
        deck: pier,
      });
    }
    return hub;
  });
  const [a, b] = elevated;
  const [c, d] = ground;
  if (!a || !b || c === undefined || d === undefined) throw new Error("Incomplete crossing");
  links.push(
    {
      from: a.hub,
      to: b.hub,
      width: trunkWidth,
      use: "trunk",
      deck: { ...pier, piers: 2, beam: 0.75 },
    },
    { from: c, to: d, width: collectorWidth },
  );
  return { nodes, links, clearance: 4.5 };
}
