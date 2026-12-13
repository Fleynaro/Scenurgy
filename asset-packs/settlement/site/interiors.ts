import { freezeData } from "@scenurgy/contracts";
import {
  stockExtents,
  type SiteStockRegistry,
  type StockObservation,
} from "../builders/site/stock";
import type { SiteBounds, SiteDetail } from "../builders/site/stream";
import { sitePose } from "./contact";
import { hasFrontage } from "../builders/site/frontage";
import { measuredBay } from "./lattice";
import { nativeFloorBearing, siteFloorContact, SiteFloorBearingFailure } from "./floor-bearing";
import type { SitePlan, SitePlacement, SiteRequest, SitePopulation } from "./model";
import type { SpatialBudget } from "@scenurgy/spatial-solver";

import { matchesSocket } from "./socket";
import { socketFloors, type Scope } from "./socket-floor";

export interface Floor {
  /** Optional owner-local centre; across means the lane runs along X. */
  local?: { x: number; z: number; across: boolean };
  y: number;
  x: number;
  z: number;
  headroom: number;
  aisle: number;
  obstacles: readonly SiteBounds[];
}

type FloorObservation =
  | { readonly posedFrontage: (owner: string) => boolean }
  | { readonly hardDetached: ReadonlySet<string> };

/** @param r - A closed assignment, including the authorized support owner of each member.
 * @param stock - Implementation and policy at the request lock.
 * @param budget - Shared work allowance. Charge geometry even when a later choice fails.
 * @param observation - Read the posed floor phase or just the independent
 * native prerequisites of a provably detached owner. Unplaced trials otherwise
 * keep their original optimistic envelope.
 * @param socketUnavailable - Optional notice of missing native socket evidence.
 * @returns Local free volumes measured from both LODs. Legacy grants use centred
 * quads; scoped grants prove a specific gate and a full retained triangle pair.
 * A sloped roof or the bottom of the foundation
 * must never be mistaken for a walkable surface. Each detail limits the common box. */
