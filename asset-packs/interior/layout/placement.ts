import { inside, overlaps, searchPlacements } from "@scenurgy/spatial-solver";
import { seatedUseSamples } from "./seated-use";
import type { FloorUsePort } from "./seated-use";
import {
  applyPose,
  rotateVector,
  validateAssetBounds,
  validateLocalPose,
} from "@scenurgy/asset-sdk";
import type { AssetBounds, LocalPose, ProviderControl } from "@scenurgy/asset-sdk";
import type { LocalId, PlanarBounds, Vec2 } from "@scenurgy/contracts";

/** A rectangle in one surveyed XZ floor frame, measured in metres. */
export type FloorRect = PlanarBounds;

/** One bound requirement. Unassigned items never acquire the nearest station by accident. */
export interface FloorItem {
  /** Stable private key within this placement attempt. */ readonly key: LocalId;
  /** Local conservative envelope including rear projections, colliders and every LOD. */
  readonly bounds: AssetBounds;
  /** Optional functional port offers for a seated-use pair, in the asset frame. */
  readonly ports?: readonly FloorUsePort[];
  /** Immutable pose of an already bound owner, in floor-frame metres. */
  readonly fixed?: LocalPose;
  /** An explicit use relation to another item. Local +Z is the functional front. */
  readonly use?: {
    /** Exact anchor key, independent of role names, distance and input order. */ readonly station: LocalId;
    /** Which side of the placed item faces the anchor. */ readonly facing: "toward" | "away";
    /** Empty strip on the side away from the anchor, in metres. */ readonly approach: number;
    /** Desired separation of parallel near edges in metres. */ readonly gap: number;
  };
}

/** Bounded planning domain. Missing protected-space coverage cannot mean a clear floor. */
export interface FloorLayout {
  /** Known flat, usable part of one floor. */ readonly floor: FloorRect;
  /** Door sweeps, traffic lanes, existing claims. Omit if the survey is incomplete. */
  readonly protected?: readonly FloorRect[];
  /** Subset in which every newly placed body and approach must fit. Fixed neighbors can lie outside it. */
  readonly placement?: FloorRect;
  /** Elevation of the support plane, metres. */ readonly height: number;
  /** Already resolved bindings, with local construction envelopes. */ readonly items: readonly FloorItem[];
  /** Seeded initial orientation as a quarter-turn count. */ readonly turn: number;
}

/** Complete placements or a bounded failure. A failed lattice search cannot prove impossibility. */
export type FloorResult =
  | { readonly kind: "Proposed"; readonly poses: ReadonlyMap<LocalId, LocalPose> }
  | {
      readonly kind: "Unknown";
      readonly reason: "IncompleteContext" | "BudgetExceeded" | "SearchExhausted" | "Unsupported";
    };

/** Occupied shape and any approach kept empty for the whole installation. */
interface Trial {
  readonly box: FloorRect;
  readonly pose: LocalPose;
  readonly access?: FloorRect;
}

const axes = [0, 1] as const;
const turns = [0, 1, 2, 3] as const;
/** Local +Z under right-handed quarter turns about Y. */
const directions: readonly Vec2[] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];

/** @param box - Observed or reserved area. @returns True for a finite positive metric rectangle. */
function valid(box: FloorRect): boolean {
  return axes.every(
    (i) =>
      box.min[i] < box.max[i] && Math.abs(box.min[i]) <= 16384 && Math.abs(box.max[i]) <= 16384,
  );
}

/**
 * Convert an envelope centre to the placement of the asset origin. A leaning back shifts
 * the centre away from local zero, so placing the origin at the centre would lose the gap.
 * @param item - Prepared local dimensions.
 * @param centre - XZ centre of the target envelope.
 * @param turn - Quarter turns about +Y.
 * @param height - Known top of the supporting floor.
 * @param outward - Unit outward normal of the station side, if assigned.
 * @returns Trial pose, footprint and optional approach strip in the same frame.
 */
