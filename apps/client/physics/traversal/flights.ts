import { parseDurableId } from "@scenurgy/contracts";
import type { DurableId, Vec3 } from "@scenurgy/contracts";
import type { PhysicalStamp, createSolidRayQuery } from "../physical-ray";
import { groundUnder, traversalLimit } from "./support";
import type { GroundPose, TraversalHold, TraversalProfile } from "./support";

/** A trusted host registers *measured* connected surfaces, not arbitrary
 * destinations. First is the first riser's centre at the lower floor, in
 * frame metres. One going before that edge must be unobstructed floor.
 * The final tread includes the upper landing. Only straight flights with
 * uniform risers and continuous, opaque, independently bound treads fit. */
export interface StairFlight {
  readonly frame: DurableId;
  readonly lower: DurableId;
  readonly stair: DurableId;
  readonly first: Vec3;
  readonly axis: "x" | "z";
  readonly direction: -1 | 1;
  readonly count: number;
  readonly rise: number;
  readonly going: number;
  readonly width: number;
}

type Ray = ReturnType<typeof createSolidRayQuery>;
type Cast = (stamp: PhysicalStamp, a: Vec3, b: Vec3) => TraversalHold | undefined;
type Held = TraversalHold | { readonly kind: "Idle" };
interface Match {
  flight: StairFlight;
  side: number;
  along: number;
  level: number;
  sign: number;
  effort: number;
}

/** Snapshot a bounded list before querying native bodies. An ambiguous owner,
 * impractical flight or query longer than the existing lease cannot be used. */
function capture(rows: readonly StairFlight[], p: TraversalProfile) {
  const limit = traversalLimit(p);
  const owners = new Set<DurableId>();
  let total = 0;
  if (rows.length > 8) throw RangeError("Stair flight budget exceeded");
  return rows.map((f) => {
    const { rise, going, width, count } = f;
    const coordinates: readonly number[] = f.first;
    if (
      coordinates.length !== 3 ||
      ![...f.first, rise, going, width].every(Number.isFinite) ||
      !Number.isSafeInteger(count) ||
      count < 1 ||
      count > 32 ||
      (total += count) > 64 ||
      !["x", "z"].includes(f.axis) ||
      ![-1, 1].includes(f.direction) ||
      rise < 0.05 ||
      rise > 0.2 ||
      going < 0.2 ||
      going > 0.4 ||
      width <= 2 * p.radius ||
      width > 16 ||
      going + p.stepMetres + 0.005 > limit ||
      rise > p.groundSearchMetres ||
      f.lower === f.stair ||
      owners.has(f.stair)
    )
      throw RangeError("Invalid measured stair flight");
    for (const id of [f.lower, f.stair, f.frame]) parseDurableId(id, "/physics/traversal/stair");
    owners.add(f.stair);
    return { ...f, first: [...f.first] as Vec3 };
  });
}

/** A fixed inset inside each leading edge avoids selecting the adjacent
 * vertical face on a Float32 seam. It buys no physical clearance: real
 * casts must still clear the next nosing from that exact stance. */
const inset = 0.003;
const station = (f: StairFlight, level: number) => (level - 1) * f.going + inset;
const point = (f: StairFlight, along: number, y: number, side: number): Vec3 =>
  f.axis === "x"
    ? [f.first[0] + f.direction * along, y, f.first[2] + side]
    : [f.first[0] + side, y, f.first[2] + f.direction * along];

/** @param rows - Host-confirmed straight flights, no renderer or input authority.
 * @param p - Existing actor and precision budget. @param ray - One live native lease.
 * @param cast - The ordinary controller's full-volume, start-overlap-aware cast.
 * @returns Opt-in foot placements. Admission and actual motion both use current
 * attributed support, never a ramp, cached passability, or an endpoint reset. */
