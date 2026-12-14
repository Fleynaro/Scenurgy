import { demandedLandings } from "./landings";
import { admitsInset, interiorPhases, mayReachBank } from "./interior-phase";
import { interiorFloors, fitsInterior, coversFloor } from "./interiors";
import { AssessmentGap } from "./assessment";
import { strongerTrialFailure } from "@scenurgy/solver";
import { SpatialBudget, distance, faces, searchPlacements } from "@scenurgy/spatial-solver";
import { negotiateSite } from "./negotiation";
import {
  lockObservedPaint,
  observedTerrain,
  preservesSite,
  type SiteObservation,
} from "./occupied";
import { prepareFeatures } from "./features";
import { requiredAccessTurn, siteCentre, sitePlacement, sitePoseRelation } from "./contact";
import { SiteFloorBearingFailure } from "./floor-bearing";
import { requireHardDetachedBearing } from "./detached-bearing";
import { stockSpill } from "./footprint";
import { admitsCentre } from "./centres";
import { stockExtents, defaultSiteStock, type SiteStockRegistry } from "../builders/site/stock";
import type { SiteBounds } from "../builders/site/stream";
import { stationDomains } from "./domains";
import { address, directions, itemKey, noise, siteIssue, measuredBay } from "./lattice";
import type {
  Cell,
  SiteItem,
  SiteLink,
  SitePlacement,
  SitePlan,
  SitePopulation,
  SiteRequest,
  SiteResult,
} from "./model";
import { featherEarthwork, needsLanding } from "./relief";
import { gradeChannels } from "./flow";
import { crossingScopes } from "./reaches";
import { routeSite } from "./roads";
import { riverBanks, contradictoryCrossing } from "./crossings";
import {
  freshTerrainTrials,
  makeTerrain,
  readPaint,
  requiresCover,
  type Paint,
  type Terrain,
} from "./terrain";
import { prepareSiteTrialVerifier, verifySite } from "./verify";

type Turn = SitePlacement["turn"];
interface Choice {
  placed: SitePlacement;
  body: number[];
  level: number[];
  port: number;
  rear?: number;
  wet: number[];
}

/** @param a - First centre. @param b - Second centre in the same survey.
 * @returns L1 distance in cells, including any fractional contact offsets. */
const separation = (a: Cell, b: Cell) =>
  distance(
    { kind: "point", position: a },
    { kind: "point", position: b },
    { metric: "manhattan", unit: "cell" },
  );

/** Joint discrete search in one realized terrain variant. Each failed road set returns to the
 * same footprint/orientation choice. No tentative mutation crosses variant or publication.
 * @param r - Resolved roles and ordered hard constraints. @param terrain - Terrain alternative.
 * @param input - Hard survey paint. @param trial - Reproducible trial. @param budget - Shared work.
 * @param domains - Necessary bounds on raw station centres for the current offer assignment.
 * @param until - Per-variant fair share of the overall quota, ensuring terrain can also backtrack.
 * @param extents - Measured local stock bounds in metres.
 * @param registry - Exact installed stock, contact and survey readers.
 * @param verifyTrial - Local search-owned verifier, not the final independent World proof.
 * @param gap - Records a candidate's missing physical evidence without cutting other branches.
 * @param observation - Protected terrain and existing owners for this survey.
 * @param accept - Optional downstream physical check on each locally verified candidate.
 * @returns A checked geometric plan if one is found before the variant allowance. */