function trial(item: FloorItem, centre: Vec2, turn: number, height: number, outward?: Vec2): Trial {
  const { min, max } = item.bounds;
  const [s, c] = directions[turn] ?? [0, 1];
  const ox = (max[0] + min[0]) / 2,
    oz = (max[2] + min[2]) / 2;
  const x = (max[0] - min[0]) / 2,
    z = (max[2] - min[2]) / 2;
  const dx = c === 0 ? z : x,
    dz = c === 0 ? x : z;
  const [cx, cz] = centre;
  const box: FloorRect = { min: [cx - dx, cz - dz], max: [cx + dx, cz + dz] };
  const angle = (turn * Math.PI) / 4;
  const pose: LocalPose = {
    position: [cx - c * ox - s * oz, height - min[1], cz + s * ox - c * oz],
    rotation: [0, Math.sin(angle), 0, Math.cos(angle)],
  };
  if (!outward || !item.use || item.use.approach === 0) return { box, pose };
  const distance = z + item.use.approach / 2;
  const ax = cx + outward[0] * distance,
    az = cz + outward[1] * distance;
  const hx = outward[0] === 0 ? x : item.use.approach / 2;
  const hz = outward[1] === 0 ? x : item.use.approach / 2;
  return { box, pose, access: { min: [ax - hx, az - hz], max: [ax + hx, az + hz] } };
}

/** @param item - Retained construction including its exact saved pose.
 * @param height - Surveyed support elevation. @returns Its footprint and outward approach.
 * The all-level box may be asymmetric around the asset origin, so rotate its local centre
 * before recovering the cardinal rectangle. Preserve the source quaternion byte-for-byte. */
function fixedTrial(item: FloorItem, height: number): Trial | undefined {
  if (!item.fixed) return;
  const pose = item.fixed;
  validateLocalPose(pose, "/item/fixed");
  const { min, max } = item.bounds;
  const [x, , z] = applyPose([(min[0] + max[0]) / 2, 0, (min[2] + max[2]) / 2], pose);
  const forward = rotateVector([0, 0, 1], pose.rotation);
  const yaw = directions.findIndex(
    ([dx, dz]) => Math.abs(dx - forward[0]) < 1e-12 && Math.abs(dz - forward[2]) < 1e-12,
  );
  if (yaw < 0 || Math.abs(pose.position[1] + min[1] - height) > 1e-8) return;
  const front = directions[yaw];
  if (!front) return;
  const sign = item.use?.facing === "toward" ? -1 : 1;
  return { ...trial(item, [x, z], yaw, height, [front[0] * sign, front[1] * sign]), pose };
}

/** @param member - Fixed dependent whose front constrains the station.
 * @returns Axis index in XZ and signed direction towards its exact station. */
function towardStation(member: FloorItem) {
  if (!member.fixed || !member.use) throw Error("Expected fixed use");
  const forward = rotateVector(
    [0, 0, member.use.facing === "toward" ? 1 : -1],
    member.fixed.rotation,
  );
  const normal = Math.abs(forward[0]) > 0.5 ? 0 : 1;
  return {
    normal,
    tangent: normal === 0 ? (1 as const) : (0 as const),
    sign: (normal === 0 ? forward[0] : forward[2]) > 0 ? 1 : -1,
  } as const;
}

/** @param item - Fixed member with a directed use.
 * @param body - Its measured planning envelope. @param station - Placement currently assigned
 * to its required station. @returns Whether the actual edges align, allowing quaternion roundoff. */
function joinsFixed(item: FloorItem, body: FloorRect, station: FloorRect) {
  if (!item.use) return false;
  const { normal, tangent, sign } = towardStation(item);
  const gap =
    sign > 0 ? station.min[normal] - body.max[normal] : body.min[normal] - station.max[normal];
  return (
    Math.abs(gap - item.use.gap) < 1e-8 &&
    body.min[tangent] >= station.min[tangent] - 1e-8 &&
    body.max[tangent] <= station.max[tangent] + 1e-8
  );
}

/**
 * @param item - Role whose anchor, if any, has already been placed.
 * @param plan - Host-bounded support domain.
 * @param anchor - Exact station, never a sibling or nearest candidate.
 * @returns Lazy, centre-first lattice for free objects or edge slots for assigned objects.
 */