export function interiorFloors(
  r: SiteRequest,
  stock: SiteStockRegistry,
  budget?: SpatialBudget,
  observation?: FloorObservation,
  socketUnavailable?: () => void,
) {
  const result = new Map<string, Floor>();
  const detached =
    observation && "hardDetached" in observation ? observation.hardDetached : undefined;
  /** @param id - Stable support owner. @returns True only for checked detached geometry. */
  const withoutFrontage = (id: string) =>
    detached?.has(id) ||
    (observation && "posedFrontage" in observation && !observation.posedFrontage(id));
  const byId = new Map(r.items.map((p) => [p.id, p]));
  const measured = new Map<string, Floor>();
  const scoped = new Map<SiteRequest["items"][number], Scope[]>();
  let targets = 0;
  for (const item of r.items) {
    const bay = item.bay;
    if (!bay) {
      if (item.socket !== undefined) return;
      continue;
    }
    if (detached && !detached.has(bay.owner)) continue;
    const owner = byId.get(bay.owner);
    const contract = stock.policy.contacts.find(
      (c) => c.parent === bay.parent && c.dependency === bay.dependency,
    )?.interior;
    if (detached && contract?.bearing !== nativeFloorBearing) continue;
    if (
      !contract ||
      !owner ||
      owner === item ||
      owner.joint ||
      !stock.form(owner.form)?.services.includes(bay.parent) ||
      item.support !== "land" ||
      ![item, ...(item.joint ? [byId.get(item.joint.peer)] : [])].some(
        (p) => p && stock.form(p.form)?.services.includes(bay.dependency),
      )
    )
      return;
    // Chain ownership must terminate on the survey. Reject cycles before the
    // placement stack tries to choose an owner that can never become ready.
    let origin = owner;
    for (let i = 0; origin.bay; i++) {
      budget?.spend();
      const parent = byId.get(origin.bay.owner);
      if (!parent || i >= r.items.length || parent === item) return;
      origin = parent;
    }
    if (!matchesSocket(item, owner, stock, contract)) return;
    if (contract.scope === "socket/v1") {
      if (++targets > 16) return;
      const list = scoped.get(owner) ?? [];
      list.push({ item, contact: contract });
      scoped.set(owner, list);
      continue;
    }
    // One call has exactly one registry, seed and placement request. The
    // unique owner therefore pins its constructor and every input. Several
    // independently verified services can share the same physical floor;
    // only identical contact geometry may reuse its measured near/far union.
    // Re-check membership above for *every* occupant, even on a cache hit.
    const key = JSON.stringify([
      owner.id,
      contract.surface,
      contract.margin,
      contract.aisle,
      contract.headroom,
      contract.coverage ?? null,
      contract.bearing ?? null,
    ]);
    const cached = measured.get(key);
    if (cached) {
      result.set(item.id, cached);
      continue;
    }
    const floors = new Map<SiteDetail, Floor>();
    const native = contract.bearing === nativeFloorBearing;
    const missing = new Set<SiteDetail>();
    // Union actual surfaces from both LODs. A tall roof is not evidence of free
    // headroom underneath a beam. Keep conservative bounds per individual face.
    const faces: SiteBounds[] = [];
    const inspect: StockObservation = (
      part,
      points,
      detail,
      _material,
      approach,
      _optical,
      solid,
    ) => {
      const range = (axis: 0 | 1 | 2) => points.map((p) => p[axis]);
      faces.push({
        min: [Math.min(...range(0)), Math.min(...range(1)), Math.min(...range(2))],
        max: [Math.max(...range(0)), Math.max(...range(1)), Math.max(...range(2))],
      });
      if (part !== contract.surface || points.length !== 4) return;
      const [a, b, c, d] = points;
      // The frame triangulates a quad as ABC + ACD. Checking only ABC
      // would admit a folded bow tie with a hole in the support.
      if (!a || !c || !d || (c[2] - a[2]) * (d[0] - a[0]) <= (c[0] - a[0]) * (d[2] - a[2])) return;
      if (!b || (b[2] - a[2]) * (c[0] - a[0]) <= (b[0] - a[0]) * (c[2] - a[2])) return;
      const x = Math.abs(a[0]),
        z = Math.abs(a[2]);
      if (
        !points.every((p) => p[1] === a[1] && Math.abs(p[0]) === x && Math.abs(p[2]) === z) ||
        new Set(points.map(([u, , v]) => String(u) + "/" + String(v))).size !== 4
      )
        return;
      if (native) {
        // An incidental frontage extension cannot support a local dependent.
        // Only the native membership of this very face counts; transparency
        // and structural support are deliberately not inferred from each other.
        if (approach) return;
        const observed = siteFloorContact(solid);
        if (observed === "IncompleteContext") missing.add(detail);
        if (observed !== "Bearing") return;
      }
      const prior = floors.get(detail);
      if (!prior || prior.y > a[1])
        floors.set(detail, {
          y: a[1],
          x: x - contract.margin,
          z: z - contract.margin,
          headroom: contract.headroom,
          aisle: contract.aisle,
          obstacles: [],
        });
    };
    const bounds = stockExtents(
      owner,
      r.cellSize,
      r.seed,
      () => {
        budget?.spend();
      },
      stock,
      native ? Object.assign(inspect, { slotDetail: "both" as const }) : inspect,
      false,
      undefined,
      native && withoutFrontage(owner.id) ? "without-frontage" : undefined,
    );
    const a = floors.get("near"),
      b = floors.get("far");
    if (!bounds || !a || !b || a.y !== b.y || a.y + contract.headroom > bounds.max[1] + 1e-6) {
      // This owner's local paired geometry does not depend on the sampled
      // terrain. Stop this particular provider tuple without repeating the
      // same missing or explicitly rejected physical proof for every field.
      if (native && budget)
        throw new SiteFloorBearingFailure(
          !bounds || (!a && missing.has("near")) || (!b && missing.has("far"))
            ? "IncompleteContext"
            : "RejectedAssignment",
        );
      return;
    }
    const floor = { ...a, x: Math.min(a.x, b.x), z: Math.min(a.z, b.z) };
    if (floor.x <= floor.aisle / 2 || floor.z <= 0) return;
    floor.obstacles = faces.filter(
      ({ min, max }) =>
        max[1] > floor.y + 1e-7 &&
        min[1] < floor.y + floor.headroom &&
        min[0] < floor.x &&
        max[0] > -floor.x &&
        min[2] < floor.z &&
        max[2] > -floor.z,
    );
    if (
      floor.aisle > 0 &&
      floor.obstacles.some(({ min, max }) => min[0] < floor.aisle / 2 && max[0] > -floor.aisle / 2)
    )
      return;
    measured.set(key, floor);
    result.set(item.id, floor);
  }
  for (const [owner, list] of scoped) {
    const floors = socketFloors(
      owner,
      list,
      r,
      stock,
      budget,
      withoutFrontage(owner.id) ? "without-frontage" : undefined,
      socketUnavailable,
    );
    if (!floors) return;
    for (const [id, floor] of floors) result.set(id, floor);
  }
  return result;
}