export function measuredFlights(
  rows: readonly StairFlight[],
  p: TraversalProfile,
  ray: Ray,
  cast: Cast,
) {
  const flights = capture(rows, p),
    stand = p.height / 2 + p.skinMetres,
    error = 2 * p.endpointError + 1e-6;
  let credit:
    | { flight: StairFlight; pose: GroundPose; sign: number; metres: number; tick: number }
    | undefined;

  /** Verify centre and both flanks on the intended owner at its exact height.
   * The unmodified nominal probe height must be retained for the next tick. */
  function support(
    stamp: PhysicalStamp,
    f: StairFlight,
    level: number,
    along: number,
    side: number,
  ) {
    const y = f.first[1] + level * f.rise + stand;
    const owner = level ? f.stair : f.lower;
    let centre: GroundPose | undefined;
    for (const at of [side, side - p.radius, side + p.radius]) {
      const found = groundUnder(ray, stamp, point(f, along, y, at), p);
      if ("kind" in found) return found;
      if (found.support !== owner || Math.abs(found.centre[1] - y) > error)
        return { kind: "Blocked", reason: "transition", owner: found.support } as const;
      centre ??= found;
    }
    if (!centre) throw Error("Missing measured stair support");
    return { pose: centre, probeY: y };
  }
  function swing(stamp: PhysicalStamp, from: Vec3, to: Vec3) {
    // Ascent: lift, then swing. Descent reverses those exact two segments.
    const across = to[1] > from[1] ? from : to;
    const raised: Vec3 = [across[0], Math.max(from[1], to[1]), across[2]];
    return cast(stamp, from, raised) ?? cast(stamp, raised, to);
  }
  function match(pose: GroundPose, dx: number, dz: number): Match | undefined {
    for (const flight of flights) {
      const f = flight;
      const u = f.axis === "x" ? 0 : 2,
        v = f.axis === "x" ? 2 : 0;
      const signed = f.direction * (u === 0 ? dx : dz),
        sign = Math.sign(signed);
      if (Math.abs(signed) < 0.9 * Math.hypot(dx, dz)) continue;
      const along = f.direction * (pose.centre[u] - f.first[u]),
        side = pose.centre[v] - f.first[v];
      const h = pose.centre[1] - f.first[1] - stand,
        level = Math.round(h / f.rise);
      if (
        level < 0 ||
        level > f.count ||
        level + sign < 0 ||
        level + sign > f.count ||
        pose.support !== (level ? f.stair : f.lower) ||
        Math.abs(h - level * f.rise) > error ||
        Math.abs(side) + p.radius >= f.width / 2
      )
        continue;
      const distance = along - station(f, level);
      // Entry from below and reverse entry from the upper landing need a
      // one-tick capture band. Other treads use the planted leading edge.
      if (
        distance < (level === 0 ? -p.stepMetres : -inset) - error ||
        distance > (level === f.count ? p.stepMetres : 0.02) + error
      )
        continue;
      return { flight, side, along, level, sign, effort: Math.abs(signed) };
    }
    return;
  }

  return {
    /** Only a successful two-way rehearsal in this same contact scene
     * allows the initial pose to advertise the optional stair capability. */
    check(stamp: PhysicalStamp): TraversalHold | undefined {
      credit = undefined;
      for (const f of flights) {
        if (f.frame !== stamp.frame) return { kind: "Incomplete", reason: "stale" };
        let last = support(stamp, f, 0, station(f, 0), 0);
        if ("kind" in last) return last;
        for (let i = 1; i <= f.count; i++) {
          const x = station(f, i);
          const next = support(stamp, f, i, x, 0);
          if ("kind" in next) return next;
          // Missing middle or back support is not a valid leading sliver.
          for (const distance of [f.going / 2, f.going - 2 * inset]) {
            const sample = support(stamp, f, i, x + distance, 0);
            if ("kind" in sample) return sample;
          }
          const failure =
            swing(stamp, last.pose.centre, next.pose.centre) ??
            swing(stamp, next.pose.centre, last.pose.centre);
          if (failure) return failure;
          last = next;
        }
      }
      return;
    },
    /** Charge the complete lift + swing distance to consecutive directional
     * input ticks. No airborne partial step can become a saved GroundPose.
     * A denied or interrupted stride cannot bank speed for another move. */
    move(
      stamp: PhysicalStamp,
      pose: GroundPose,
      dx: number,
      dz: number,
    ): Held | { pose: GroundPose; probeY: number } | undefined {
      const last = credit;
      credit = undefined;
      const m = match(pose, dx, dz);
      if (!m) return;
      const { flight: f, side, along, level, sign } = m,
        goal = level + sign;
      const target = station(f, goal);
      const effort =
        m.effort +
        (last &&
        last.flight === f &&
        last.pose === pose &&
        last.sign === sign &&
        stamp.tick === last.tick + 1
          ? last.metres
          : 0);
      if (effort < Math.abs(target - along) + f.rise) {
        credit = { flight: f, pose, sign, metres: effort, tick: stamp.tick };
        return { kind: "Idle" };
      }
      const start = support(stamp, f, level, along, side);
      if ("kind" in start) return start;
      const next = support(stamp, f, goal, target, side);
      if ("kind" in next) return next;
      return swing(stamp, pose.centre, next.pose.centre) ?? next;
    },
  };
}
