import { type SpatialBudget, type SpatialWork, latticePath } from "@scenurgy/spatial-solver";
import type { SitePlan, SiteRequest } from "./model";
import { address, cell, directions } from "./lattice";
import { readPaint, requiresCover, type Paint, type Tile } from "./terrain";

import { siteBridgeLiftM, sitePathLiftM } from "./model";
import { crossingScopes } from "./reaches";
import { riverBanks } from "./crossings";
import { roadRise } from "./road-profile";
import { dryGradeChain, type DryGradeConflict } from "./grade-conflict";

/** Conservative prerequisite for another signed frontage trial. A local
 * road can open the rim through paint, routed links, or bridge bearings. The
 * optional signed feeder adds a producer, but needs a real local road root.
 * @param request - Hard survey input, before a free terrain or pose choice.
 * @param transport - The separately granted approach and exterior paving producers.
 * @param retained - Exact protected survey, when present.
 * @returns False only when a required district cannot receive a road from
 * any possible rim station. True leaves grade, contact and parcel feasibility
 * to the search. */
export function mayOpenRoadBoundary(
  request: SiteRequest,
  transport: { readonly feeders?: true; readonly avenues?: true; readonly connectors?: true },
  retained?: SitePlan,
): boolean {
  const paint = readPaint(request);
  if (typeof paint === "string") return true; // Let the survey report its own fault.
  const n = request.size;
  const hasRoad = paint.some((p) => (p.road ?? 0) > 0) || retained?.tiles.some((t) => t.road);
  // A painted wet station can commission a bridge with a new dry bearing.
  // Even without named crossings or links, leave those alternatives live.
  const canWet =
    request.rivers > 0 ||
    request.lakes > 0 ||
    request.items.some((item) => item.support === "water") ||
    paint.some((p) => (p.water ?? 0) > 0) ||
    retained?.tiles.some((t) => t.water);
  const canRoute =
    request.links.some((link) => link.kind === "connect") ||
    crossingScopes(request).length > 0 ||
    (hasRoad && (transport.feeders || canWet));
  const closed = directions.map(([dx, dz]) => {
    for (let k = 0; k < n; k++) {
      const x = dx === 0 ? k : dx > 0 ? n - 1 : 0,
        z = dz === 0 ? k : dz > 0 ? n - 1 : 0,
        i = z * n + x;
      const p = paint[i];
      if (
        retained?.tiles[i]?.road ||
        (p && p.road !== 0 && !p.exclude && !requiresCover(p) && (canRoute || (p.road ?? 0) > 0))
      )
        return false;
    }
    return true;
  });
  if (closed.every(Boolean)) return false;
  if (transport.avenues || transport.connectors) return true;
  // In the ordinary signed field a street can continue along its own side,
  // but never into a diagonal corner. A lane can bend across this full side;
  // do not use its current offset as a proof that the requested band is shut.
  return (
    request.frontages?.every((zone) =>
      directions.some(([dx, dz], i) => {
        if (closed[i]) return false;
        const axis = dx === 0 ? 1 : 0,
          cross = dx === 0 ? 0 : 1;
        return (
          ((dx || dz) < 0 ? zone.min[axis] < 0 : zone.end[axis] > n) &&
          zone.min[cross] < n &&
          zone.end[cross] > 0
        );
      }),
    ) ?? true
  );
}

/** @param request - Resolved fresh local survey, never an occupied amendment.
 * @param budget - Same account as the transport and geometry observers.
 * @returns False only when local paving can come from the exact positive paint.
 * Route links and bridge bearings are other producers; river/lake requests,
 * explicitly wet paint and prepared water supports may give them a bearing.
 * Nobody may interpret True as either a road or a viable connection. */
export function mayPaveBeyondPaint(request: SiteRequest, budget: SpatialBudget): boolean {
  budget.spend(1 + request.links.length + request.items.length + (request.features?.length ?? 0));
  if (
    request.rivers > 0 ||
    request.lakes > 0 ||
    request.crossings !== undefined ||
    request.links.some((link) => link.kind === "connect") ||
    request.items.some((item) => item.support === "water") ||
    request.features?.some(({ kind }) => kind === "river" || kind === "lake")
  )
    return true;
  // Fresh survey hard paint comes only from these normalized sparse marks.
  budget.spend(request.samples.length);
  return request.samples.some(({ layer, value }) => layer === "water" && value > 0);
}

