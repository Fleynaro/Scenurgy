import { demandedLandings } from "./landings";
import { interiorFloors, fitsInterior, coversFloor, prepareTrialFloorReader } from "./interiors";
import { hasFrontage } from "../builders/site/frontage";
import type { SiteBounds } from "../builders/site/stream";
import type { SpatialBudget } from "@scenurgy/spatial-solver";
import { assessSurvey, AssessmentGap } from "./assessment";
import { observeSiteMeasurements, validSiteMeasurements } from "./measured";
import { observeMeasuredPairs } from "./measured-geometry";
import { observeRiverSpans } from "./crossings";
import { verifyFeatures } from "./features";
import { checkFlow } from "./flow";
import { needsLanding } from "./relief";
import { stockSpill } from "./footprint";
import { sameSocket } from "./socket";
import { sameTopology } from "./topology";
import { admitsCentre } from "./centres";
import {
  stockExtents,
  defaultSiteStock,
  type StockObservation,
  type SiteStockRegistry,
} from "../builders/site/stock";
import { checkStations, siteCentre, siteFrontTurn, sitePoseRelation } from "./contact";
import type { Cell, SiteItem, SitePlacement, SitePlan, SiteRequest, SiteStyle } from "./model";
import { roadRise, roadSurface } from "./road-profile";
import { admitsInset } from "./interior-phase";
import { siteIssue, measuredBay } from "./lattice";

/** Equality of copied semantic inputs is separate from measured location and support.
 * @param a - Admitted role. @param b - Published role. @returns Matching contract metadata. */
function sameRole(a: SiteItem, b: SiteItem): boolean {
  const vector = (x: readonly number[] | undefined, y: readonly number[] | undefined) =>
    x === undefined
      ? y === undefined
      : y !== undefined && x.length === y.length && x.every((v, i) => v === y[i]);
  return (
    a.id === b.id &&
    a.pavedEntry === b.pavedEntry &&
    a.bay?.owner === b.bay?.owner &&
    a.bay?.parent === b.bay?.parent &&
    a.bay?.dependency === b.bay?.dependency &&
    a.joint?.peer === b.joint?.peer &&
    a.joint?.inset === b.joint?.inset &&
    a.form === b.form &&
    a.width === b.width &&
    a.depth === b.depth &&
    a.floors === b.floors &&
    a.entrance === b.entrance &&
    a.facing === b.facing &&
    sameSocket(a.socket, b.socket) &&
    sameTopology(a.topology, b.topology) &&
    a.support === b.support &&
    sameStyle(a.style, b.style) &&
    vector(a.pin, b.pin) &&
    vector(a.region, b.region) &&
    vector(a.allowedCells, b.allowedCells) &&
    vector(a.centreMask, b.centreMask)
  );
}
/** @param a - Admitted finish. @param b - Proposed finish. @returns Exact normalized values. */
function sameStyle(a: SiteStyle, b: SiteStyle): boolean {
  return a.period === b.period && a.richness === b.richness && a.hue === b.hue;
}

/** Rebuild all occupied cells, fronts, landings and connected components from the proposal.
 * This checker never repeats candidate selection or asks the planner to certify its own output.
 * It verifies a cell-scale geometric plan; mesh, collision, lifecycle and publication have their
 * own independent checks downstream.
 * @param r - Original bounded semantic subproblem and hard observations.
 * @param registry - Exact linked stock and survey assessments.
 * @param budget - Worker-only shared account. Readback is independently bounded.
 * @param observe - Optional terminal placement observer. Failed trials are never issued.
 * @param socketUnavailable - Exact native socket was required but could not be observed.
 * @param plan - Candidate/wire plan. @returns False for any malformed or unproven obligation. */
