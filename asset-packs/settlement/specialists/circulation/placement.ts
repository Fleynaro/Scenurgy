import { negotiateSpecialists } from "@scenurgy/generation";
import type { GenerationUnresolved, SpecialistMethod } from "@scenurgy/generation";
import { searchPlacements } from "@scenurgy/spatial-solver";
import type { LocalId } from "@scenurgy/contracts";
import { measurePassageSurface } from "../access/geometry/passage-surface";
import { identity } from "./binding";
import { neighbors, overlap, type MeasuredInventory } from "./inventory";
import { joinPorts, measuredJoin } from "./joins";
import { refusals, type Demand, type Edge, type Offer, type Plan } from "./demand";
import { activeExits, measureLevelTransfers } from "./transfers";
import { fitsUpper } from "./upper-walk";
import { fitsCut } from "./rock-walk";
import { measuredPortOffset } from "./parts";
import type { PartPose, PartReadback, PlanarPort, SourcePort } from "./parts";
import { partDependencies, readPartDependencies } from "./prerequisites";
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
  readonly dz: number;
}
interface Group {
  readonly members: readonly Member[];
  readonly edges: readonly Edge[];
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}
/** Propagate directed port equalities through each connected component. Its remaining
 * degrees of freedom are a common X/Z translation in this axis-aligned physical installation.
 * A cycle with inconsistent length is excluded without generating a single triangle. */