/** Grade the entire connected road graph, including every incidental at-grade junction.
 * Upper/lower distance envelopes preserve exact fixed elevations and share one work quota.
 * @param r - Metric scale and elevation range. @param tiles - Reversible trial tiles.
 * @param locked - Exact height of paint, foundations and access stations (NaN elsewhere).
 * @param budget - Cumulative quota.
 * @param retainConflict - Whether this fresh scope can re-open optional roads.
 * @returns True on success. A failure may expose the detached lower envelope
 * for a conservative conflict proof, never a partially graded graph. */
function grade(
  r: SiteRequest,
  tiles: Tile[],
  locked: Float64Array,
  budget: SpatialWork,
  retainConflict: boolean,
): boolean | DryGradeConflict {
  const active: number[] = [],
    floor = new Float64Array(tiles.length),
    height = new Float64Array(tiles.length);
  // Dry locks are ground elevations; subtracting the common dry lift places
  // wet and dry stations in a single walking-height frame for propagation.
  const wetLock = siteBridgeLiftM - sitePathLiftM;
  const rises = [roadRise(r.cellSize, false, false), roadRise(r.cellSize, false, true), 0];
  let dry = retainConflict;
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    // Only the ordinary dry geometry can exclude optional stations on retry.
    // Check it alongside grading's existing pass, not in a second survey scan.
    if (dry && t?.water) dry = false;
    if (!t?.road) continue;
    active.push(i);
    const fixed = t.water ? wetLock : locked[i];
    floor[i] = fixed === undefined || Number.isNaN(fixed) ? 0 : fixed;
  }
  // Wet hubs have equal fixed heights. Dry edges carry positive bounds, and each
  // monotone update strictly improves the propagated value.
  // Ring storage bounds queued data even when many locks improve one distant neighbourhood.
  const spread = (values: Float64Array, downhill: boolean) => {
    const capacity = tiles.length,
      queue = new Uint32Array(capacity),
      pending = new Uint8Array(capacity);
    let read = 0,
      write = 0;
    for (const i of active) {
      queue[write++ % capacity] = i;
      pending[i] = 1;
    }
    while (read < write) {
      budget.spend(1);
      const i = queue[read++ % capacity] ?? 0;
      pending[i] = 0;
      const [x, z] = cell(i, r.size);
      for (const [dx, dz] of directions) {
        const j = address(x + dx, z + dz, r.size),
          old = values[j];
        const step = rises[Number(!!tiles[i]?.water) + Number(!!tiles[j]?.water)] ?? 0,
          next = (values[i] ?? 0) + (downhill ? step : -step);
        if (
          !tiles[j]?.road ||
          old === undefined ||
          (downhill ? next >= old - 1e-10 : next <= old + 1e-10)
        )
          continue;
        values[j] = next;
        if (!pending[j]) {
          queue[write++ % capacity] = j;
          pending[j] = 1;
        }
      }
    }
  };
  spread(floor, false);
  for (const i of active) {
    const t = tiles[i],
      fixed = t?.water ? wetLock : (locked[i] ?? NaN),
      minimum = floor[i] ?? 0;
    if (!t) return false;
    if (!Number.isNaN(fixed) && fixed + 1e-7 < minimum) return dry ? { low: i, floor } : false;
    height[i] = Number.isNaN(fixed) ? Math.max(minimum, t.y) : fixed;
  }
  spread(height, true);
  for (const i of active) {
    const t = tiles[i];
    if (t && !t.water) t.y = height[i] ?? 0;
  }
  return true;
}

/** Additional bounded search within one fresh placement/terrain variant. */
interface GradeRetry {
  /** Absolute end of this field's existing spatial work share. */
  readonly until: number;
  /** Records that a local retry stopped with unexplored alternatives. */
  readonly exhausted: () => void;
}

/** At most eight fully rerouted assignments under the same fixed premises.
 * A later pose or field must still receive part of the original allowance. */
const gradeRouteAlternatives = 8;
const gradeRouteProbes = 16_384;