/** @param p - Actual posed stock. @param bounds - Local union of both meshes.
 * @param step - Survey spacing in metres.
 * @returns World-space support envelope. The joint inset belongs to the pose,
 * so a chair slid towards a table does not still occupy its old centre. */
function envelope(p: SitePlacement, bounds: SiteBounds, step: number) {
  const pose = sitePose(p, step);
  const axes = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ] as const;
  const [u, v] = axes[pose.turn];
  const x = (a: number, b: number) => pose.x + u * a + v * b;
  const z = (a: number, b: number) => pose.z - v * a + u * b;
  const { min, max } = bounds;
  const x0 = x(min[0], min[2]),
    x1 = x(max[0], max[2]);
  const z0 = z(min[0], min[2]),
    z1 = z(max[0], max[2]);
  return {
    left: Math.min(x0, x1),
    right: Math.max(x0, x1),
    back: Math.min(z0, z1),
    front: Math.max(z0, z1),
  };
}

/** @param p - Proposed child placement. @param owner - Already placed supporting body.
 * @param others - Earlier reservations or the complete set on independent replay.
 * @param floor - Common usable rectangle in the owner's local axes.
 * @param extents - Actual per-role stock dimensions. @param request - Grid reference for area masks.
 * @returns True for supported, non-intersecting bodies outside the reserved through aisle. */
export function fitsInterior(
  p: SitePlacement,
  owner: SitePlacement,
  others: Iterable<SitePlacement>,
  floor: Floor,
  extents: ReadonlyMap<string, SiteBounds>,
  request: SiteRequest,
) {
  const { cellSize: step, size } = request;
  const bounds = extents.get(p.id);
  if (
    !bounds ||
    p.bay?.owner !== owner.id ||
    Math.abs(p.y + bounds.min[1] - owner.y - floor.y) > 1e-7 ||
    bounds.max[1] - bounds.min[1] > floor.headroom
  )
    return false;
  const body = envelope(p, bounds, step);
  // A second phase is entirely private to one existing station. Moving
  // its pivot alone must never give it another cell's space, zoning or
  // stream membership. Pin, joint and policy checks happen before fit.
  if (
    p.interiorInset &&
    (body.left < p.at[0] * step ||
      body.right > (p.at[0] + 1) * step ||
      body.back < p.at[1] * step ||
      body.front > (p.at[1] + 1) * step ||
      Math.abs(owner.at[0] - p.at[0]) > (owner.turn % 2 ? owner.depth : owner.width) / 2 ||
      Math.abs(owner.at[1] - p.at[1]) > (owner.turn % 2 ? owner.width : owner.depth) / 2)
  )
    return false;
  const centre = sitePose(owner, step),
    sideways = centre.turn % 2 === 1;
  // A room can lie far from the host origin. Rotate its local centre
  // with the same rigid transform as the supporting owner; the clear
  // strip may follow either horizontal dimension of the local grant.
  if (floor.local) {
    const { x, z } = floor.local;
    const sign = centre.turn < 2 ? 1 : -1;
    centre.x += sign * (sideways ? z : x);
    centre.z += sign * (sideways ? -x : z);
  }
  const hx = sideways ? floor.z : floor.x,
    hz = sideways ? floor.x : floor.z;
  if (
    body.left < centre.x - hx ||
    body.right > centre.x + hx ||
    body.back < centre.z - hz ||
    body.front > centre.z + hz
  )
    return false;
  const gap = floor.aisle / 2;
  if (
    gap > 0 &&
    (sideways !== !!floor.local?.across
      ? body.back < centre.z + gap && body.front > centre.z - gap
      : body.left < centre.x + gap && body.right > centre.x - gap)
  )
    return false;
  // Check the transformed footprint, including subcell shifts. A pivot can be
  // inside a painted area while an armrest or the far end of a top is outside.
  const [x0, z0, x1, z1] = p.region ?? [0, 0, size - 1, size - 1];
  if (
    body.left < x0 * step ||
    body.right > (x1 + 1) * step ||
    body.back < z0 * step ||
    body.front > (z1 + 1) * step
  )
    return false;
  if (p.allowedCells) {
    const mask = new Set(p.allowedCells);
    for (let x = Math.floor(body.left / step); x < Math.ceil(body.right / step); x++)
      for (let z = Math.floor(body.back / step); z < Math.ceil(body.front / step); z++)
        if (!mask.has(z * size + x)) return false;
  }
  for (const blocker of floor.obstacles) {
    if (blocker.min[1] >= floor.y + bounds.max[1] - bounds.min[1]) continue;
    const wall = envelope(owner, blocker, step);
    if (
      body.left < wall.right &&
      body.right > wall.left &&
      body.back < wall.front &&
      body.front > wall.back
    )
      return false;
  }
  for (const other of others) {
    if (other.id === p.id || other.bay?.owner !== owner.id) continue;
    const shape = extents.get(other.id);
    if (!shape) return false;
    // Identical plan centres on separate measured storeys are legal.
    // Do not let an elevated tag excuse a collision: compare the actual
    // transformed vertical extents even between different room grants.
    if (
      floor.local &&
      other.socket &&
      (p.y + bounds.max[1] <= other.y + shape.min[1] ||
        other.y + shape.max[1] <= p.y + bounds.min[1])
    )
      continue;
    const peer = envelope(other, shape, step);
    if (
      body.left < peer.right &&
      body.right > peer.left &&
      body.back < peer.front &&
      body.front > peer.back
    )
      return false;
  }
  return true;
}

