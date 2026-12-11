import { negotiateSpecialists } from "@scenurgy/generation";
import type { SpecialistMethod } from "@scenurgy/generation";
import { searchPlacements } from "@scenurgy/spatial-solver";
import type { LocalId } from "@scenurgy/contracts";
import { joinPorts, measuredJoin } from "./joins";
import { refusals, type Demand, type Edge, type Offer, type Plan } from "./demand";
import type { PartPose, PartReadback } from "./parts";
import { gapSquared, type ConstructionSurvey, type SurveyObserver } from "./survey";

export interface Placed {
  readonly offer: Offer;
  readonly at: PartPose;
  readonly physical: PartReadback;
}
type Value = { readonly kind: "Part"; readonly placed: Placed } | { readonly kind: "Join" };
interface Member {
  readonly offer: Offer;
  readonly demand: Demand;
  readonly dx: number;
}
interface Group {
  readonly members: readonly Member[];
  readonly edges: readonly Edge[];
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}
const overlap = (a: PartReadback, b: PartReadback) =>
  a.footprint.minXmm < b.footprint.maxXmm &&
  b.footprint.minXmm < a.footprint.maxXmm &&
  a.footprint.minZmm < b.footprint.maxZmm &&
  b.footprint.minZmm < a.footprint.maxZmm;

/** Propagate directed port equalities through each connected component. Its remaining
 * degrees of freedom are a common X/Z translation in this axis-aligned physical installation.
 * A cycle with inconsistent length is excluded without generating a single triangle. */
function groups(
  plan: Pick<Plan, "demands" | "edges">,
  rows: readonly Offer[],
): Group[] | undefined {
  const offsets = new Map<LocalId, { other: LocalId; dx: number }[]>();
  const offers = new Map(rows.map((o) => [o.role, o]));
  const links = new Map(plan.demands.map((d) => [d.role, d]));
  const occupiedPorts = new Set<string>();
  for (const edge of plan.edges) {
    const a = offers.get(edge.from),
      b = offers.get(edge.to);
    if (!a || !b) return;
    const [left, right] = joinPorts[edge.kind],
      u = a.link.ports(a.size)[left],
      v = b.link.ports(b.size)[right];
    if (u === undefined || v === undefined) return;
    // One mount/landing on this physical owner has capacity one. Reject an already
    // over-subscribed graph before measuring the same impossible join at every translation.
    for (const port of [edge.from + "/" + left, edge.to + "/" + right]) {
      if (occupiedPorts.has(port)) return;
      occupiedPorts.add(port);
    }
    for (const [from, other, dx] of [
      [edge.from, edge.to, u - v],
      [edge.to, edge.from, v - u],
    ] as const) {
      const children = offsets.get(from) ?? [];
      children.push({ other, dx });
      offsets.set(from, children);
    }
  }
  const visited = new Map<LocalId, number>(),
    result: Group[] = [];
  for (const root of rows) {
    if (visited.has(root.role)) continue;
    const stack = [root.role],
      members: Member[] = [];
    visited.set(root.role, 0);
    let minX = -Infinity,
      maxX = Infinity,
      minZ = -Infinity,
      maxZ = Infinity;
    while (stack.length) {
      const role = stack.pop();
      if (!role) continue;
      const offer = offers.get(role),
        demand = links.get(role),
        dx = visited.get(role);
      if (!offer || !demand || dx === undefined) return;
      members.push({ offer, demand, dx });
      const b = offer.link.envelope({ x: dx, z: 0 }, offer.size);
      minX = Math.max(minX, demand.bounds.min[0] * 1000 - b.minXmm);
      maxX = Math.min(maxX, demand.bounds.max[0] * 1000 - b.maxXmm);
      minZ = Math.max(minZ, demand.bounds.min[2] * 1000 - b.minZmm);
      maxZ = Math.min(maxZ, demand.bounds.max[2] * 1000 - b.maxZmm);
      if (demand.point) {
        const x = demand.point[0] * 1000 - dx,
          z = demand.point[2] * 1000;
        minX = Math.max(minX, x);
        maxX = Math.min(maxX, x);
        minZ = Math.max(minZ, z);
        maxZ = Math.min(maxZ, z);
      }
      for (const neighbor of offsets.get(role) ?? []) {
        const value = dx + neighbor.dx,
          prev = visited.get(neighbor.other);
        if (prev !== undefined) {
          if (prev !== value) return;
          continue;
        }
        visited.set(neighbor.other, value);
        stack.push(neighbor.other);
      }
    }
    if (minX > maxX || minZ > maxZ) return;
    const edges = plan.edges.filter((e) => members.some((m) => m.offer.role === e.from));
    result.push({ members, edges, minX, maxX, minZ, maxZ });
  }
  return result.sort(
    (a, b) => (a.maxX - a.minX) * (a.maxZ - a.minZ) - (b.maxX - b.minX) * (b.maxZ - b.minZ),
  );
}