function* choices(item: FloorItem, plan: FloorLayout, anchor?: Trial): Generator<Trial> {
  const { height, turn } = plan;
  const floor = plan.placement ?? plan.floor;
  if (item.fixed) {
    const held = fixedTrial(item, height);
    if (held && (!item.use || (anchor && joinsFixed(item, held.box, anchor.box)))) yield held;
    return;
  }
  if (item.use && anchor) {
    const width = item.bounds.max[0] - item.bounds.min[0];
    const depth = item.bounds.max[2] - item.bounds.min[2];
    const { min, max } = anchor.box;
    // Distribute rows symmetrically, starting on opposite sides before trying the ends.
    // The centred singleton alternative matters when an obstacle blocks both outer slots.
    for (const offset of [0, 2, 1, 3]) {
      const side = (turn + offset) % 4;
      const normal = directions[side];
      if (!normal) throw Error("Missing side");
      const tangent = side % 2 === 0 ? 0 : 1;
      const extent = max[tangent] - min[tangent];
      const count = Math.min(16, Math.floor(extent / (width + 0.04)));
      if (extent < width) continue;
      const yaw = (side + (item.use.facing === "toward" ? 2 : 0)) % 4;
      const reach = item.use.gap + depth / 2;
      for (let i = 0; i <= count; i++) {
        const along = i === count ? 0 : extent * ((i + 0.5) / count - 0.5);
        if (i === count && count % 2 === 1) continue;
        yield trial(
          item,
          [
            (min[0] + max[0]) / 2 + normal[0] * ((max[0] - min[0]) / 2 + reach) + normal[1] * along,
            (min[1] + max[1]) / 2 + normal[1] * ((max[1] - min[1]) / 2 + reach) - normal[0] * along,
          ],
          yaw,
          height,
          normal,
        );
      }
    }
    return;
  }
  // A stationary seat can constrain a newly requested workstation as well. Solve the same
  // edge-gap equation in reverse: the anchor's near face sits one gap beyond the seat's front.
  // The tangent interval covers all centre positions that contain the seat's whole edge.
  const child = plan.items.find((other) => other.fixed && other.use?.station === item.key);
  if (child?.use) {
    const held = fixedTrial(child, height);
    if (!held) return;
    const { normal, tangent, sign } = towardStation(child);
    for (const offset of turns) {
      const yaw = (turn + offset) % 4;
      const box = trial(item, [0, 0], yaw, height).box;
      const half = (box.max[normal] - box.min[normal]) / 2;
      const reach = child.use.gap + half;
      const coordinate = sign > 0 ? held.box.max[normal] + reach : held.box.min[normal] - reach;
      const low = held.box.max[tangent] - box.max[tangent],
        high = held.box.min[tangent] - box.min[tangent];
      if (low > high + 1e-10) continue;
      for (const along of new Set([(low + high) / 2, low, high])) {
        yield trial(item, normal === 0 ? [coordinate, along] : [along, coordinate], yaw, height);
      }
    }
    return;
  }
  // Chebyshev rings visit each of the 17×17 sample centres once. Never allocate a
  // grid proportional to the size of a region or include points outside the survey.
  for (let ring = 0; ring <= 8; ring++) {
    for (let x = -ring; x <= ring; x++)
      for (let z = -ring; z <= ring; z++) {
        if (Math.max(Math.abs(x), Math.abs(z)) !== ring) continue;
        const centre: Vec2 = [
          floor.min[0] + (floor.max[0] - floor.min[0]) * (0.5 + x / 18),
          floor.min[1] + (floor.max[1] - floor.min[1]) * (0.5 + z / 18),
        ];
        for (const yaw of turns) yield trial(item, centre, (turn + yaw) % 4, height);
      }
  }
}

/**
 * Stateless floor specialist for resolved, floor-supported objects. It proposes transforms
 * only. A different consumer must measure the actual emitted meshes before publication.
 */