function assign(
  r: SiteRequest,
  terrain: Terrain,
  input: readonly Paint[],
  trial: number,
  budget: SpatialBudget,
  domains: NonNullable<ReturnType<typeof stationDomains>>,
  until: number,
  extents: ReadonlyMap<string, SiteBounds>,
  registry: SiteStockRegistry,
  verifyTrial: (plan: SitePlan) => boolean,
  gap: (reason: AssessmentGap) => void,
  observation?: SiteObservation,
  accept?: (plan: SitePlan) => boolean,
): SitePlan | undefined {
  const measured = interiorFloors(r, registry, budget);
  if (!measured) return;
  const floors = measured;
  const gradeRetry = observation
    ? undefined
    : {
        until,
        exhausted() {
          gap(new AssessmentGap("BudgetExceeded"));
        },
      };
  const byId = new Map(r.items.map((i) => [i.id, i]));
  // Local necessary support on this measured pair, not a constraint on
  // another provider for either endpoint. Never infer a contradiction
  // about other assignments, occupied surveys or unavailable measurements.
  if (!observation)
    for (const item of r.items) {
      if (!item.bay || !admitsInset(item, registry)) continue;
      budget.spend(6); // Three relative poses, two banks each.
      if (
        !mayReachBank(
          byId.get(item.bay.owner),
          floors.get(item.id),
          extents.get(item.id),
          r.cellSize,
        )
      )
        throw new UnsupportedBank();
    }
  const retained = new Map(observation?.plan.placed.map((piece) => [piece.id, piece]));
  const blocked = new Set(observation?.blocked);
  const selections = r.features?.length
    ? prepareFeatures(
        r,
        terrain,
        input,
        trial,
        budget,
        extents,
        observation && (observation.plan.patches ?? []),
      )
    : undefined;
  if (r.features?.length && !selections) return;
  const paint = selections?.paint ?? input;
  const { size } = r,
    count = size * size,
    occupied = new Int16Array(count),
    access = new Int16Array(count),
    wetUse = new Uint16Array(count),
    choices = new Map<string, Choice>();
  const allowed = new Map(
    r.items.filter((i) => i.allowedCells).map((i) => [i.id, new Set(i.allowedCells)]),
  );
  const locks = new Float64Array(count).fill(NaN),
    connected = new Set<string>(),
    demanded = demandedLandings(r.links),
    links = new Map<string, SiteLink[]>(),
    coOccupantLinks = new Map<string, SiteLink[]>();
  const projected = new Map<string, SitePopulation>();
  for (const group of r.populations ?? [])
    if (group.occupied)
      for (const id of group.ids) if (measuredBay(byId.get(id), registry)) projected.set(id, group);
  const items = [...r.items].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const link of r.links) {
    const host = byId.get(link.from)?.bay?.owner;
    // This continuation concerns actual co-occupants. A structural link to
    // the support itself, an exterior connection or a different owner keeps
    // the original search and probe accounting.
    const shareOwner =
      host !== undefined &&
      host === byId.get(link.to)?.bay?.owner &&
      link.from !== link.to &&
      link.kind !== "connect";
    for (const id of new Set([link.from, link.to])) {
      const refs = links.get(id) ?? [];
      refs.push(link);
      links.set(id, refs);
      if (link.kind === "connect") connected.add(id);
      if (shareOwner) {
        budget.spend();
        const peers = coOccupantLinks.get(id) ?? [];
        peers.push(link);
        coOccupantLinks.set(id, peers);
      }
    }
  }
  for (let i = 0; i < count; i++) {
    const h = paint[i]?.height;
    const fixed = observation?.plan.tiles[i]?.y;
    if (fixed !== undefined) locks[i] = fixed;
    else if (h !== undefined) locks[i] = h * r.relief;
  }
  // A via route can never join entrances on the same bank. Reject a placement
  // at its actual turn-dependent doorway before the expensive full routing step.
  // Do not infer bank from the centre: a supported water role can reach either shore.
  const viaBanks = new Map<string, Uint8Array>();
  if (r.links.some((l) => l.via !== undefined)) {
    // Each river partitions the terrain once, regardless of how many crossings use it.
    const labels = new Map<number, Uint8Array>();
    for (const { id, ordinal } of crossingScopes(r)) {
      const path = terrain.rivers[ordinal];
      if (!path) return;
      const banks = labels.get(ordinal) ?? riverBanks(path, size, budget);
      labels.set(ordinal, banks);
      viaBanks.set(id, banks);
    }
  }
  const looksClear = (i: number) => {
    const p = paint[i],
      t = terrain.tiles[i];
    return (
      p &&
      t &&
      !t.excluded &&
      !blocked.has(i) &&
      !requiresCover(p) &&
      (!observation || (t.vegetation === 0 && t.rock === 0))
    );
  };
  const wet = (i: number): boolean => !!terrain.tiles[i]?.water || !!wetUse[i];
  // Permission to generate terrain at an unpainted station does not override a hard dry
  // sample, an observed positive height or a port already held on another branch.
  const mayWet = (i: number) =>
    i >= 0 &&
    looksClear(i) &&
    !occupied[i] &&
    !access[i] &&
    !((locks[i] ?? 0) > 0) &&
    paint[i]?.water !== 0 &&
    (paint[i]?.height ?? 0) * r.relief === 0 &&
    (paint[i]?.road ?? 0) === 0;
  const supports = (item: SiteItem, i: number, prepare: boolean) =>
    item.support === "water" ? wet(i) || (prepare && mayWet(i)) : !wet(i);
  const options = (item: SiteItem, at: Cell, turn: Turn, prepare: boolean): Choice | undefined => {
    const [x, z] = at,
      hx = ((turn % 2 ? item.depth : item.width) - 1) / 2,
      hz = ((turn % 2 ? item.width : item.depth) - 1) / 2,
      [x0, z0, x1, z1] = item.region ?? [0, 0, size - 1, size - 1];
    if (
      x - hx < x0 ||
      z - hz < z0 ||
      x + hx > x1 ||
      z + hz > z1 ||
      !admitsCentre(item.centreMask, z * size + x)
    )
      return;
    const [dx, dz] = directions[turn];
    // A contact consumes the next cell on the inward side, leaving the
    // outward approach free. Filter against a fixed peer before descending.
    const peer = item.joint && choices.get(item.joint.peer)?.placed;
    if (item.joint) {
      const other = byId.get(item.joint.peer);
      if (!other || other.joint?.peer !== item.id) return;
      const pos = peer?.at ?? other.pin;
      if (pos && (pos[0] !== x - dx || pos[1] !== z - dz)) return;
      if (peer && !faces(directions[peer.turn], [-dx, -dz], 0)) return;
      const target = address(x - dx, z - dz, size);
      if (target < 0 || (!peer && (occupied[target] || access[target] || !looksClear(target))))
        return;
    }
    const port =
      item.entrance || item.joint || connected.has(item.id)
        ? address(x + dx * (hx + 1), z + dz * (hz + 1), size)
        : -1;
    const opposed = registry.form(item.form)?.approaches === "opposed/v1";
    const rear = opposed ? address(x - dx * (hx + 1), z - dz * (hz + 1), size) : undefined;
    if (rear !== undefined) {
      budget.spend();
      if (
        rear < 0 ||
        rear === port ||
        !looksClear(rear) ||
        occupied[rear] ||
        access[rear] ||
        wet(rear) ||
        (demanded.rear.has(item.id) && paint[rear]?.road === 0)
      )
        return;
    }
    // Negative entries are single-owner landing leases. Historical
    // doors may still share each other's ordinary positive counters.
    if (
      (item.entrance || item.joint || connected.has(item.id)) &&
      (port < 0 ||
        !looksClear(port) ||
        occupied[port] ||
        (opposed ? access[port] : (access[port] ?? 0) < 0) ||
        wet(port) ||
        (demanded.front.has(item.id) && paint[port]?.road === 0))
    )
      return;
    if (viaBanks.size)
      for (const link of links.get(item.id) ?? []) {
        if (!link.via) continue;
        budget.spend();
        const banks = viaBanks.get(link.via);
        const opposite = choices.get(link.from === item.id ? link.to : link.from)?.port;
        if (!banks?.[port] || (opposite !== undefined && banks[port] === banks[opposite])) return;
      }
    const body: number[] = [],
      mask = allowed.get(item.id);
    let fixed = port >= 0 ? (locks[port] ?? NaN) : NaN;
    budget.spend((2 * hx + 1) * (2 * hz + 1));
    for (let b = z - hz; b <= z + hz; b++)
      for (let a = x - hx; a <= x + hx; a++) {
        const i = b * size + a;
        if (
          (mask && !mask.has(i)) ||
          !looksClear(i) ||
          occupied[i] ||
          access[i] ||
          (paint[i]?.road ?? 0) > 0 ||
          !supports(item, i, prepare)
        )
          return;
        const h = locks[i] ?? NaN;
        if (!Number.isNaN(h)) {
          if (!Number.isNaN(fixed) && Math.abs(h - fixed) > 1e-8) return;
          fixed = h;
        }
        body.push(i);
      }
    // Terrain triangles interpolate between stations. Grading only the occupied
    // centres lets a neighbouring slope pierce a bed, platform or outer wall.
    // A one-station apron fixes the vertices of all incident ground quads.
    // It constrains elevation only: neighbouring sites may share these vertices.
    const level = [...body];
    if (item.support === "land") {
      budget.spend(4 * (hx + hz + 2));
      for (let v = z - hz - 1; v <= z + hz + 1; v++) {
        for (let u = x - hx - 1; u <= x + hx + 1; u++) {
          if (Math.abs(u - x) <= hx && Math.abs(v - z) <= hz) continue;
          const i = address(u, v, size);
          if (i < 0) continue;
          const h = wet(i) ? 0 : (locks[i] ?? NaN);
          if (!Number.isNaN(h)) {
            if (!Number.isNaN(fixed) && Math.abs(h - fixed) > 1e-8) return;
            fixed = h;
          }
          level.push(i);
        }
      }
      if (port >= 0 && needsLanding(registry, item)) {
        // The usual apron ends at the entrance station. A capsule standing
        // there also overlaps the *outward* triangles. Lock exactly their
        // three outer vertices; a conflicting pin must reopen the placement
        // instead of leaving a valid-looking, physically unusable opening.
        budget.spend(opposed ? 12 : 3);
        for (const sign of opposed ? [1, -1] : [1])
          for (let k = -1; k <= 1; ++k) {
            const i = address(
              x + sign * dx * (hx + 2) + dz * k,
              z + sign * dz * (hz + 2) - dx * k,
              size,
            );
            if (
              opposed &&
              (i < 0 ||
                wet(i) ||
                wet(
                  address(
                    x + sign * dx * (hx + 1) + dz * k,
                    z + sign * dz * (hz + 1) - dx * k,
                    size,
                  ),
                ))
            )
              return;
            if (i < 0) continue;
            const h = wet(i) ? 0 : (locks[i] ?? NaN);
            if (Number.isFinite(h)) {
              if (!Number.isNaN(fixed) && Math.abs(h - fixed) > 1e-8) return;
              fixed = h;
            }
            level.push(i);
          }
      }
    } else if (port >= 0) level.push(port);
    if (peer) {
      if (!Number.isNaN(fixed) && Math.abs(peer.y - fixed) > 1e-8) return;
      fixed = peer.y;
    }
    if (item.support === "water" && !Number.isNaN(fixed) && fixed !== 0) return;
    // A connected foundation can be graded. Match its external path
    // station to avoid doubling the slope at a single-cell approach.
    const levelAt = connected.has(item.id) && port >= 0 ? port : z * size + x;
    const landing = connected.has(item.id) ? terrain.landing : undefined;
    const y =
      item.support === "water"
        ? 0
        : Number.isNaN(fixed)
          ? (landing ?? terrain.tiles[levelAt]?.y ?? 0)
          : fixed;
    let pocket: number[] = [];
    if (prepare) {
      // A constructed berth has an actual wetted backing beyond the hull, while its
      // outward access remains dry. Only its supporting footprint can nominate this work.
      if (body.every((i) => wet(i))) return;
      const back = address(x - dx * (hx + 1), z - dz * (hz + 1), size);
      if (back < 0 || (!wet(back) && !mayWet(back))) return;
      pocket = [...body, back];
    }
    const placed = sitePlacement(item, at, turn, y);
    const measured = extents.get(item.id);
    if (!measured) return;
    const shared: number[] = [];
    const spill = stockSpill(placed, measured, r.cellSize, size, mask, port, shared);
    if (!spill) return;
    for (const i of spill) {
      budget.spend();
      if (!looksClear(i) || occupied[i] || access[i] || (paint[i]?.road ?? 0) > 0) return;
      body.push(i);
    }
    // Coverage predicates apply after the oriented physical reservation is known.
    if (selections && !selections.fits(item.id, shared.length ? [...body, ...shared] : body))
      return;
    if (item.joint) {
      const centre = siteCentre(placed, r.cellSize);
      for (const link of links.get(item.id) ?? []) {
        const from = link.from === item.id ? centre : position(link.from),
          to = link.to === item.id ? centre : position(link.to);
        if (from && to && !sitePoseRelation(link, from, to)) return;
      }
    }
    return { placed, body, level, port, ...(rear !== undefined && { rear }), wet: pocket };
  };
  const position = (id: string): Cell | undefined => {
    const entry = choices.get(id)?.placed;
    return entry ? siteCentre(entry, r.cellSize) : byId.get(id)?.pin;
  };
  const anchors = (item: SiteItem, prepare: boolean) => {
    const seed = itemKey(item.id, r.seed ^ Math.imul(trial, 120139)),
      incident = links.get(item.id) ?? [];
    const candidates: { at: Cell; rank: number }[] = [];
    const bounds = domains.get(item.id);
    if (!bounds) return candidates;
    let [x0, z0, x1, z1] = bounds;
    // Round outwards because a previously placed centre can be fractional.
    // The final checks still enforce the exact metric and oriented footprint.
    const intersect = ([x, z]: Cell, radius: number) => {
      x0 = Math.max(x0, Math.floor(x - radius));
      z0 = Math.max(z0, Math.floor(z - radius));
      x1 = Math.min(x1, Math.ceil(x + radius));
      z1 = Math.min(z1, Math.ceil(z + radius));
    };
    // Siblings are fixed for this entire enumeration. Unbound edges become
    // measurable when visiting their second endpoint, including on backtrack.
    budget.spend(incident.length);
    const relative = incident.filter((link) => {
      if (link.from === link.to) return true;
      const other = position(link.from === item.id ? link.to : link.from);
      if (!other) return false;
      // Joint centres move with orientation. For a free centre the
      // Manhattan ball always fits inside this box.
      if (link.kind === "near" && !item.joint) intersect(other, link.distance);
      return true;
    });
    // The offset is applied inside the pair of adjacent reservations.
    // Constrain the raw lattice cells here and check the final poses in options.
    if (item.joint) {
      const peer = choices.get(item.joint.peer)?.placed.at ?? byId.get(item.joint.peer)?.pin;
      if (peer) intersect(peer, 1);
    }
    if (item.pin) intersect(item.pin, 0);
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        budget.spend();
        const at: Cell = [x, z],
          idx = z * size + x;
        if (
          !admitsCentre(item.centreMask, idx) ||
          (allowed.has(item.id) && !allowed.get(item.id)?.has(idx)) ||
          !looksClear(idx) ||
          occupied[idx] ||
          access[idx] ||
          (paint[idx]?.road ?? 0) > 0 ||
          !supports(item, idx, prepare)
        )
          continue;
        budget.spend(relative.length);
        let score = noise(seed ^ Math.imul(idx, 131071)),
          ok = true;
        if (prepare) {
          // Extend the observed shore before cutting a separate local water pocket.
          const touches = directions.some(([a, b]) => wet(address(x + a, z + b, size)));
          score += (touches ? 0 : 2) + (terrain.tiles[idx]?.y ?? 0) / (r.relief || 1);
        }
        for (const link of relative) {
          const from = link.from === item.id ? at : position(link.from),
            to = link.to === item.id ? at : position(link.to);
          if (!from || !to) continue;
          if (!item.joint && !sitePoseRelation(link, from, to)) {
            ok = false;
            break;
          }
          if (link.kind === "connect") score += separation(from, to).value / (size * 1.35);
        }
        if (ok) candidates.push({ at, rank: score });
      }
    return candidates.sort((a, b) => a.rank - b.rank);
  };
  const finish = () => {
    budget.spend(count);
    const tiles = terrain.tiles.map((t) => ({ ...t })),
      ports = new Map<string, number>(),
      returns = new Map<string, number>(),
      placed: SitePlacement[] = [],
      preparedWater: string[] = [...(observation?.plan.preparedWater ?? [])];
    for (let i = 0; i < count; i++) {
      const t = tiles[i];
      if (t && wetUse[i]) {
        t.water = true;
        t.y = 0;
        t.vegetation = 0;
        t.rock = 0;
      }
    }
    for (const item of items) {
      const ch = choices.get(item.id);
      if (!ch) return;
      placed.push(ch.placed);
      if (ch.wet.length) preparedWater.push(item.id);
      if (ch.port >= 0) ports.set(item.id, ch.port);
      if (ch.rear !== undefined) returns.set(item.id, ch.rear);
      for (const i of ch.level) {
        const t = tiles[i];
        if (t) t.y = ch.placed.y;
      }
      for (const i of ch.port < 0
        ? ch.body
        : ch.rear === undefined
          ? [...ch.body, ch.port]
          : [...ch.body, ch.port, ch.rear]) {
        const t = tiles[i];
        if (t) {
          t.vegetation = 0;
          t.rock = 0;
        }
      }
    }
    const transport = routeSite(
      r,
      tiles,
      paint,
      occupied,
      locks.slice(),
      ports,
      budget,
      observation?.plan,
      terrain.rivers,
      returns,
      gradeRetry,
    );
    if (!transport) return;
    if (registry.landscape && !observation) featherEarthwork(r, tiles, locks, budget);
    const plan = {
      size,
      cellSize: r.cellSize,
      seed: r.seed,
      style: r.style,
      tiles,
      placed,
      ...(preparedWater.length ? { preparedWater } : {}),
      ...(selections?.patches.length && { patches: selections.patches }),
      ...transport,
      rivers: terrain.rivers,
      lakes: terrain.lakes,
    };
    if (registry.landscape?.drainage && !observation)
      gradeChannels(r, plan, tiles, budget, registry);
    try {
      if (
        !verifyTrial(plan) ||
        (observation && !preservesSite(r, plan, observation, registry, budget))
      )
        return;
    } catch (error) {
      if (
        !(error instanceof AssessmentGap) ||
        (error.reason !== "Unsupported" &&
          error.reason !== "IncompleteContext" &&
          error.reason !== "BudgetExceeded")
      )
        throw error;
      // An independently bounded reader may only be required at this
      // location. Retire the provisional placement without refunding work.
      // The enclosing SpatialBudget throws a distinct sentinel and never
      // takes this branch, nor does an expired attempt.
      gap(error);
      return;
    }
    // A downstream reader can reject this closed placement. The placement
    // iterator unwinds its reservations and continues on the same terrain.
    if (accept?.(plan) === false) return;
    return plan;
  };
  const select = () => {
    // Pins, small regions, scarce habitats and relatives already bound reduce the next domain.
    const weight = (item: SiteItem) => {
      if (retained.has(item.id)) return -1;
      // A placed mate fixes both the adjacent cell and the opposite facing.
      // Test that single possibility before branching on unrelated stations.
      // A blocked approach then backtracks to the choice that imposed it.
      if (item.joint && choices.has(item.joint.peer)) return 0;
      const [x, z, xx, zz] = item.region ?? [0, 0, size - 1, size - 1];
      budget.spend(links.get(item.id)?.length ?? 0);
      const bound = (links.get(item.id) ?? []).filter((l) =>
        position(l.from === item.id ? l.to : l.from),
      ).length;
      return (
        ((item.pin ? 0.00001 : (xx - x + 1) * (zz - z + 1)) *
          (item.support === "water" ? 0.1 : 1)) /
        (item.width *
          item.depth *
          (1 + bound * 4 + (selections?.byRole.get(item.id)?.length ?? 0) * 12))
      );
    };
    let next: SiteItem | undefined,
      smallest = Infinity;
    for (const item of items)
      if (!choices.has(item.id) && (!item.bay || choices.has(item.bay.owner))) {
        const w = weight(item);
        if (w < smallest) {
          next = item;
          smallest = w;
        }
      }
    return next;
  };
  function* candidates(next: SiteItem) {
    const fixed = retained.get(next.id),
      exact = requiredAccessTurn(next);
    if (fixed && exact !== undefined && fixed.turn !== exact) return;
    if (next.bay) {
      // A supported body consumes space on its actual owner, never a second
      // terrain column. If the nested search fails, the same reversible stack
      // revisits the support pose, road layout and eventually provider choice.
      const parent = choices.get(next.bay.owner)?.placed,
        floor = floors.get(next.id);
      const bounds = extents.get(next.id);
      if (!parent || !floor || !bounds || connected.has(next.id)) return;
      const hx = ((parent.turn % 2 ? parent.depth : parent.width) - 1) / 2;
      const hz = ((parent.turn % 2 ? parent.width : parent.depth) - 1) / 2;
      const others = [...choices.values()].map((entry) => entry.placed);
      const incident = coOccupantLinks.get(next.id);
      if (incident) budget.spend(incident.length);
      // Existing branch reservations are immutable for this iteration. An
      // unplaced peer, even one with an authored station, is not yet evidence
      // of its transformed pose. Leave it for the next endpoint or F11.
      const bound = incident?.flatMap((link) => {
        const source = link.from === next.id;
        const peer = choices.get(source ? link.to : link.from)?.placed;
        return peer ? [{ link, source, centre: siteCentre(peer, r.cellSize) }] : [];
      });
      const pin = fixed?.at ?? next.pin,
        locked = fixed?.turn ?? exact,
        turns = locked === undefined ? ([0, 1, 2, 3] as const) : [locked];
      const [left, back, right, front] = next.region ?? [0, 0, size - 1, size - 1];
      // Retain the whole-cell search order. A second pass under a
      // measured grant pays for every anchor and every orientation
      // against the same trial allowance, never a fresh nested quota.
      for (const inset of interiorPhases(next, registry, fixed))
        for (let z = parent.at[1] - hz; z <= parent.at[1] + hz; z++)
          for (let x = parent.at[0] - hx; x <= parent.at[0] + hx; x++) {
            budget.spend();
            if (
              (pin && (x !== pin[0] || z !== pin[1])) ||
              x < left ||
              x > right ||
              z < back ||
              z > front ||
              !admitsCentre(next.centreMask, x + size * z) ||
              (next.allowedCells && !allowed.get(next.id)?.has(x + size * z))
            )
              continue;
            for (const turn of turns) {
              if (budget.used >= until) return;
              budget.spend(1 + others.length + floor.obstacles.length);
              if (next.joint) {
                const peer = choices.get(next.joint.peer)?.placed;
                const [dx, dz] = directions[turn];
                if (
                  peer &&
                  (peer.at[0] !== x - dx || peer.at[1] !== z - dz || (peer.turn + 2) % 4 !== turn)
                )
                  continue;
              }
              const placed: SitePlacement = {
                ...next,
                at: [x, z],
                turn,
                y: parent.y + floor.y - bounds.min[1],
                ...(inset && { interiorInset: true as const }),
              };
              if (bound?.length) {
                budget.spend(bound.length);
                // Compare actual centres, not the raw cells. A paired body
                // or authorized quarter inset can straddle an exact distance
                // cutoff. Keep only certain negatives here; no geometry or
                // later dependency check is excused by this comparison.
                const here = siteCentre(placed, r.cellSize);
                if (
                  bound.some(
                    ({ link, source, centre }) =>
                      !(source
                        ? sitePoseRelation(link, here, centre)
                        : sitePoseRelation(link, centre, here)),
                  )
                )
                  continue;
              }
              if (!fitsInterior(placed, parent, others, floor, extents, r)) continue;
              // Prune an overfull projection before choosing the next unrelated
              // body. The final reader independently rebuilds the entire group.
              const group = projected.get(next.id);
              if (
                group &&
                !coversFloor(
                  group,
                  (id) => (id === next.id ? placed : choices.get(id)?.placed),
                  extents,
                  r,
                  registry,
                  budget,
                )
              )
                continue;
              yield { placed, body: [], level: [], port: -1, wet: [] };
            }
          }
      return;
    }
    if (fixed) {
      // Reinsert the exact observed transform before considering any free assignment.
      // A pinned existing stock item may have an asymmetric overhang or a subcell mate.
      yield options(next, fixed.at, fixed.turn, false);
      return;
    }
    const key = itemKey(next.id, r.seed ^ trial),
      needsPort = next.entrance || next.joint || connected.has(next.id);
    const bounds = extents.get(next.id);
    const projectsOutside =
      bounds &&
      (Math.max(-bounds.min[0], bounds.max[0]) > (next.width * r.cellSize) / 2 ||
        Math.max(-bounds.min[2], bounds.max[2]) > (next.depth * r.cellSize) / 2);
    // Without a directional frontage the other sides of a square yield the same footprint.
    for (const prepare of next.support === "water" ? [false, true] : [false]) {
      const turnCount =
        needsPort || prepare || projectsOutside ? 4 : next.width === next.depth ? 1 : 2;
      for (const { at } of anchors(next, prepare)) {
        if (exact !== undefined) {
          if (budget.used >= until) return;
          yield options(next, at, exact, prepare);
          continue;
        }
        const phase = Math.floor(noise(key ^ (at[1] * size + at[0])) * 4);
        for (let ord = 0; ord < turnCount; ord++) {
          if (budget.used >= until) return;
          yield options(next, at, ((ord + phase) % 4) as Turn, prepare);
        }
      }
    }
  }
  const result = searchPlacements<SiteItem, Choice, SitePlan>({
    count: items.length,
    // Each charged anchor emits at most four orientations. The shared allowance
    // remains authoritative for terrain, contacts, grading and route work.
    limit: 4 * until,
    depleted: () => budget.used >= until,
    select,
    candidates,
    reserve(next, ch) {
      choices.set(next.id, ch);
      const footprint = ch.level;
      const prior = footprint.map((i) => locks[i] ?? NaN);
      for (const i of ch.body) occupied[i] = 1;
      for (const i of ch.wet) wetUse[i] = (wetUse[i] ?? 0) + 1;
      if (ch.rear !== undefined) access[ch.rear] = access[ch.port] = -1;
      else if (ch.port >= 0) access[ch.port] = (access[ch.port] ?? 0) + 1;
      for (const i of footprint) locks[i] = ch.placed.y;
      return () => {
        footprint.forEach((i, k) => {
          locks[i] = prior[k] ?? NaN;
        });
        if (ch.rear !== undefined) access[ch.rear] = access[ch.port] = 0;
        else if (ch.port >= 0) access[ch.port] = (access[ch.port] ?? 0) - 1;
        for (const i of ch.body) occupied[i] = 0;
        for (const i of ch.wet) wetUse[i] = (wetUse[i] ?? 0) - 1;
        choices.delete(next.id);
      };
    },
    finish,
  });
  return result.kind === "Proposed" ? result.value : undefined;
}