/** Actual measured bounds include roof margins and buried bearings. A vertex outside the
 * submitted 3-D extent or a minimum setback violated by the geometry rejects this exact pose. */
function fits(d: Demand, p: PartReadback, at: PartPose, survey: ConstructionSurvey): boolean {
  const b = p.footprint,
    { min, max } = d.bounds;
  if (
    b.minXmm < min[0] * 1000 ||
    b.maxXmm > max[0] * 1000 ||
    b.minZmm < min[2] * 1000 ||
    b.maxZmm > max[2] * 1000 ||
    p.bottom < min[1] * 1000 ||
    p.top > max[1] * 1000
  )
    return false;
  if (
    d.point &&
    (at.x !== d.point[0] * 1000 || at.z !== d.point[2] * 1000 || p.floor !== d.point[1] * 1000)
  )
    return false;
  if (d.uses.includes("circulation:crossesWater") && !p.run?.crossesWater) return false;
  for (const axis of ["length", "width"] as const) {
    const pin = d.size[axis];
    if (pin === undefined) continue;
    const actual = p.run
      ? axis === "length"
        ? p.run.end - p.run.start
        : p.run.width
      : p.parcel
        ? axis === "length"
          ? b.maxXmm - b.minXmm
          : b.maxZmm - b.minZmm
        : undefined;
    if (actual !== pin) return false;
  }
  return survey.grid.protected.every((w) => gapSquared(b, w) >= d.setback * d.setback);
}

/** A component of touching parts has one independently measured job per selected role. A
 * mount dynamically reads the assigned enclosure, and each join requests the two actual
 * owners' results. Shared port capacity prevents two callers spending the same opening.
 * Independent roles in different components still collide in the same horizontal survey. */
function construct(
  group: Group,
  x: number,
  z: number,
  survey: ConstructionSurvey,
  signal: AbortSignal,
  observe: SurveyObserver | undefined,
  previous: readonly Placed[],
): readonly Placed[] | undefined {
  const jobs = new Map<string, SpecialistMethod<Value>>();
  const roleKey = (role: string) => "part/" + role;
  const linked = (a: string, b: string) =>
    group.edges.some((e) => (e.from === a && e.to === b) || (e.to === a && e.from === b));
  for (const { offer, demand, dx } of group.members) {
    const mounted = group.edges.find(
      (e) => e.from === offer.role && e.kind === "circulation:ascentIn",
    );
    const at = { x: x + dx, z, ...(mounted && { mounted: true }) };
    // Builders in this installation guarantee exact Float32 positions at 125 mm anchors.
    // A non-representable hard pin remains unsatisfied; never snap a requested pose.
    if (at.x % 125 || at.z % 125) return;
    const b = offer.link.envelope(at, offer.size);
    if (survey.grid.protected.some((w) => gapSquared(b, w) < demand.setback * demand.setback))
      return;
    if (
      demand.uses.includes("circulation:crossesWater") &&
      !survey.grid.protected.some((w) => gapSquared(b, w) === 0)
    )
      return;
    jobs.set(roleKey(offer.role), {
      id: offer.provider,
      cost: offer.cost,
      propose(inputs) {
        if (mounted && !inputs.has(roleKey(mounted.to)))
          return { kind: "Needs", reads: [roleKey(mounted.to)] };
        const physical = offer.link.measure(at, offer.size, survey, signal, observe);
        return physical
          ? { kind: "Produced", value: { kind: "Part", placed: { offer, at, physical } } }
          : refusals("SearchExhausted");
      },
      verify: (value) =>
        value.kind === "Part" && fits(demand, value.placed.physical, at, survey)
          ? true
          : refusals("RejectedAssignment"),
    });
  }
  for (const [i, e] of group.edges.entries()) {
    const keys = [roleKey(e.from), roleKey(e.to)];
    const method: SpecialistMethod<Value> = {
      id: e.kind,
      cost: 0,
      propose(inputs) {
        if (keys.some((k) => !inputs.has(k))) return { kind: "Needs", reads: keys };
        const [left, right] = joinPorts[e.kind];
        return {
          kind: "Produced",
          value: { kind: "Join" },
          claims: [
            { key: e.from + "/" + left, units: 1 },
            { key: e.to + "/" + right, units: 1 },
          ],
        };
      },
      verify(_value, inputs) {
        const from = inputs.get(roleKey(e.from)),
          to = inputs.get(roleKey(e.to));
        return from?.kind === "Part" &&
          to?.kind === "Part" &&
          measuredJoin(e.kind, from.placed.physical, to.placed.physical, signal)
          ? true
          : refusals("RejectedAssignment");
      },
    };
    jobs.set("join/" + String(i), method);
  }
  const solved = negotiateSpecialists<Value>({
    goals: [...jobs.keys()],
    methods(key) {
      const m = jobs.get(key);
      return m ? [m] : [];
    },
    available: () => 1,
    maxWork: 2048,
    signal,
    check(solution) {
      const accepted = [...previous];
      for (const v of solution.values.values()) {
        if (v.kind !== "Part") continue;
        const p = v.placed;
        // A surveyed parcel is an area of ground: a pavement or building may occupy it.
        // Unrelated solids need disjoint projections; a proved flush or interior join is local.
        for (const peer of accepted)
          if (
            !!p.physical.parcel === !!peer.physical.parcel &&
            overlap(p.physical, peer.physical) &&
            !linked(p.offer.role, peer.offer.role)
          )
            return refusals("RejectedAssignment");
        accepted.push(p);
      }
      return true;
    },
  });
  if (solved.kind !== "Witness") return;
  return [...solved.value.values.values()].flatMap((v) => (v.kind === "Part" ? [v.placed] : []));
}