function groups(
  plan: Pick<Plan, "demands" | "edges">,
  rows: readonly Offer[],
): Group[] | undefined {
  const offsets = new Map<LocalId, { other: LocalId; dx: number; dz: number }[]>();
  const offers = new Map(rows.map((o) => [o.role, o]));
  const links = new Map(plan.demands.map((d) => [d.role, d]));
  const occupiedPorts = new Set<string>();
  for (const edge of plan.edges) {
    const a = offers.get(edge.from),
      b = offers.get(edge.to);
    if (!a || !b) return;
    const [left, right] = joinPorts[edge.kind],
      u = measuredPortOffset(a.link.ports(a.size)[left]),
      v = measuredPortOffset(b.link.ports(b.size)[right]);
    if (u === undefined || v === undefined) return;
    // One mount/landing on this physical owner has capacity one. Reject an already
    // over-subscribed graph before measuring the same impossible join at every translation.
    for (const port of [edge.from + "/" + left, edge.to + "/" + right]) {
      if (occupiedPorts.has(port)) return;
      occupiedPorts.add(port);
    }
    for (const [from, other, dx, dz] of [
      [edge.from, edge.to, u.x - v.x, u.z - v.z],
      [edge.to, edge.from, v.x - u.x, v.z - u.z],
    ] as const) {
      const children = offsets.get(from) ?? [];
      children.push({ other, dx, dz });
      offsets.set(from, children);
    }
  }
  const visited = new Map<LocalId, PlanarPort>(),
    result: Group[] = [];
  for (const root of rows) {
    if (visited.has(root.role)) continue;
    const stack = [root.role],
      members: Member[] = [];
    visited.set(root.role, { x: 0, z: 0 });
    let minX = -Infinity,
      maxX = Infinity,
      minZ = -Infinity,
      maxZ = Infinity;
    while (stack.length) {
      const role = stack.pop();
      if (!role) continue;
      const offer = offers.get(role),
        demand = links.get(role),
        delta = visited.get(role);
      if (!offer || !demand || !delta) return;
      const { x: dx, z: dz } = delta;
      members.push({ offer, demand, dx, dz });
      const b = offer.link.envelope(delta, offer.size);
      minX = Math.max(minX, demand.bounds.min[0] * 1000 - b.minXmm);
      maxX = Math.min(maxX, demand.bounds.max[0] * 1000 - b.maxXmm);
      minZ = Math.max(minZ, demand.bounds.min[2] * 1000 - b.minZmm);
      maxZ = Math.min(maxZ, demand.bounds.max[2] * 1000 - b.maxZmm);
      if (offer.fixed) {
        minX = Math.max(minX, offer.fixed.x - dx);
        maxX = Math.min(maxX, offer.fixed.x - dx);
        minZ = Math.max(minZ, offer.fixed.z - dz);
        maxZ = Math.min(maxZ, offer.fixed.z - dz);
      }
      if (demand.point) {
        const x = demand.point[0] * 1000 - dx,
          z = demand.point[2] * 1000 - dz;
        minX = Math.max(minX, x);
        maxX = Math.min(maxX, x);
        minZ = Math.max(minZ, z);
        maxZ = Math.min(maxZ, z);
      }
      for (const neighbor of offsets.get(role) ?? []) {
        const value = { x: dx + neighbor.dx, z: dz + neighbor.dz },
          prev = visited.get(neighbor.other);
        if (prev) {
          if (prev.x !== value.x || prev.z !== value.z) return;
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
export function fits(
  d: Demand,
  p: PartReadback,
  at: PartPose,
  survey: ConstructionSurvey,
  signal: AbortSignal,
  offer: Offer,
): boolean {
  if (p.frame !== survey.grid.frame) return false;
  const interfaces = offer.link.interfaces;
  if (
    (interfaces.includes("circulation:Run") && !p.run) ||
    (interfaces.includes("circulation:Parcel") && !p.parcel) ||
    (interfaces.includes("circulation:Shelter") && (!p.pose || !p.aperture || !p.mesh)) ||
    (interfaces.includes("circulation:Ascent") && !p.mesh)
  )
    return false;
  const run = p.run;
  const upper = offer.link.upperExitOffsetMm;
  if (
    upper !== p.upperExitOffsetMm ||
    (upper !== undefined && !fitsUpper(p, at, upper, survey, signal))
  )
    return false;
  if (offer.link.terrainRiseMm !== undefined) {
    // A cut is not pavement. Recover the trusted terrain grant afresh and
    // decode its full closed boundary; do not accept an offered profile.
    if (!fitsCut(p, at, offer.size, offer.link.terrainRiseMm, survey, signal)) return false;
  } else if (run) {
    if (run.cut) return false;
    // Independently inspect both actual triangle streams, mapped supports, water and headroom.
    // An external supplier's declaration and its optimistic boolean cannot certify its strip.
    const proof = run.proof;
    if (
      !p.mesh ||
      !proof ||
      run.end - run.start !== offer.size.length ||
      run.width !== offer.size.width ||
      run.start !== at.x ||
      run.z !== at.z ||
      run.width !== proof.clearWidthMm ||
      p.floor !== proof.floorMm ||
      proof.startXmm !== run.start ||
      proof.endXmm !== run.end ||
      proof.centerZmm !== run.z ||
      proof.footprint.minXmm !== p.footprint.minXmm ||
      proof.footprint.maxXmm !== p.footprint.maxXmm ||
      proof.footprint.minZmm !== p.footprint.minZmm ||
      proof.footprint.maxZmm !== p.footprint.maxZmm ||
      proof.minYmm !== p.bottom ||
      proof.maxYmm !== p.top
    )
      return false;
    const actual = measurePassageSurface(
      {
        frame: p.frame,
        startXmm: run.start,
        endXmm: run.end,
        centerZmm: run.z,
        minWidthMm: run.width,
      },
      survey.access,
      proof,
      p.mesh,
      signal,
    );
    if (typeof actual !== "object" || actual.crossesWater !== run.crossesWater) return false;
  }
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

/** A component of touching parts has one independently measured job per selected role.
 * Mounts declare the enclosure they read, and joins declare the two participating owners.
 * Shared capacity prevents two callers spending the same opening.
 * @param group - Assigned parts and directed joins in one connected component.
 * @param x - Candidate X coordinate in survey millimetres.
 * @param z - Candidate Z coordinate in survey millimetres.
 * @param survey - Measured frame and protected land used for all parts.
 * @param signal - Lifetime of the placement attempt.
 * @param observe - Optional scoped measurement diagnostics.
 * @param previous - Placements of earlier components that occupy this survey.
 * @param inventory - Committed owners and obstacles that candidates must respect.
 * @param dependencies - Source ports resolved against this branch's directed joins.
 * @returns Independently joined parts or the bounded refusal for this translation. */
function construct(
  group: Group,
  x: number,
  z: number,
  survey: ConstructionSurvey,
  signal: AbortSignal,
  observe: SurveyObserver | undefined,
  previous: readonly Placed[],
  inventory: MeasuredInventory,
  dependencies: ReadonlyMap<LocalId, ReadonlyMap<SourcePort, LocalId>>,
): readonly Placed[] | GenerationUnresolved {
  const jobs = new Map<string, SpecialistMethod<Value>>();
  const roleKey = (role: string) => "part/" + role;
  for (const { offer, demand, dx, dz } of group.members) {
    const mounted = group.edges.find(
      (e) => e.from === offer.role && e.kind === "circulation:ascentIn",
    );
    const at = { x: x + dx, z: z + dz, ...(mounted && { mounted: true }) };
    // Builders in this installation guarantee exact Float32 positions at 125 mm anchors.
    // A non-representable hard pin remains unsatisfied; never snap a requested pose.
    if (at.x % 125 || at.z % 125) return refusals("RejectedAssignment");
    const b = offer.link.envelope(at, offer.size);
    if (inventory.obstacles.some((w) => overlap(w, b))) return refusals("RejectedAssignment");
    if (survey.grid.protected.some((w) => gapSquared(b, w) < demand.setback * demand.setback))
      return refusals("RejectedAssignment");
    if (
      demand.uses.includes("circulation:crossesWater") &&
      !survey.grid.protected.some((w) => gapSquared(b, w) === 0)
    )
      return refusals("RejectedAssignment");
    const ports = dependencies.get(offer.role);
    const reads = ports && [...ports.values()].map(roleKey);
    jobs.set(roleKey(offer.role), {
      id: offer.provider,
      cost: offer.cost,
      ...(reads && { reads }),
      propose(inputs) {
        const evidence =
          ports &&
          readPartDependencies(
            ports,
            (key) => {
              const witness = inputs.get(roleKey(key));
              return witness?.kind === "Part" ? witness.placed.physical : undefined;
            },
            signal,
          );
        if (evidence && "kind" in evidence) return evidence;
        const physical = offer.fixed
          ? inventory.parts.find((p) => identity(p.offer) === identity(offer))?.physical
          : offer.link.measure(at, offer.size, survey, signal, observe, evidence);
        return physical
          ? { kind: "Produced", value: { kind: "Part", placed: { offer, at, physical } } }
          : refusals("SearchExhausted");
      },
      verify: (value) =>
        value.kind === "Part" && fits(demand, value.placed.physical, at, survey, signal, offer)
          ? true
          : refusals("RejectedAssignment"),
    });
  }
  for (const [i, e] of group.edges.entries()) {
    const keys = [roleKey(e.from), roleKey(e.to)];
    const method: SpecialistMethod<Value> = {
      id: e.kind,
      cost: 0,
      reads: keys,
      propose() {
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
      const accepted = [...inventory.parts, ...previous];
      for (const v of solution.values.values()) {
        if (v.kind !== "Part") continue;
        const p = v.placed;
        // A surveyed parcel is an area of ground: a pavement or building may occupy it.
        // Unrelated solids need disjoint projections; a proved flush or interior join is local.
        if (inventory.obstacles.some((b) => overlap(b, p.physical.footprint)))
          return refusals("RejectedAssignment");
        for (const peer of accepted)
          if (
            identity(p.offer) !== identity(peer.offer) &&
            !!p.physical.parcel === !!peer.physical.parcel &&
            overlap(p.physical.footprint, peer.physical.footprint) &&
            !neighbors(inventory.edges, identity(p.offer), identity(peer.offer)) &&
            !group.edges.some((e) => {
              const a = group.members.find((m) => m.offer.role === e.from),
                b = group.members.find((m) => m.offer.role === e.to);
              return (
                a &&
                b &&
                ((identity(a.offer) === identity(p.offer) &&
                  identity(b.offer) === identity(peer.offer)) ||
                  (identity(a.offer) === identity(peer.offer) &&
                    identity(b.offer) === identity(p.offer)))
              );
            })
          )
            return refusals("RejectedAssignment");
        accepted.push(p);
      }
      return true;
    },
  });
  if (solved.kind !== "Witness") return solved;
  return [...solved.value.values.values()].flatMap((v) => (v.kind === "Part" ? [v.placed] : []));
}

/** Produce up to 33 samples along an axis. Exact pins are kept even between survey steps.
 * Centre-first enumeration avoids a bias to a particular bank or named landmark. */
function axis(min: number, max: number, step: number, offsets: readonly number[] = [0]): number[] {
  if (min === max) return [min];
  const values = new Set<number>();
  // Each connected member may align to the terrain grid. Changing a request-local name
  // may change the root datum, but can never remove a physically identical translation.
  for (const offset of new Set(offsets.map((dx) => dx % step)))
    for (let i = Math.ceil((min + offset) / step) * step - offset; i <= max; i += step)
      values.add(i);
  return [...values].sort(
    (a, b) => Math.abs(2 * a - min - max) - Math.abs(2 * b - min - max) || a - b,
  );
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
  inventory: MeasuredInventory = { parts: [], obstacles: [], edges: [] },
) {
  // The post-commit frame must fit the same complete-inventory bound as the next
  // command and a cold reader. A sequence of small publications cannot bypass it.
  if (
    inventory.parts.length + inventory.obstacles.length + rows.filter((r) => !r.fixed).length >
    64
  )
    return { kind: "Unknown", reason: "BudgetExceeded", attempts: 0, backtracks: 0 } as const;
  const owners = new Map(rows.map((r) => [r.role, identity(r)]));
  const outlets = new Set(
    [...inventory.parts.map((p) => p.offer), ...rows]
      .filter((o) => o.link.upperExitOffsetMm !== undefined)
      .map(identity),
  );
  const topology = [...inventory.edges];
  // Port capacity survives between commands. A repeated observation of the same edge
  // spends no new capacity; a competing owner must obtain a different free port.
  for (const requested of plan.edges) {
    const from = owners.get(requested.from),
      to = owners.get(requested.to),
      [a, b] = joinPorts[requested.kind];
    if (!from || !to)
      return { kind: "Unknown", reason: "RejectedAssignment", attempts: 0, backtracks: 0 } as const;
    if (outlets.size) topology.push({ from, to, relation: requested.kind });
    const ports = new Set([from + "/" + a, to + "/" + b]);
    if (
      inventory.edges.some((e) => {
        if (e.from === from && e.to === to && e.relation === requested.kind) return false;
        const [u, v] = joinPorts[e.relation as Edge["kind"]];
        return ports.has(e.from + "/" + u) || ports.has(e.to + "/" + v);
      })
    )
      return { kind: "Unknown", reason: "RejectedAssignment", attempts: 0, backtracks: 0 } as const;
  }
  // Missing flight ownership is independent of translation. Reject it
  // once, before trying the bounded coordinate domain.
  const active = activeExits(outlets, topology);
  if (!active)
    return { kind: "Unknown", reason: "RejectedAssignment", attempts: 0, backtracks: 0 } as const;
  const components = groups(plan, rows);
  if (!components)
    return { kind: "Unknown", reason: "RejectedAssignment", attempts: 0, backtracks: 0 } as const;
  // A reused owner retains the dependencies indexed from its original birth.
  // A fresh owner cannot borrow an unrelated part or invent an unrequested join.
  const dependencies = new Map<LocalId, ReadonlyMap<SourcePort, LocalId>>();
  for (const row of rows) {
    if (row.fixed || !row.link.reads?.length) continue;
    const reads = partDependencies(
      row.link,
      plan.edges.filter((e) => e.from === row.role),
    );
    if (!reads)
      return { kind: "Unknown", reason: "IncompleteContext", attempts: 0, backtracks: 0 } as const;
    dependencies.set(row.role, reads);
  }
  const placed: Placed[] = [];
  let gap: "IncompleteContext" | "BudgetExceeded" | undefined;
  const result = searchPlacements<Group, PartPose, readonly Placed[]>({
    limit,
    signal,
    count: components.length,
    select: (depth) => components[depth],
    *candidates(g) {
      if (fixed) {
        const first = g.members[0],
          pose = first && fixed.find((p) => p.role === first.offer.role);
        if (!first || !pose) return;
        const x = pose.x - first.dx,
          z = pose.z - first.dz;
        if (
          !g.members.every((m) =>
            fixed.some((p) => p.role === m.offer.role && p.x === x + m.dx && p.z === z + m.dz),
          )
        )
          return;
        yield { x, z };
      } else {
        const step = survey.grid.spacingMm / 2,
          xs = axis(
            g.minX,
            g.maxX,
            step,
            g.members.map((m) => m.dx),
          ),
          zs = axis(
            g.minZ,
            g.maxZ,
            step,
            g.members.map((m) => m.dz),
          );
        for (const z of zs) for (const x of xs) yield { x, z };
      }
    },
    reserve(g, at) {
      const group = construct(
        g,
        at.x,
        at.z,
        survey,
        signal,
        observe,
        placed,
        inventory,
        dependencies,
      );
      if ("kind" in group) {
        // Keep prerequisite gaps distinct from having tried every sampled position.
        if (group.reason === "BudgetExceeded" || (group.reason === "IncompleteContext" && !gap))
          gap = group.reason;
        return;
      }
      const old = placed.length;
      placed.push(...group);
      return () => {
        placed.length = old;
      };
    },
    finish() {
      if (active.length) {
        const physical = new Map(
          [...inventory.parts, ...placed].map((p) => [identity(p.offer), p.physical]),
        );
        if (!measureLevelTransfers(active, physical, signal)) return;
      }
      return [...placed];
    },
  });
  return result.kind === "Unknown" && result.reason !== "BudgetExceeded" && gap
    ? { ...result, reason: gap }
    : result;
}