/** @param group - One authenticated coverage obligation, not an item count.
 * @param pose - Current placements, or the freshly re-read final owner index.
 * @param extents - Both-detail local bounds for every nested member.
 * @param request - Grid in survey metres. @param stock - Exact contact edition.
 * @param budget - Shared candidate account. Cold verification uses the same
 * fixed limits (80 roles, 48² distinct cells) without initiating search.
 * @returns True if the current distinct cells can still satisfy the interval.
 * Unplaced members can add cells but never subtract them. Exterior members
 * retain their rotated foundation. Only a qualified interior uses its actual
 * shifted reservation, which may share cells without overlapping any body. */
export function coversFloor(
  group: SitePopulation,
  pose: (id: string) => SitePlacement | undefined,
  extents: ReadonlyMap<string, SiteBounds>,
  request: SiteRequest,
  stock: SiteStockRegistry,
  budget?: SpatialBudget,
) {
  if (!group.occupied) return true;
  const [minimum, maximum] = group.occupied;
  const cells = new Set<number>();
  const { size, cellSize: step } = request;
  // A boundary-only contact has no reserved area. Use the same binary64
  // roundoff bound as the ordinary stock spill at integral grid edges.
  const ratio = (x: number) => {
    const v = x / step,
      n = Math.round(v);
    return Math.abs(n - v) <= 8 * Number.EPSILON * (size + 1) ? n : v;
  };
  let complete = true;
  for (const id of group.ids) {
    budget?.spend();
    const p = pose(id);
    if (!p) {
      complete = false;
      continue;
    }
    const [x, z] = p.at;
    const hx = ((p.turn % 2 ? p.depth : p.width) - 1) / 2,
      hz = ((p.turn % 2 ? p.width : p.depth) - 1) / 2;
    let left = x - hx,
      right = x + hx,
      back = z - hz,
      front = z + hz;
    if (measuredBay(p, stock)) {
      const bounds = extents.get(id);
      if (!bounds) return false;
      const body = envelope(p, bounds, step);
      left = Math.floor(ratio(body.left));
      right = Math.ceil(ratio(body.right)) - 1;
      back = Math.floor(ratio(body.back));
      front = Math.ceil(ratio(body.front)) - 1;
    }
    if (!(left >= 0 && left <= right && right < size && back >= 0 && back <= front && front < size))
      return false;
    budget?.spend((right - left + 1) * (front - back + 1));
    for (let v = back; v <= front; v++) for (let u = left; u <= right; u++) cells.add(v * size + u);
    if (cells.size > maximum) return false;
  }
  return !complete || cells.size >= minimum;
}