/** Reserve and route hard painted stations and directed link endpoints. Wet steps use one
 * straight edge all the way to the far dry bearing. Graph search never turns in open water.
 * @param r - Resolved links. @param tiles - Detached reversible terrain trial.
 * @param paint - Hard samples. @param occupied - Stock interiors, unavailable to transport.
 * @param locked - Foundation, entrance and paint heights. @param ports - Selected frontages.
 * @param budget - Shared work. @param retained - Immutable survey when extending an existing network.
 * @param rivers - Actual provisional stream witnesses, in named order before anonymous flows.
 * @param rears - Additional leased, oriented terminals. Never infer them from an owner name.
 * @param retry - Optional fresh field budget for reopening an actually conflicting dry route.
 * @returns False on failure. Success modifies only the detached tiles and returns any
 * required span identities for independent readback, absent for historical requests. */
export function routeSite(
  r: SiteRequest,
  tiles: Tile[],
  paint: readonly Paint[],
  occupied: Int16Array,
  locked: Float64Array,
  ports: ReadonlyMap<string, number>,
  budget: SpatialBudget,
  retained?: SitePlan,
  rivers: SitePlan["rivers"] = retained?.rivers ?? [],
  rears?: ReadonlyMap<string, number>,
  retry?: GradeRetry,
): false | Pick<SitePlan, "crossings"> {
  const { size } = r;
  const allows = (i: number) => {
    const t = tiles[i],
      p = paint[i];
    return (
      t !== undefined &&
      p !== undefined &&
      !t.excluded &&
      !occupied[i] &&
      p.road !== 0 &&
      !requiresCover(p)
    );
  };
  // All unpainted road producers below are reflected by mayPaveBeyondPaint.
  const added: number[] = [];
  const lay = (i: number) => {
    const t = tiles[i];
    if (t && !t.road) {
      added.push(i);
      t.road = true;
      t.bridge = t.water;
    }
  };
  // Only newly laid stations belong to this choice. A shared span survives
  // undoing a later candidate, and cover is cleared only after final grading.
  const undo = (mark: number) => {
    while (added.length > mark) {
      const t = tiles[added.pop() ?? -1];
      if (t) {
        t.road = false;
        t.bridge = false;
      }
    }
  };
  const shoreRise = roadRise(r.cellSize, false, true);
  const dryRise = roadRise(r.cellSize, false, false);
  const shoreFits = (i: number) => {
    const datum = locked[i] ?? NaN;
    return (
      Number.isNaN(datum) || Math.abs(datum + sitePathLiftM - siteBridgeLiftM) <= shoreRise + 1e-8
    );
  };
  const bearing = (wet: number, dx: number, dz: number, avoid?: ReadonlySet<number>) => {
    if (avoid?.has(wet)) return -1;
    const [x, z] = cell(wet, size);
    for (let k = 1; k < size; k++) {
      budget.spend();
      const j = address(x + dx * k, z + dz * k, size);
      if (!allows(j) || avoid?.has(j)) return -1;
      if (!tiles[j]?.water) return j;
    }
    return -1;
  };
  // Stable length ordering is only a preference. A later grade or connection
  // can rule out the shorter span even when its two endpoints are locally feasible.
  interface Travel {
    readonly name: string;
    readonly river: string;
    readonly banks: Uint8Array;
    readonly channel: ReadonlySet<number>;
  }
  const selected = new Map<string, { relation: Travel; span: number[] }>();
  const wetPaint: { at: number; choices: number[][]; users?: Travel }[] = [];
  for (let i = 0; i < tiles.length; i++) {
    // An observed span already has its real bearings. Re-solving that paint from
    // scratch might select the other axis and manufacture an unrequested road.
    if (retained?.tiles[i]?.road || (paint[i]?.road ?? 0) <= 0) continue;
    if (!allows(i)) return false;
    if (!tiles[i]?.water) {
      lay(i);
      continue;
    }
    const choices: number[][] = [];
    for (const [dx, dz] of [
      [1, 0],
      [0, 1],
    ] as const) {
      const a = bearing(i, -dx, -dz),
        b = bearing(i, dx, dz);
      if (a < 0 || b < 0 || !shoreFits(a) || !shoreFits(b)) continue;
      const path: number[] = [];
      for (let j = a; j <= b; j += dx || size) path.push(j);
      choices.push(path);
    }
    if (!choices.length) return false;
    wetPaint.push({ at: i, choices: choices.sort((a, b) => a.length - b.length) });
  }
  // A regional bridge is a disjunction of measured transverse spans, not a pin.
  // Try shared decks and shorter choices first. Stock, cover, dry grades, other
  // routes and other rivers may require another position or a different terrain trial.
  const labels = new Map<number, Uint8Array>();
  for (const feature of crossingScopes(r)) {
    const path = rivers[feature.ordinal];
    if (!path) return false;
    const scope = new Set(feature.allowedCells);
    const banks = labels.get(feature.ordinal) ?? riverBanks(path, size, budget);
    labels.set(feature.ordinal, banks);
    const prior = retained?.crossings?.find((span) => span.id === feature.id);
    if (r.crossings) budget.spend(path.length + scope.size + r.links.length);
    const choices: number[][] = [];
    const seen = new Set<number>();
    for (const [x, z] of path) {
      const i = address(x, z, size);
      if (!scope.has(i) || !allows(i)) continue;
      for (const [dx, dz] of [
        [1, 0],
        [0, 1],
      ] as const) {
        const a = bearing(i, -dx, -dz),
          b = bearing(i, dx, dz);
        if (
          a < 0 ||
          b < 0 ||
          !banks[a] ||
          !banks[b] ||
          banks[a] === banks[b] ||
          !shoreFits(a) ||
          !shoreFits(b) ||
          !scope.has(a) ||
          !scope.has(b)
        )
          continue;
        // Retained broad scopes leave the old choice fixed. A new road on the
        // same river may not silently move an existing crossing to a cheaper site.
        if (prior && (a !== address(...prior.start, size) || b !== address(...prior.end, size)))
          continue;
        const key = 2 * a + dx;
        if (seen.has(key)) continue;
        seen.add(key);
        const span: number[] = [];
        for (let j = a; j <= b; j += dx || size) span.push(j);
        if (span.every((j) => scope.has(j))) choices.push(span);
      }
    }
    if (!choices.length) return false;
    const users = r.links.filter((l) => l.via === feature.id);
    if (!users.length && !r.crossings) {
      if (choices.some((span) => span.every((i) => tiles[i]?.road))) continue;
      // Unlike paint there is no one station that, once reached, proves this goal.
      // A negative index never aliases a tile and forces selection of a complete span.
      wetPaint.push({ at: -1, choices: choices.sort((a, b) => a.length - b.length) });
      continue;
    }
    // A measured route and a measured span are not independent witnesses:
    // their endpoints must actually meet. Use unique door stations when
    // ranking candidate spans so a large population cannot blow up pair work.
    const approaches = new Set<number>();
    budget.spend(users.length);
    for (const link of users) {
      const from = ports.get(link.from),
        to = ports.get(link.to);
      if (
        from === undefined ||
        to === undefined ||
        !banks[from] ||
        !banks[to] ||
        banks[from] === banks[to]
      )
        return false;
      approaches.add(from);
      approaches.add(to);
    }
    const ranked = choices.map((span) => {
      const a = span[0] ?? -1,
        b = span.at(-1) ?? -1;
      let cost = span.length;
      budget.spend(approaches.size);
      for (const i of approaches) {
        const j = banks[i] === banks[a] ? a : b;
        cost +=
          Math.abs((i % size) - (j % size)) + Math.abs(Math.floor(i / size) - Math.floor(j / size));
      }
      return { span, cost };
    });
    wetPaint.push({
      at: -1,
      choices: ranked.sort((a, b) => a.cost - b.cost).map(({ span }) => span),
      users: {
        name: feature.id,
        river: feature.river,
        banks,
        channel: new Set(path.map(([x, z]) => address(x, z, size))),
      },
    });
  }
  // Historical pairs have passed connectivity on this exact road graph. Routing
  // them again could buy a shortcut at the expense of untouched ground. The final
  // independent component check still includes every retained pair.
  const known = new Set(retained?.placed.map((p) => p.id));
  const connections = r.links
    .filter(
      (l) =>
        l.kind === "connect" && (l.via !== undefined || !known.has(l.from) || !known.has(l.to)),
    )
    .map((l) => {
      const pair = [l.from, l.to].sort();
      // Canonical search order must preserve the side attached to each
      // role, even when lexicographic order reverses the submitted edge.
      const terminals =
        l.terminals && (pair[0] === l.from ? l.terminals : [l.terminals[1], l.terminals[0]]);
      return { pair, via: l.via, terminals };
    })
    .sort(
      (a, b) =>
        (a.pair[0] ?? "").localeCompare(b.pair[0] ?? "", "en") ||
        (a.pair[1] ?? "").localeCompare(b.pair[1] ?? "", "en") ||
        (a.via ?? "").localeCompare(b.via ?? "", "en") ||
        (a.terminals?.join("/") ?? "").localeCompare(b.terminals?.join("/") ?? "", "en"),
    );
  /** A via link stays on its own bank until reaching its selected bearing.
   * @param from - Exact departure station. @param to - Exact arrival station.
   * @param avoid - Channel of that route's already selected span.
   * @param work - Shared account, optionally narrowed by a dry retry.
   * @param omit - Optional transient dry-station exclusions for this exact attempt.
   * @returns Whether the proposed walk was laid on the private graph. */
  const walk = (
    from: number,
    to: number,
    avoid?: ReadonlySet<number>,
    work: SpatialWork = budget,
    omit?: ReadonlySet<number>,
  ) => {
    // The optional omissions constrain only speculative road stations.
    // Survey paint, grade locks and measured stock remain immutable.
    const allowed = omit ? (i: number) => allows(i) && !omit.has(i) : allows;
    if (!allowed(from) || !allowed(to) || tiles[from]?.water || tiles[to]?.water) return false;
    if (avoid && from === to) {
      lay(from);
      return true;
    }
    // A rerun also pays for the new dense path scratch, even when the
    // proven omission leaves the target unreachable after very few visits.
    if (omit) work.spend(tiles.length);
    const path = latticePath(
      { width: size, height: size },
      [from],
      (i) => i === to,
      (i, visit) => {
        const [x, z] = cell(i, size);
        for (const [dx, dz] of directions) {
          const j = address(x + dx, z + dz, size);
          if (!allowed(j)) continue;
          const t = tiles[j];
          if (!t) continue;
          if (t.water) {
            const end = bearing(j, dx, dz, avoid);
            if (end < 0 || !shoreFits(i) || !shoreFits(end)) continue;
            const length = Math.abs(end - i) / (dz === 0 ? 1 : size);
            // Existing decks are cheaper to share. Every intervening wet station is still checked.
            visit(end, length * (t.bridge ? 0.65 : 2.1));
          } else {
            const rise = Math.abs((locked[i] ?? NaN) - (locked[j] ?? NaN));
            if (rise > dryRise + 1e-8) continue;
            const base = tiles[i]?.y ?? 0,
              slope = Math.abs(t.y - base) / r.cellSize;
            visit(j, (t.road ? 0.48 : 1) + slope * 0.6 + t.rock * 0.35 + t.vegetation * 0.18);
          }
        }
      },
      work,
    );
    if (!path) return false;
    path.forEach(lay);
    return true;
  };
  /** @param work - The same charged phases used for all paths in this branch.
   * @param omit - Shared optional omissions; cannot suppress a required port.
   * @returns Whether the private graph carries a path for every requested pair.
   * Its combined height and physical support still need verification. */
  const connect = (work: SpatialWork = budget, omit?: ReadonlySet<number>) => {
    const joined = new Set<string>();
    for (const { pair, via, terminals } of connections) {
      const from = (terminals?.[0] === "rear" ? rears : ports)?.get(pair[0] ?? ""),
        to = (terminals?.[1] === "rear" ? rears : ports)?.get(pair[1] ?? "");
      if (from === undefined || to === undefined) return false;
      if (!via) {
        if (!walk(from, to, undefined, work, omit)) return false;
        continue;
      }
      const selectedSpan = selected.get(via);
      if (!selectedSpan) return false;
      const { relation, span } = selectedSpan;
      const a = span[0],
        b = span.at(-1);
      if (a === undefined || b === undefined) return false;
      for (const station of [from, to]) {
        // All route pairs over a common span share their approaches. One
        // search per distinct door is sufficient even for dense populations.
        const key = via + "/" + String(station);
        if (joined.has(key)) continue;
        if (
          !walk(
            station,
            relation.banks[station] === relation.banks[a] ? a : b,
            relation.channel,
            work,
          )
        )
          return false;
        joined.add(key);
      }
    }
    return true;
  };
  // A seeded least-cost walk still wins immediately when the whole paved
  // graph grades. The fallback only handles fresh, all-dry unsigned requests.
  // Wet support, named spans and occupied replay have separate path authority.
  const eligible =
    retry &&
    !retained &&
    !r.crossings &&
    !r.frontages?.length &&
    !wetPaint.length &&
    !r.rivers &&
    !r.lakes &&
    connections.length > 0;
  /** Start from the currently selected bearings and exact landings.
   * @returns Whether the complete private graph passes shared grading. */
  const connectAndGrade = () => {
    const mark = added.length;
    if (!connect()) return false;
    const result = grade(r, tiles, locked, budget, !!eligible);
    if (typeof result === "boolean") return result;
    if (!retry || added.length === mark) return false;
    let left = Math.min(gradeRouteProbes, Math.floor((retry.until - budget.used) / 4));
    const cap = Error("Dry-grade retry share");
    const work: SpatialWork = {
      spend(units) {
        if (units > left) {
          budget.spend(0); // Cancellation still outranks a local allowance.
          throw cap;
        }
        budget.spend(units);
        left -= units;
      },
    };
    const omit = new Set<number>();
    const seen = new Set<string>();
    let accepted = false;
    /** @param conflict - Measured conflict on the exact currently laid graph.
     * @param mandatory - Authored roads and all original physical landings.
     * @returns A new fully joined graded graph or a detached lost branch. */
    function retryChain(conflict: DryGradeConflict, mandatory: ReadonlySet<number>): boolean {
      const chain = dryGradeChain(conflict, tiles, locked, size, dryRise, work);
      if (!chain) return false;
      // All retained stations of this chain would induce the same impossible
      // maximum rise. Branch only on omitting optional road *occupation*,
      // never on altering the fixed heights or a required structural station.
      const choices = chain.filter((i) => !mandatory.has(i)).sort((a, b) => a - b);
      for (const i of choices) {
        work.spend(1 + omit.size);
        omit.add(i);
        const key = [...omit].sort((a, b) => a - b).join("/");
        if (!seen.has(key)) {
          if (seen.size === gradeRouteAlternatives) throw cap;
          seen.add(key);
          undo(mark);
          if (connect(work, omit)) {
            work.spend(tiles.length);
            const checked = grade(r, tiles, locked, work, true);
            if (checked === true || (checked !== false && retryChain(checked, mandatory)))
              return true;
          }
        }
        omit.delete(i);
      }
      return false;
    }
    try {
      work.spend(mark + ports.size + (rears?.size ?? 0));
      // Marked paint and all dependent approach/rear stations keep their
      // original authority, even if they already share a single physical rim.
      const mandatory = new Set([
        ...added.slice(0, mark),
        ...ports.values(),
        ...(rears?.values() ?? []),
      ]);
      accepted = retryChain(result, mandatory);
      return accepted;
    } catch (error) {
      if (error !== cap) throw error;
      retry.exhausted();
      return false;
    } finally {
      if (!accepted) undo(mark);
    }
  };
  // A road-paint demand can share a bridge; two distinct deck identities cannot.
  // Reserve both dry supports too, otherwise orthogonal runs could claim a common
  // footing. Already painted spans still compete for this independent reservation.
  const claimed = r.crossings ? new Uint8Array(tiles.length) : undefined;
  const choose = (index: number): boolean => {
    while (index < wetPaint.length && tiles[wetPaint[index]?.at ?? -1]?.bridge) index++;
    const paint = wetPaint[index];
    if (!paint) return connectAndGrade();
    if (
      !paint.users &&
      paint.at < 0 &&
      paint.choices.some((span) => span.every((i) => tiles[i]?.road))
    )
      return choose(index + 1);
    for (const span of paint.choices) {
      budget.spend(span.length);
      if (claimed && paint.users) {
        if (span.some((i) => claimed[i])) continue;
        for (const i of span) claimed[i] = 1;
      }
      const mark = added.length;
      span.forEach(lay);
      if (paint.users) selected.set(paint.users.name, { relation: paint.users, span });
      if (choose(index + 1)) return true;
      if (paint.users) {
        selected.delete(paint.users.name);
        if (claimed) for (const i of span) claimed[i] = 0;
      }
      undo(mark);
    }
    return false;
  };
  if (!choose(0)) return false;
  for (const i of added) {
    const t = tiles[i];
    if (t) {
      t.vegetation = 0;
      t.rock = 0;
    }
  }
  if (!r.crossings) return {};
  const crossings = [];
  for (const [id, { relation, span }] of selected) {
    const a = span[0],
      b = span.at(-1);
    if (a === undefined || b === undefined) return false;
    crossings.push({ id, river: relation.river, start: cell(a, size), end: cell(b, size) });
  }
  return { crossings };
}