/** Produce up to 33 samples along an axis. Exact pins are kept even between survey steps.
 * Centre-first enumeration avoids a bias to a particular bank or named landmark. */
function axis(min: number, max: number, step: number): number[] {
  if (min === max) return [min];
  const values: number[] = [];
  for (let i = Math.ceil(min / step) * step; i <= max; i += step) values.push(i);
  return values.sort((a, b) => Math.abs(2 * a - min - max) - Math.abs(2 * b - min - max) || a - b);
}
export interface PlacementRecord {
  readonly role: LocalId;
  readonly x: number;
  readonly z: number;
}
/** @param fixed - Historical/verifier poses. With them there is precisely one physical trial
 * for each connected component and no search for substitute locations or providers.
 * @returns All role-owned geometry and measured joins or the shared solver's bounded refusal. */
export function placeConstruction(
  plan: Pick<Plan, "demands" | "edges">,
  rows: readonly Offer[],
  survey: ConstructionSurvey,
  signal: AbortSignal,
  limit: number,
  observe?: SurveyObserver,
  fixed?: readonly PlacementRecord[],
) {
  const components = groups(plan, rows);
  if (!components)
    return { kind: "Unknown", reason: "RejectedAssignment", attempts: 0, backtracks: 0 } as const;
  const placed: Placed[] = [];
  return searchPlacements<Group, PartPose, readonly Placed[]>({
    limit,
    signal,
    count: components.length,
    select: (depth) => components[depth],
    *candidates(g) {
      if (fixed) {
        const first = g.members[0],
          pose = first && fixed.find((p) => p.role === first.offer.role);
        if (!first || !pose) return;
        const x = pose.x - first.dx;
        if (
          !g.members.every((m) =>
            fixed.some((p) => p.role === m.offer.role && p.x === x + m.dx && p.z === pose.z),
          )
        )
          return;
        yield { x, z: pose.z };
      } else {
        const step = survey.grid.spacingMm / 2,
          xs = axis(g.minX, g.maxX, step),
          zs = axis(g.minZ, g.maxZ, step);
        for (const z of zs) for (const x of xs) yield { x, z };
      }
    },
    reserve(g, at) {
      const group = construct(g, at.x, at.z, survey, signal, observe, placed);
      if (!group) return;
      const old = placed.length;
      placed.push(...group);
      return () => {
        placed.length = old;
      };
    },
    finish: () => [...placed],
  });
}