// A proof scoped only to this exact role pair and its measured local
// envelope. No terrain retry can change it; a new supplier still can.
class UnsupportedBank extends Error {}

/** Bounded CPU specialist. The caller owns semantic expansion, the survey frame and commit.
 * @param request - Fully resolved inputs. @param options - Cumulative probe allowance and optional cancellation.
 * @returns A detached independently checked plan or a classified unresolved result. Finite
 * sampling failure never proves a contradiction over all possible world layouts. */
export function solveSite(
  request: SiteRequest,
  options: {
    signal?: AbortSignal;
    maxWork?: number;
    stock?: SiteStockRegistry;
    observation?: SiteObservation;
    /** @param plan - Locally verified provisional layout, never a World mutation.
     * @returns Whether this exact layout can satisfy the bounded dependent operation. */
    acceptCandidate?: (plan: SitePlan) => boolean;
    trace?: Parameters<typeof negotiateSite>[7];
  } = {},
): SiteResult {
  const registry = options.stock ?? defaultSiteStock;
  const issue = siteIssue(request, registry);
  if (issue) return { kind: "Unresolved", reason: "Unsupported", detail: issue };
  const max = options.maxWork ?? 2_000_000;
  if (!Number.isSafeInteger(max) || max < 0 || max > 20_000_000)
    return { kind: "Unresolved", reason: "Unsupported", detail: "Invalid site work allowance" };
  const budget = new SpatialBudget(max, options.signal);
  try {
    budget.spend();
    const conflict = contradictoryCrossing(request, budget);
    if (conflict !== undefined)
      return {
        kind: "Unresolved",
        reason: "RejectedAssignment",
        detail: "Cannot alternate banks on the requested crossing cycle: " + conflict,
      };
    const paint = readPaint(request);
    if (typeof paint === "string")
      return { kind: "Unresolved", reason: "RejectedAssignment", detail: paint };
    const observed = options.observation;
    if (
      observed &&
      (observed.plan.seed !== request.seed ||
        observed.plan.size !== request.size ||
        observed.plan.cellSize !== request.cellSize ||
        !lockObservedPaint(paint, observed, request))
    )
      return {
        kind: "Unresolved",
        reason: "RejectedAssignment",
        detail: "Retained survey differs from the requested field",
      };
    const domains = stationDomains(request, paint, budget, registry);
    if (!domains)
      return {
        kind: "Unresolved",
        reason: "RejectedAssignment",
        detail: "Contradictory spatial bounds, route components or pinned support",
      };
    // The optional whole-domain proof has a small share of what remains.
    // It must never turn an unfinished scan into a geometric refusal.
    if (!observed)
      requireHardDetachedBearing(
        request,
        paint,
        registry,
        budget,
        domains,
        Math.min(4096, Math.floor((max - budget.used) / 32)),
      );
    const extents = new Map<string, SiteBounds>();

    for (const item of request.items) {
      const bounds = stockExtents(
        item,
        request.cellSize,
        request.seed,
        () => {
          budget.spend();
        },
        registry,
      );
      if (!bounds)
        return { kind: "Unresolved", reason: "Unsupported", detail: "Missing stock geometry" };
      extents.set(item.id, bounds);
    }
    // Each sample is a candidate for one bounded surface operation. A rejected
    // downstream placement revisits the producer without changing any hard input.
    let missing: AssessmentGap | undefined;
    const remember = (error: AssessmentGap) => {
      if (!missing || strongerTrialFailure(missing.reason, error.reason) !== missing.reason)
        missing = error;
    };
    const socketUnavailable = registry.reportFittedGaps
      ? () => {
          remember(new AssessmentGap("IncompleteContext"));
        }
      : undefined;
    const verifyTrial = observed
      ? (plan: SitePlan) => verifySite(request, plan, registry, budget)
      : prepareSiteTrialVerifier(request, registry, budget);
    const negotiated = negotiateSite(
      request,
      budget,
      max,
      (trial) =>
        observed
          ? observedTerrain(observed.plan)
          : makeTerrain(request, paint, trial, budget, extents, registry.landscape),
      (field, trial, until) =>
        assign(
          request,
          field,
          paint,
          trial,
          budget,
          domains,
          until,
          extents,
          registry,
          verifyTrial,
          remember,
          observed,
          options.acceptCandidate,
        ),
      (plan) =>
        verifySite(request, plan, registry, undefined, undefined, socketUnavailable) &&
        (!observed || preservesSite(request, plan, observed, registry, budget)),
      observed ? 1 : freshTerrainTrials,
      options.trace,
    );
    if (negotiated.kind === "Unresolved" && negotiated.reason === "SearchExhausted" && missing)
      throw missing;
    return negotiated;
  } catch (error) {
    if (error instanceof UnsupportedBank)
      return {
        kind: "Unresolved",
        reason: "RejectedAssignment",
        detail: "No supported centre clear of the measured floor aisle for this supplier pair",
      };
    if (error instanceof SiteFloorBearingFailure)
      return {
        kind: "Unresolved",
        reason: error.reason,
        detail: "Missing or rejected native bearing in the assigned supporting owner",
      };
    if (error instanceof AssessmentGap)
      return {
        kind: "Unresolved",
        reason:
          error.reason === "Unsupported" || error.reason === "BudgetExceeded"
            ? error.reason
            : "IncompleteContext",
        detail: "Missing required survey evidence",
      };
    if (error !== budget.exhausted && !(options.signal?.aborted && error === options.signal.reason))
      throw error;
    return {
      kind: "Unresolved",
      reason: "BudgetExceeded",
      detail: options.signal?.aborted
        ? "Site search cancelled"
        : "Shared site probe allowance exhausted",
    };
  }
}