export class FloorPlacement {
  /**
   * @param plan - Complete bounded observation and exact directed use requirements.
   * @param control - Worker cancellation and optional OpenTelemetry parent.
   * @param limit - Maximum number of proposed placements, cumulative across rollback.
   * @returns One joint proposal or an explicit unknown. Invalid trusted inputs throw.
   */
  public propose(plan: FloorLayout, control: ProviderControl, limit = 12000): FloorResult {
    let span: ReturnType<NonNullable<ProviderControl["observe"]>> | undefined;
    try {
      span = control.observe?.("interior.layout.search");
    } catch {
      /* Diagnostics are optional. */
    }
    let attempts = 0,
      backtracks = 0;
    let result: FloorResult | undefined;
    const solve = (): FloorResult => {
      control.signal.throwIfAborted();
      if (
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        limit > 100000 ||
        !valid(plan.floor) ||
        (plan.placement && (!valid(plan.placement) || !inside(plan.placement, plan.floor))) ||
        !Number.isFinite(plan.height) ||
        !Number.isInteger(plan.turn) ||
        plan.turn < 0 ||
        plan.turn > 3
      )
        throw RangeError("Invalid placement domain");
      const reserved = plan.protected;
      if (!reserved) return { kind: "Unknown", reason: "IncompleteContext" };
      if (plan.items.length > 32 || reserved.length > 64)
        return { kind: "Unknown", reason: "BudgetExceeded" };
      if (reserved.some((box) => !valid(box))) throw RangeError("Invalid exclusion");
      const keys = new Set<LocalId>();
      for (const item of plan.items) {
        validateAssetBounds(item.bounds, "/item/bounds");
        if (
          keys.has(item.key) ||
          [0, 1, 2].some((i) => (item.bounds.max[i] ?? 0) <= (item.bounds.min[i] ?? 0)) ||
          (item.use &&
            !(
              item.use.gap >= 0 &&
              item.use.gap <= 10 &&
              item.use.approach >= 0 &&
              item.use.approach <= 10
            ))
        )
          throw RangeError("Invalid placement operand");
        keys.add(item.key);
      }
      if (plan.items.some((i) => i.use && !keys.has(i.use.station)))
        return { kind: "Unknown", reason: "IncompleteContext" };
      const items = new Map(plan.items.map((item) => [item.key, item]));
      const chosen = new Map<LocalId, Trial>();
      // Order depends on the explicit dependency graph. Attached objects have far fewer
      // trials than floor roots. Keeping them adjacent in the search also detects a blocked
      // approach before enumerating unrelated roots. Cycles require another planner.
      const ordered: FloorItem[] = [];
      const pending = [...plan.items].sort(
        (a, b) =>
          Number(!!b.fixed) - Number(!!a.fixed) ||
          Number(!!b.use) - Number(!!a.use) ||
          (a.key < b.key ? -1 : a.key > b.key ? 1 : 0),
      );
      while (pending.length) {
        const next = pending.findIndex(
          (i) => !i.use || ordered.some((v) => v.key === i.use?.station),
        );
        if (next < 0) return { kind: "Unknown", reason: "Unsupported" };
        const [item] = pending.splice(next, 1);
        if (!item) throw Error("Placement dependency lost");
        ordered.push(item);
      }
      // Access strips can overlap one another (a shared aisle), but never solid stock,
      // door sweeps or the unknown region outside the floor.
      function clear(item: FloorItem, candidate: Trial): boolean {
        const { box, access } = candidate;
        const permitted = (!item.fixed && plan.placement) || plan.floor;
        if (!inside(box, permitted) || (access && !inside(access, permitted))) return false;
        for (const obstacle of reserved ?? [])
          if (overlaps(obstacle, box) || (access && overlaps(obstacle, access))) return false;
        for (const other of chosen.values()) {
          if (
            overlaps(other.box, box) ||
            (access && overlaps(other.box, access)) ||
            (other.access && overlaps(other.access, box))
          )
            return false;
        }
        return true;
      }
      const outcome = searchPlacements<FloorItem, Trial, ReadonlyMap<LocalId, LocalPose>>({
        count: ordered.length,
        limit,
        signal: control.signal,
        select: (index) => ordered[index],
        candidates: (item) => choices(item, plan, item.use && chosen.get(item.use.station)),
        reserve(item, candidate) {
          if (!clear(item, candidate)) return;
          if (item.use && item.ports) {
            const anchor = chosen.get(item.use.station),
              ports = items.get(item.use.station)?.ports;
            if (!anchor || !ports) return;
            if (
              typeof seatedUseSamples(
                { ports, pose: anchor.pose },
                { ports: item.ports, pose: candidate.pose },
              ) === "string"
            )
              return;
          }
          chosen.set(item.key, candidate);
          return () => {
            chosen.delete(item.key);
          };
        },
        finish: () => new Map([...chosen].map(([key, v]) => [key, v.pose])),
      });
      attempts = outcome.attempts;
      backtracks = outcome.backtracks;
      return outcome.kind === "Proposed"
        ? { kind: "Proposed", poses: outcome.value }
        : { kind: "Unknown", reason: outcome.reason };
    };
    try {
      result = solve();
      return result;
    } finally {
      try {
        span?.finish(
          control.signal.aborted ? "cancelled" : result ? "ok" : "error",
          result?.kind === "Unknown" ? result.reason : result?.kind,
          { "scenurgy.layout.trials": attempts, "scenurgy.layout.backtracks": backtracks },
        );
      } catch {
        /* No export failure can change the selected pose. */
      }
    }
  }
}