export function verifySite(
  r: SiteRequest,
  plan: SitePlan,
  registry: SiteStockRegistry = defaultSiteStock,
  budget?: SpatialBudget,
  observe?: (placement: SitePlacement) => StockObservation | undefined,
  socketUnavailable?: () => void,
): boolean {
  return verifyCandidate(
    r,
    plan,
    registry,
    budget,
    undefined,
    observe,
    undefined,
    socketUnavailable,
  );
}

/** @param request - Complete authorized tuple for one fresh assignment search.
 * @param registry - Exact installed native stock.
 * @param budget - Scope and cancellation of that search.
 * @returns A planning-only Boolean verifier. The terminal and cold readers
 * continue to use verifySite without any inherited floor observations. */
export function prepareSiteTrialVerifier(
  request: SiteRequest,
  registry: SiteStockRegistry,
  budget: SpatialBudget,
) {
  const socketUnavailable = registry.reportFittedGaps
    ? () => {
        throw new AssessmentGap("IncompleteContext");
      }
    : undefined;
  const reader = prepareTrialFloorReader(request, registry, budget, socketUnavailable);
  return (plan: SitePlan) =>
    verifyCandidate(
      request,
      plan,
      registry,
      budget,
      undefined,
      undefined,
      reader,
      socketUnavailable,
    );
}

/** @param r - Exact authored obligations. @param plan - Fresh detached orientation trial.
 * @param registry - Linked, trusted constructors. @param budget - Remaining delivery account.
 * @returns The same survey verdict, additionally debiting each actual near and far
 * stock face during the existing extent pass. No duplicate mesh or new readback grant. */
export function verifyTerminalCandidate(
  r: SiteRequest,
  plan: SitePlan,
  registry: SiteStockRegistry,
  budget: SpatialBudget,
) {
  return verifyCandidate(r, plan, registry, budget, () => {
    budget.spend();
  });
}

/** @param r - Original obligations. @param plan - Detached candidate.
 * @param registry - Exact linked stock. @param budget - Optional shared probe limit.
 * @param spendFace - Only a new terminal search incurs this extra geometry cost.
 * @param observe - Optional native slot consumer.
 * @param trialFloor - Private positive-only local reading cache for this candidate search.
 * @param socketUnavailable - Report absent native evidence without treating it as a false measurement.
 * @returns The common independent verdict, preserving original gap classification. */
function verifyCandidate(
  r: SiteRequest,
  plan: SitePlan,
  registry: SiteStockRegistry,
  budget?: SpatialBudget,
  spendFace?: () => void,
  observe?: (placement: SitePlacement) => StockObservation | undefined,
  trialFloor?: ReturnType<typeof prepareTrialFloorReader>,
  socketUnavailable?: () => void,
): boolean {
  try {
    if (r.measurements !== undefined && !validSiteMeasurements(r.measurements)) return false;
    const measured = r.measurements && observeSiteMeasurements(r.measurements, observe, budget);
    if (
      !measure(
        r,
        plan,
        registry,
        budget,
        spendFace,
        measured?.observe ?? observe,
        trialFloor,
        socketUnavailable,
      )
    )
      return false;
    if (measured?.exhausted()) {
      if (budget) throw new AssessmentGap("BudgetExceeded");
      return false;
    }
    const pairs =
      measured && observeMeasuredPairs(r.measurements ?? [], plan, registry, measured.debit);
    return assessSurvey(
      registry,
      r,
      plan,
      budget,
      measured?.read,
      pairs && ((role) => pairs.get(role)),
    );
  } catch (error) {
    if (budget && error === budget.exhausted) throw budget.exhausted;
    if (budget && error instanceof AssessmentGap) throw error;
    // Receipt readback can encounter absent nested records before a numeric probe is possible.
    return false;
  }
}

/** @param spendFace - Optional cost of each construction face, including rejected candidates.
 * @param budget - Charge candidate cell measurements to the shared placement account.
 * @param registry - Trusted stock links and contact policies.
 * @param r - Admitted roots. @param plan - Candidate cell and stock records.
 * @param observe - Independent native slot observation.
 * @param trialFloor - Optional scoped positive floor receipt reader; never supplied by replay.
 * @param socketUnavailable - Read observer for incomplete authored socket proofs.
 * @returns True only after metadata, field, support, hydrographic and transport probes pass. */