/** A local observer does not receive a World transform. Its inputs are the
 * exact admitted role recipes and, for native support, the delivery phase.
 * The trial verifier separately checks every placed body's transformed
 * bounds, occupants, collision clearances and roads on every candidate. */
type TrialFloors = Pick<ReadonlyMap<string, Floor>, "get">;

type TrialFloorReader = (
  plan: SitePlan,
  placed: ReadonlyMap<string, SitePlacement>,
) => TrialFloors | undefined;

/** @param request - The data visible to a local floor constructor.
 * @returns True only when a caller cannot edit the tuple between trial
 * callbacks. A shallow freeze does not make nested stock controls immutable. */
function fixedFloorInput(request: SiteRequest): boolean {
  if (!Object.isFrozen(request)) return false;
  // This metadata walk owns no geometry budget and has a hard local cap.
  // Large or noncanonical in-process inputs keep the uncached reader.
  const stack: unknown[] = [];
  for (const key of ["items", "cellSize", "seed"] as const) {
    const descriptor = Object.getOwnPropertyDescriptor(request, key);
    if (!descriptor || !("value" in descriptor)) return false;
    stack.push(descriptor.value);
  }
  let remaining = 4096;
  while (stack.length) {
    const value = stack.pop();
    if (typeof value === "function") return false;
    if (value === null || typeof value !== "object") continue;
    if (!Object.isFrozen(value)) return false;
    const proto: unknown = Object.getPrototypeOf(value);
    if (!Array.isArray(value) && proto !== Object.prototype && proto !== null) return false;
    const keys = Reflect.ownKeys(value);
    remaining -= keys.length;
    if (remaining < 0) return false;
    for (const key of keys) {
      if (typeof key !== "string") return false;
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !("value" in descriptor)) return false;
      stack.push(descriptor.value);
    }
  }
  return true;
}

/** @param request - Exact frozen request for one fresh local placement invocation.
 * @param stock - Its exact installed provider and policy graph, never a current lookup.
 * @param budget - That invocation's fence, including cancellation.
 * @param socketUnavailable - Keep a missing proof distinct from a geometric refusal.
 * @returns One positive-only memo, private to tentative verification, if it is
 * safe. It has no command identity or cross-attempt lifetime. */
export function prepareTrialFloorReader(
  request: SiteRequest,
  stock: SiteStockRegistry,
  budget: SpatialBudget,
  socketUnavailable?: () => void,
): TrialFloorReader | undefined {
  const owners = [...new Set(request.items.flatMap(({ bay }) => (bay ? [bay.owner] : [])))];
  if (!owners.length || !fixedFloorInput(request)) return;
  let previous: { phase: string; floor: TrialFloors } | undefined;
  return (plan, placed) => {
    // A retired attempt cannot obtain even a previously verified local read.
    budget.spend(0);
    let phase = "";
    const front = new Set<string>();
    let complete = true;
    for (const id of owners) {
      const pose = placed.get(id);
      complete &&= pose !== undefined;
      const connected = !!pose && hasFrontage(pose, plan);
      if (connected) front.add(id);
      phase += connected ? "1" : "0";
    }
    if (complete && previous?.phase === phase) return previous.floor;
    const floor = interiorFloors(
      request,
      stock,
      undefined,
      { posedFrontage: (owner) => front.has(owner) },
      socketUnavailable,
    );
    budget.spend(0);
    // An unavailable surface has not been proved, even in a repeated phase.
    if (!floor || !complete) return floor;
    // Cache inert records, not an editable map or a candidate's support decision.
    for (const room of floor.values()) freezeData(room);
    const view = Object.freeze({ get: (role: string) => floor.get(role) });
    previous = { phase, floor: view };
    return view;
  };
}