function measure(
  r: SiteRequest,
  plan: SitePlan,
  registry: SiteStockRegistry,
  budget?: SpatialBudget,
  spendFace?: () => void,
  observe?: (placement: SitePlacement) => StockObservation | undefined,
  trialFloor?: ReturnType<typeof prepareTrialFloorReader>,
  socketUnavailable?: () => void,
): boolean {
  if (
    siteIssue(r, registry) ||
    r.size !== plan.size ||
    r.seed !== plan.seed ||
    r.cellSize !== plan.cellSize ||
    !sameStyle(r.style, plan.style)
  )
    return false;
  const n = r.size,
    area = n * n,
    eps = 1e-7;
  const list = (v: unknown): boolean => Array.isArray(v);
  if (
    plan.tiles.length !== area ||
    plan.placed.length !== r.items.length ||
    // Reject a worker-supplied phase on all other bindings (including
    // legacy rooms) before using its pose in any observed contact.
    plan.placed.some(
      (p) =>
        "interiorInset" in p && (!Object.is(p.interiorInset, true) || !admitsInset(p, registry)),
    ) ||
    !list(plan.rivers) ||
    plan.rivers.length !== r.rivers ||
    !list(plan.lakes) ||
    plan.lakes.length !== r.lakes
  )
    return false;
  const inGrid = (c: readonly number[]) =>
    list(c) &&
    c.length === 2 &&
    [c[0] ?? NaN, c[1] ?? NaN].every((v) => Number.isInteger(v) && v >= 0 && v < n);
  const idx = (c: Cell) => c[1] * n + c[0];
  const adjacent = (i: number, j: number) =>
    Math.abs((i % n) - (j % n)) + Math.abs(Math.floor(i / n) - Math.floor(j / n)) === 1;
  const neighbours = (i: number) =>
    [i - n, i + 1, i + n, i - 1].filter((j) => j >= 0 && j < area && adjacent(i, j));
  const wet = new Uint8Array(area),
    stream = new Set<number>(),
    basin = new Set<number>(),
    demands = new Set<number>();
  for (const river of plan.rivers) {
    if (!list(river) || river.length < n || river.length > area || river.some((c) => !inGrid(c)))
      return false;
    const first = river[0],
      last = river.at(-1);
    if (
      !first ||
      !last ||
      (Math.abs(first[0] - last[0]) !== n - 1 && Math.abs(first[1] - last[1]) !== n - 1)
    )
      return false;
    let previous = -1;
    for (const c of river) {
      const i = idx(c);
      if (stream.has(i) || (previous >= 0 && !adjacent(previous, i))) return false;
      previous = i;
      stream.add(i);
      wet[i] = 1;
    }
  }
  for (const lake of plan.lakes) {
    if (!list(lake) || lake.length < 4 || lake.length > area || lake.some((c) => !inGrid(c)))
      return false;
    const members = new Set(lake.map(idx)),
      start = idx(lake[0] ?? [0, 0]);
    if (
      members.size !== lake.length ||
      !lake.some(
        ([x, z]) =>
          x + 1 < n &&
          z + 1 < n &&
          [
            [x + 1, z],
            [x, z + 1],
            [x + 1, z + 1],
          ].every(([a, b]) => members.has((b ?? 0) * n + (a ?? 0))),
      )
    )
      return false;
    const reached = new Set([start]),
      queue = [start];
    for (let k = 0; k < queue.length; k++) {
      const i = queue[k] ?? 0;
      if (basin.has(i)) return false;
      basin.add(i);
      wet[i] = 1;
      for (const j of neighbours(i))
        if (members.has(j) && !reached.has(j)) {
          reached.add(j);
          queue.push(j);
        }
    }
    if (reached.size !== members.size) return false;
  }
  const reserved = new Uint8Array(area),
    painted = new Map<string, number>();
  for (const s of r.samples) {
    const i = idx(s.at),
      t = plan.tiles[i],
      positive = s.value > 0;
    if (!t) return false;
    const key = s.layer + "/" + String(i),
      previous = painted.get(key);
    if (previous !== undefined && previous !== s.value) return false;
    painted.set(key, s.value);
    switch (s.layer) {
      case "water":
        if (t.water !== positive) return false;
        if (positive) wet[i] = 1;
        break;
      case "road":
        if (t.road !== positive) return false;
        if (positive) demands.add(i);
        break;
      case "exclude":
        if (t.excluded !== positive) return false;
        if (positive) reserved[i] = 1;
        break;
      case "clear":
        if (positive !== (t.vegetation === 0 && t.rock === 0)) return false;
        break;
      case "height":
        if (Math.abs(t.y - s.value * r.relief) > eps) return false;
        break;
      case "forest":
        if (t.vegetation !== s.value) return false;
        break;
      case "rock":
        if (t.rock !== s.value) return false;
        break;
    }
  }
  if (plan.preparedWater !== undefined) {
    const ids = plan.preparedWater;
    if (!list(ids) || ids.length > r.items.length || new Set(ids).size !== ids.length) return false;
    const natural = wet.slice(),
      roles = new Map(r.items.map((item) => [item.id, item]));
    for (const id of ids) {
      const role = roles.get(id),
        p = plan.placed.find((item) => item.id === id);
      if (
        !role ||
        role.support !== "water" ||
        !p ||
        !inGrid(p.at) ||
        !Number.isInteger(p.turn) ||
        p.turn < 0 ||
        p.turn > 3
      )
        return false;
      const hx = ((p.turn % 2 ? role.depth : role.width) - 1) / 2,
        hz = ((p.turn % 2 ? role.width : role.depth) - 1) / 2,
        [x, z] = p.at;
      let added = false;
      for (let b = z - hz; b <= z + hz; b++)
        for (let a = x - hx; a <= x + hx; a++) {
          if (!inGrid([a, b])) return false;
          const i = b * n + a;
          if (!natural[i]) added = true;
          wet[i] = 1;
        }
      const back: Cell =
        p.turn === 0
          ? [x, z - hz - 1]
          : p.turn === 1
            ? [x - hx - 1, z]
            : p.turn === 2
              ? [x, z + hz + 1]
              : [x + hx + 1, z];
      if (!added || !inGrid(back)) return false;
      wet[idx(back)] = 1;
    }
  }
  const supportedSpan = (i: number, dx: number, dz: number) => {
    const x = i % n,
      z = Math.floor(i / n);
    // Each direction must reach a real dry walking station along one contiguous wet deck.
    return [-1, 1].every((sign) => {
      for (let k = 1; k < n; k++) {
        const a = x + dx * k * sign,
          b = z + dz * k * sign;
        if (a < 0 || a >= n || b < 0 || b >= n) return false;
        const t = plan.tiles[b * n + a];
        if (!t?.road) return false;
        if (!t.water) return true;
        if (!t.bridge) return false;
      }
      return false;
    });
  };
  // Named patches constrain the local density just like hard cover paint.
  // Only an admitted patch of that channel can exceed the background noise gain.
  // Feature verification below independently checks membership, area and final cover.
  const cover = new Map<number, string>();
  if ((plan.patches?.length ?? 0) > (r.features?.length ?? 0)) return false;
  for (const patch of plan.patches ?? []) {
    const f = r.features?.find((v) => v.id === patch.id);
    if (!f || !Array.isArray(patch.cells) || patch.cells.length > area) return false;
    for (const i of patch.cells as readonly number[]) cover.set(i, f.kind);
  }
  for (let i = 0; i < area; i++) {
    const t = plan.tiles[i];
    const forest = painted.get("forest/" + String(i)),
      rock = painted.get("rock/" + String(i));
    // A hard non-clearing on otherwise bare ground delegates one positive density.
    const coverOnBareGround =
      painted.get("clear/" + String(i)) === 0 &&
      (r.vegetation === 0 || forest === 0) &&
      (r.relief / 9 === 0 || rock === 0);
    if (
      !t ||
      typeof t.road !== "boolean" ||
      t.water !== !!wet[i] ||
      t.excluded !== !!reserved[i] ||
      t.bridge !== (t.road && t.water) ||
      !Number.isFinite(t.y) ||
      t.y < 0 ||
      t.y > r.relief + eps ||
      (t.water && t.y !== 0 && !registry.landscape?.drainage) ||
      ![t.vegetation, t.rock].every((v) => Number.isFinite(v) && v >= 0 && v <= 1) ||
      // Both noise fields are convex combinations of unit values. Even at
      // their maximum unpainted stations stay within the density and relief gains.
      (t.vegetation > r.vegetation * 2.3 + eps &&
        forest === undefined &&
        cover.get(i) !== "forest" &&
        !(coverOnBareGround && t.rock === 0)) ||
      (t.rock > r.relief / 9 + eps &&
        rock === undefined &&
        cover.get(i) !== "rock" &&
        !(coverOnBareGround && t.vegetation === 0)) ||
      ((t.water || t.road) && (t.vegetation !== 0 || t.rock !== 0)) ||
      (t.excluded && t.road)
    )
      return false;
    if (t.bridge && !supportedSpan(i, 1, 0) && !supportedSpan(i, 0, 1)) return false;
    if (t.road)
      for (const j of neighbours(i)) {
        const v = plan.tiles[j];
        if (
          v?.road &&
          Math.abs(roadSurface(v.y, v.bridge) - roadSurface(t.y, t.bridge)) >
            roadRise(r.cellSize, v.bridge, t.bridge) + eps
        )
          return false;
      }
  }
  if (
    r.crossings !== undefined ||
    plan.crossings !== undefined ||
    r.features?.some((f) => f.crossing)
  ) {
    // A requested span is itself a transport obligation. Only measured decks may
    // seed a road component, never arbitrary painted water or an unverified hint.
    const crossings = observeRiverSpans(r, plan);
    if (!crossings) return false;
    for (const span of crossings.values()) demands.add(idx(span.channel));
  }
  const byOwner = new Map(plan.placed.map((p) => [p.id, p]));
  const interiors = trialFloor
    ? trialFloor(plan, byOwner)
    : interiorFloors(
        r,
        registry,
        undefined,
        {
          posedFrontage(owner) {
            const pose = byOwner.get(owner);
            return !!pose && hasFrontage(pose, plan);
          },
        },
        socketUnavailable,
      );
  if (!interiors) return false;
  const extents = new Map<string, SiteBounds>();
  const hostIds = new Set<string>();
  for (const p of r.items)
    if (p.bay) {
      // Nested stock exits the placement loop before the terrain/overhang
      // readback. Issue its actual part ranges in this existing measurement,
      // not a second build or an unauthenticated list of expected labels.
      const placed = byOwner.get(p.id);
      if (!placed || !sameRole(p, placed)) return false;
      const bounds = stockExtents(p, r.cellSize, r.seed, spendFace, registry, observe?.(placed));
      if (!bounds) return false;
      extents.set(p.id, bounds);
      hostIds.add(p.bay.owner);
    }
  const overhangs = new Map<string, readonly number[]>();
  const requested = new Map(r.items.map((item) => [item.id, item])),
    seen = new Map<string, Cell>(),
    occupied = new Uint8Array(area),
    mouths = new Map<string, number>(),
    rears = new Map<string, number>(),
    demanded = demandedLandings(r.links),
    exclusive = new Set<number>(),
    access = new Set<number>(),
    connected = new Set(r.links.filter((l) => l.kind === "connect").flatMap((l) => [l.from, l.to]));
  for (const p of plan.placed) {
    const item = requested.get(p.id);
    if (
      !item ||
      seen.has(p.id) ||
      !sameRole(item, p) ||
      // Re-derive eligibility independently of pairStations. A road painted
      // beside a bay is not a connection; a connection alone warrants no retrofit.
      p.pavedEntry !==
        (connected.has(p.id) && hostIds.has(p.id) && registry.form(p.form)?.pavedSill
          ? true
          : undefined) ||
      !inGrid(p.at) ||
      !Number.isInteger(p.turn) ||
      p.turn < 0 ||
      p.turn > 3 ||
      !Number.isFinite(p.y)
    )
      return false;
    const [x, z] = p.at;
    if (item.pin && (item.pin[0] !== x || item.pin[1] !== z)) return false;
    if (item.facing !== undefined && siteFrontTurn(p) !== item.facing) return false;
    if (!admitsCentre(item.centreMask, z * n + x)) return false;
    seen.set(p.id, siteCentre(p, r.cellSize));
    // Intersect a rotated local rectangle against the mask using transformed local *cells*.
    // This deliberately uses a different construction to the solver's axis-aligned ranges.
    const [x0, z0, x1, z1] = item.region ?? [0, 0, n - 1, n - 1],
      mask = item.allowedCells ? new Set(item.allowedCells) : undefined;
    if (p.bay) {
      const floor = interiors.get(p.id),
        owner = byOwner.get(p.bay.owner);
      // Recompute support on the final set. No search reservation, occupied
      // bitmap or intermediate position can serve as independent evidence.
      if (
        !floor ||
        !owner ||
        connected.has(p.id) ||
        x < x0 ||
        x > x1 ||
        z < z0 ||
        z > z1 ||
        (mask && !mask.has(idx(p.at))) ||
        !fitsInterior(p, owner, plan.placed, floor, extents, r)
      )
        return false;
      continue;
    }
    const transform = (u: number, v: number): Cell => {
      switch (p.turn) {
        case 0:
          return [x + u, z + v];
        case 1:
          return [x + v, z - u];
        case 2:
          return [x - u, z - v];
        case 3:
          return [x - v, z + u];
      }
    };
    const halfX = (p.width - 1) / 2,
      halfZ = (p.depth - 1) / 2;
    for (let v = -halfZ; v <= halfZ; v++)
      for (let u = -halfX; u <= halfX; u++) {
        const c = transform(u, v),
          i = idx(c),
          t = plan.tiles[i];
        if (
          !inGrid(c) ||
          c[0] < x0 ||
          c[1] < z0 ||
          c[0] > x1 ||
          c[1] > z1 ||
          (mask && !mask.has(i)) ||
          !t ||
          occupied[i] ||
          t.road ||
          t.excluded ||
          t.vegetation !== 0 ||
          t.rock !== 0 ||
          t.water !== (p.support === "water") ||
          Math.abs(t.y - p.y) > eps
        )
          return false;
        // Check the vertices contributing to each occupied half-cell against
        // the final terrain after road grading, independently of placement locks.
        if (p.support === "land") {
          for (let dz = -1; dz <= 1; dz++)
            for (let dx = -1; dx <= 1; dx++) {
              const vertex: Cell = [c[0] + dx, c[1] + dz];
              if (!inGrid(vertex)) continue;
              const adjacentTile = plan.tiles[idx(vertex)];
              if (!adjacentTile || Math.abs(adjacentTile.y - p.y) > eps) return false;
            }
        }
        occupied[i] = 1;
      }
    const needsPort = p.entrance || p.joint || connected.has(p.id);
    const front = transform(0, halfZ + 1);
    const bounds = stockExtents(item, r.cellSize, r.seed, spendFace, registry, observe?.(p));
    if (!bounds) return false;
    const shared: number[] = [];
    const spill = stockSpill(
      p,
      bounds,
      r.cellSize,
      n,
      mask,
      needsPort && inGrid(front) ? idx(front) : -1,
      shared,
    );
    if (!spill) return false;
    if (spill.length || shared.length) overhangs.set(p.id, [...spill, ...shared]);
    for (const i of spill) {
      const t = plan.tiles[i];
      if (!t || t.excluded || t.road || t.rock !== 0 || t.vegetation !== 0 || occupied[i])
        return false;
      occupied[i] = 1;
    }
    const opposed = registry.form(p.form)?.approaches === "opposed/v1";
    // Transform both terminals independently from the actual owner pose.
    // Neither a painted path nor a producer's reported port may witness a
    // blind return: each endpoint needs an unobstructed, dry native stance.
    if (needsPort)
      for (const reverse of opposed ? [false, true] : [false]) {
        const landing = reverse ? transform(0, -halfZ - 1) : front,
          i = idx(landing),
          t = plan.tiles[i];
        if (
          !inGrid(landing) ||
          exclusive.has(i) ||
          (opposed && access.has(i)) ||
          !t ||
          t.excluded ||
          t.water ||
          t.vegetation !== 0 ||
          t.rock !== 0 ||
          Math.abs(t.y - p.y) > eps
        )
          return false;
        // Read all incident triangles from the final survey. In particular
        // do not trust the solver's outward direction or its transient locks.
        if (needsLanding(registry, p)) {
          for (let dz = -1; dz <= 1; ++dz)
            for (let dx = -1; dx <= 1; ++dx) {
              const vertex: Cell = [landing[0] + dx, landing[1] + dz];
              if (!inGrid(vertex)) {
                if (opposed) return false;
                continue;
              }
              const t = plan.tiles[idx(vertex)];
              if (!t || (opposed && t.water) || Math.abs(t.y - p.y) > eps) return false;
            }
        }
        if (opposed) exclusive.add(i);
        (reverse ? rears : mouths).set(p.id, i);
        access.add(i);
        if ((reverse ? demanded.rear : demanded.front).has(p.id)) {
          if (!t.road) return false;
          demands.add(i);
        }
      }
  }
  // Always start with the original members. A worker cannot assert a cached
  // total or switch a contact back to the older nominal counting convention.
  for (const group of r.populations ?? [])
    if (
      group.occupied &&
      group.ids.some((id) => measuredBay(requested.get(id), registry)) &&
      !coversFloor(group, (id) => byOwner.get(id), extents, r, registry, budget)
    )
      return false;
  if (!checkStations(plan.placed, r.cellSize, n, registry)) return false;
  if ([...access].some((i) => occupied[i])) return false;
  // Evidence for connectivity is ownership of the same component in the actual walkable
  // field. A path's claimed reachability or a list of drawn segments has no authority here.
  const component = new Int32Array(area).fill(-1);
  for (const start of demands) {
    if (component[start] !== -1) continue;
    const queue = [start];
    component[start] = start;
    for (let k = 0; k < queue.length; k++)
      for (const j of neighbours(queue[k] ?? 0)) {
        if (component[j] === -1 && plan.tiles[j]?.road) {
          component[j] = start;
          queue.push(j);
        }
      }
  }
  if (plan.tiles.some((t, i) => t.road && component[i] === -1)) return false;
  for (const link of r.links) {
    const a = seen.get(link.from),
      b = seen.get(link.to);
    if (!a || !b || !sitePoseRelation(link, a, b)) return false;
    if (link.kind === "connect") {
      const s = (link.terminals?.[0] === "rear" ? rears : mouths).get(link.from),
        t = (link.terminals?.[1] === "rear" ? rears : mouths).get(link.to);
      if (s === undefined || t === undefined || component[s] !== component[t]) return false;
    }
  }
  return (
    verifyFeatures(r, plan, overhangs) &&
    (!registry.landscape?.drainage || checkFlow(r, plan, registry))
  );
}
