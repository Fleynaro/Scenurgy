import { foundationCut, seamCharge } from "./page-seam";
import { wallDemand } from "./wall-share";
import type { FrontSpan } from "./wall-read";
import { continuityOrder } from "./continuity";
import { gradeScopes, commonGrade } from "./side-grade";
import { promenadeSetback } from "./promenade";
import { commonRims } from "./urban-rim";
import { pairedDistricts, pairPotential } from "./urban-pairs";
import { streetChord } from "./street-chord";
import { spillsApron, infillDemand } from "./infill";
import { freezeData } from "@scenurgy/contracts";
import { stockSeed } from "../../builders/site/stream";
import { directions, noise } from "../lattice";
import { densePageOwnerLimit, frontierSide } from "../frontier";
import { parcelCells } from "../parcel";
import {
  frontageGroupLimit,
  plotId,
  regionIssue,
  type StreetPlot,
  type DistrictOutcome,
  type FrontageZone,
  type RegionContext,
} from "./contracts";
import {
  districtBlock,
  fitsDistrict,
  districtProof,
  serves,
  stockPageBytes,
  verifyDistricts,
  visitPad,
  withinLimits,
} from "./plots";
import type { Cell, SitePlacement } from "../model";
import { installedBlockStreets, installedDenseAuthor } from "./connection-identity";
import type { DistrictFit } from "./dense-proof";

export * from "./contracts";
export { verifyDistricts, visitPad } from "./plots";

/** One natively measurable proposal. Costs order choices; they can never waive
 * the street contract, type, storey limits, earthwork or proof obligations. */
interface Offer {
  /** The candidate committed if the entire search succeeds. */ readonly plot: StreetPlot;
  /** Exact signed block taking the stock geometry. */ readonly block: string;
  /** Additional peer pays for its clipped geometry, not another role. */ readonly peer?: string;
  /** Grading and foundation station keys, including the access station. */ readonly apron: readonly string[];
  /** Other legal storeys of this exact provider, if the drawn one fails measurement. */
  readonly floorRange?: Cell;
  /** Style affinity plus stable draw; not a feasibility certificate. */ readonly score: number;
}

/** The requested minimum minus all possible foundation pages on this field.
 * It is an optimistic shortfall for this original street, not a bound on
 * the sites a later branch's terrain and pavement might make possible. */
export type DistrictShortfall = (zone: string, missing: number) => void;
/** Measure the fully selected bounded layout without making it durable. */
export type DistrictPageFit = (plots: readonly StreetPlot[]) => DistrictFit;

/** @param context - Verified signed boundary, original installation and host
 * reservation authority. @param zones - Disjoint bounded demands; a service
 * type and an interval suffice. @param shortfall - Optional advisory upper-bound
 * reader for the supplied field only. @param pageFit - Bounded full indexed
 * measurement, required before a dense writer can spend two page positions.
 * @returns A complete, independently measured
 * city-side plan or an atomic refusal. Exact minima are solved before optional
 * infill, so extra buildings cannot starve another zone.
 */
export function planDistricts(
  context: RegionContext,
  zones: readonly FrontageZone[],
  shortfall?: DistrictShortfall,
  pageFit?: DistrictPageFit,
): DistrictOutcome {
  const budget = Error("District budget exhausted");
  let scans = 0,
    probes = 0,
    faces = 0;
  const probeLimit = 180_000,
    faceLimit = 300_000;
  const probe = () => {
    if (++probes > probeLimit) throw budget;
  };
  const spend = () => {
    if (++faces > faceLimit) throw budget;
  };
  const decisions = context.decisions;
  try {
    const issue = regionIssue(context, zones);
    if (issue) {
      decisions?.record(issue === "BudgetExceeded" ? "work_limit" : "scope_denied");
      return { kind: "Unresolved", reason: issue };
    }
    const { field, kit } = context,
      { plan } = field;
    const effective = commonRims(zones);
    // A supported local service need not have a legal exterior producer.
    // For example, a subtractive provider cannot replace an unowned terrain
    // pad just because its envelope fits a street. Reopening local placements
    // cannot change that catalog decision. Keep unknown types, missing
    // evidence, geometric refusals and unavailable budgets on their existing
    // paths. Validate the caller's authority above before probing stock.
    const choices = effective.map((zone) => ({
      zone,
      available: kit.stock.rows.filter((row) => serves(context, zone, row)),
    }));
    if (
      choices.some(
        ({ zone, available }) =>
          !available.length &&
          kit.metadata.hasActiveType(zone.type, { setting: "site:setting" }) &&
          kit.stock.rows.some((row) => kit.metadata.isSubtype(row.type, zone.type)),
      )
    ) {
      decisions?.record("missing_signed_provider");
      return { kind: "Unresolved", reason: "Unsupported" };
    }
    const paired = pairedDistricts(context, zones);
    const legacy = installedDenseAuthor(kit, kit.metadata.lock);
    const admitted = pageFit && (legacy || paired.size) ? pageFit : undefined;
    // Large deliveries require a bounded exterior schedule on a real grid.
    // The historical middle-tier residential meshes have no such reservation.
    const large = zones.reduce((sum, z) => sum + z.count[1], 0) > frontageGroupLimit;
    if (
      (large ||
        zones.some(
          (z) =>
            z.collectorLane !== undefined || z.subdivide || z.outline || z.promenade || z.footprint,
        )) &&
      !field.plan.blockStreets
    ) {
      decisions?.record("road_graph_missing");
      return { kind: "Unresolved", reason: "NoFrontage" };
    }
    const share = wallDemand(effective, field.plan.cellSize);
    if (share?.impossible) {
      decisions?.record("frontage_share_declined");
      return { kind: "Unresolved", reason: "InvalidZones" };
    }
    const grants = gradeScopes(effective, paired);
    const fitState = { resourceRefused: false };
    const pressure = plan.blockStreets && infillDemand(context, zones);
    const proposals = choices.map(({ zone, available }) => {
      const shared = admitted && paired.has(zone.id);
      const capacity = admitted && (legacy || shared) ? densePageOwnerLimit : 1;
      const tight = !shared && pressure?.has(zone.id);
      const style = zone.style ?? plan.style;
      const offers: Offer[] = [];
      const possible = shortfall && new Map<string, Set<string>>();
      let possibleCount = 0;
      let dryFrontage = false;
      // Visit only declared sites. A zoning box a million stations away costs
      // the same as one immediately outside the retained survey.
      for (let z = zone.min[1]; z < zone.end[1]; z++)
        for (let x = zone.min[0]; x < zone.end[0]; x++) {
          const t = field.sample(x, z);
          if (!t.road || t.bridge || !t.port || t.water || t.excluded) continue;
          dryFrontage = true;
          const front: Cell = [x, z];
          for (const row of available) {
            const { width, depth } = parcelCells(row, plan.cellSize);
            if (width > frontierSide - 2 || depth > frontierSide - 2) continue;
            const lo = Math.max(row.parcel?.minFloors ?? 1, zone.floors?.[0] ?? row.floors);
            const hi = Math.min(row.maxFloors, zone.floors?.[1] ?? row.floors);
            if (lo > hi) continue;
            // Try all four orientations, including inside bends. The pad checker
            // rejects roads cutting the facade or double-facing a single frontage.
            for (const turn of [0, 1, 2, 3] as const) {
              if (++scans > 65_536) throw budget;
              const [dx, dz] = directions[turn],
                distance = (depth + 1) / 2;
              const id = plotId(zone.id, front, turn),
                draw = stockSeed(id + ":" + row.provider, plan.seed);
              const at: Cell = [x - dx * distance, z - dz * distance];
              const floors = lo + Math.min(hi - lo, Math.floor(noise(draw) * (hi - lo + 1)));
              const item: SitePlacement = {
                id,
                at,
                turn,
                form: row.form,
                width,
                depth,
                floors,
                style,
                entrance: true,
                support: "land",
                y: t.y,
              };
              const plot: StreetPlot = { zone: zone.id, front, item, port: t.port };
              if (!fitsDistrict(context, zone, plot)) continue;
              const block = districtBlock(at);
              const cut = zone.pageSeam && foundationCut(item, zone.sideSeam);
              if (cut && !shared) continue;
              if (possible && possibleCount < zone.count[0]) {
                let entries = possible.get(block);
                if (!entries) possible.set(block, (entries = new Set()));
                // Different recipes for one address count once. Distinct
                // addresses can still overlap until the exact apron check,
                // so this remains an optimistic bound, not a witness.
                if (entries.size < capacity && !entries.has(id)) {
                  entries.add(id);
                  possibleCount++;
                }
              }
              const apron: string[] = [];
              // A cross-page shoulder is still legal. Where the lower bound
              // on occupied land is high, try fully independent aprons first
              // so a discretionary metre cannot strand an adjoining owner.
              const spills = tight && spillsApron(item);
              visitPad(item, (a, b) => {
                apron.push([a, b].join(":"));
                return true;
              });
              const affinity = row.parcel?.affinity;
              const styleCost = affinity
                ? (style.period - affinity.period) ** 2 + (style.richness - affinity.richness) ** 2
                : 0.8;
              // A stable sub-seed breaks ties without depending on worker order.
              // Charge cross-page conflicts one full normalized squared finish
              // distance (two axes). Hard style, floor and type pins never move.
              offers.push({
                plot,
                block,
                ...(cut && { peer: cut.peer.join(":") }),
                apron,
                ...(lo < hi && { floorRange: [lo, hi] as const }),
                score:
                  styleCost +
                  promenadeSetback(zone, front) +
                  noise(draw ^ 0x17f6) * 0.75 +
                  (spills ? 2 : 0),
              });
              if (offers.length > 4096) throw budget;
            }
          }
        }
      if (!dryFrontage) decisions?.record("no_dry_frontage");
      else if (!offers.length) decisions?.record("parcel_fit_declined");
      if (possible && possibleCount < zone.count[0])
        shortfall(zone.id, zone.count[0] - possibleCount);
      offers.sort(
        (a, b) =>
          a.score - b.score ||
          (a.plot.item.id < b.plot.item.id ? -1 : a.plot.item.id > b.plot.item.id ? 1 : 0),
      );
      return { zone, offers };
    });
    // The envelope is still an optimistic upper bound. If even that
    // bound equals the demand, *every* compatible owner slot is needed.
    // Preserve the proven capacity-first order in those districts.
    const full = new Set<string>();
    if (installedBlockStreets(kit, kit.metadata.lock)) {
      // A millimetre of facade freedom cannot create a new page. Check
      // collective capacity *before* exponential parcel backtracking. Only
      // a commissioned, potentially disjoint pair can add a second slot.
      const groups = new Map<string, { pages: Set<string>; required: number; offers: Offer[][] }>();
      for (const { zone, offers } of proposals) {
        const key = [...zone.min, ...zone.end].join(":");
        const group = groups.get(key) ?? {
          pages: new Set<string>(),
          required: 0,
          offers: [] as Offer[][],
        };
        group.required += zone.count[0];
        const pages = new Set(offers.map((o) => o.block));
        const shared = admitted && paired.has(zone.id);
        if (shared) group.offers.push(offers);
        if (
          pages.size < zone.count[0] &&
          (!shared || pages.size + pairPotential(offers, grants).pages.size < zone.count[0])
        )
          return { kind: "Unresolved", reason: "NoFrontage" };
        for (const page of pages) group.pages.add(page);
        groups.set(key, group);
      }
      for (const [key, group] of groups) {
        const potential = group.offers.length
          ? pairPotential(group.offers.flat(), grants)
          : undefined;
        const ceiling = group.pages.size + (potential?.pages.size ?? 0);
        if (ceiling < group.required) return { kind: "Unresolved", reason: "NoFrontage" };
        if (ceiling === group.required) full.add(key);
        if (!potential?.pages.size) continue;
        // Keep complementary candidates adjacent without selecting a particular
        // page corner or story type. The previous affinity order breaks ties.
        for (const offers of group.offers) {
          const rank = new Map<string, number>();
          for (const offer of offers)
            if (potential.candidates.has(offer) && !rank.has(offer.block))
              rank.set(offer.block, rank.size);
          const priority = (offer: Offer) =>
            potential.candidates.has(offer) ? (rank.get(offer.block) ?? rank.size) : rank.size;
          offers.sort((a, b) => priority(a) - priority(b));
        }
      }
    }
    proposals.sort((a, b) => a.offers.length - b.offers.length || (a.zone.id < b.zone.id ? -1 : 1));
    const policy = continuityOrder(context, proposals, full, (work) => {
      // Leave at least half of the original account to ordinary physical
      // search. Exhausting just the preference drops it, never a proposal.
      if (probes + work > probeLimit / 2) return false;
      probes += work;
      return true;
    });
    const prefer = policy?.rank;
    const path = policy?.shift ? ([] as Offer[]) : undefined;
    const alignments = new Set(effective.filter((z) => z.promenade).map((z) => z.id));
    const inset = new Set(effective.filter((z) => z.walkWidth !== undefined).map((z) => z.id));
    const walls = path || share ? new WeakMap<SitePlacement, FrontSpan>() : undefined;
    const measure = districtProof(context, walls);
    const footprints = new Map(
      effective.filter((zone) => zone.footprint).map((zone) => [zone.id, zone.footprint] as const),
    );
    const checks = new WeakMap<Offer, { bytes: number; plot: StreetPlot } | false>(),
      blocks = new Map<string, { owners: number; bytes: number; domain: string | undefined }>(),
      // Backtracking is a stack. A second claim never replaces the first:
      // the two-bit role of each sample can be undone without a world copy.
      occupied = new Map<string, StreetPlot>(),
      sharedSamples = new Set<string>();
    const selected: StreetPlot[] = [];
    const floorRetry = { eligible: false, enabled: false, examined: new Set<Offer>() };
    const exactStoreys =
      decisions &&
      new Set(zones.filter(({ floors }) => floors && floors[0] === floors[1]).map(({ id }) => id));
    const measureOffer = (offer: Offer, item: SitePlacement, charge = spend) => {
      let plot = item === offer.plot.item ? offer.plot : { ...offer.plot, item };
      const candidate = streetChord(context, effective, plot);
      let bytes = 0;
      return measure(
        item,
        charge,
        (size, frontNormal, advanceMm) => {
          bytes = offer.peer ? seamCharge(size) : size;
          if (frontNormal)
            plot = { ...plot, frontNormal, ...(advanceMm !== undefined && { advanceMm }) };
        },
        candidate,
        inset.has(plot.zone),
        footprints.get(plot.zone),
      ) &&
        (!alignments.has(plot.zone) || !!plot.frontNormal)
        ? { bytes, plot }
        : false;
    };
    const checkedOffer = (offer: Offer) => {
      let match = checks.get(offer);
      if (match === undefined) {
        match = measureOffer(offer, offer.plot.item);
        checks.set(offer, match);
        if (!match) {
          decisions?.record("stock_proof_declined");
          if (exactStoreys?.has(offer.plot.zone)) decisions?.record("exact_storey_fixed");
          if (offer.floorRange) floorRetry.eligible = true;
        }
      }
      if (!match && floorRetry.enabled && offer.floorRange && !floorRetry.examined.has(offer)) {
        floorRetry.examined.add(offer);
        const [lo, hi] = offer.floorRange;
        const count = hi - lo + 1;
        const item = offer.plot.item;
        for (let offset = 1; offset < count; ++offset) {
          probe();
          const floors = lo + ((item.floors - lo + offset) % count);
          decisions?.record("alternate_storey_tried");
          match = measureOffer(offer, { ...item, floors });
          if (match) {
            decisions?.record("alternate_storey_fit");
            checks.set(offer, match);
            break;
          }
          decisions?.record("stock_proof_declined");
        }
      }
      return match;
    };
    const add = (offer: Offer) => {
      probe();
      const domain = paired.get(offer.plot.zone);
      const capacity = admitted && (legacy || domain !== undefined) ? densePageOwnerLimit : 1;
      const page = blocks.get(offer.block) ?? { owners: 0, bytes: 0, domain };
      const peer = offer.peer
        ? (blocks.get(offer.peer) ?? { owners: 0, bytes: 0, domain })
        : undefined;
      if (
        (peer && (domain === undefined || peer.domain !== domain || peer.owners >= capacity)) ||
        page.domain !== domain ||
        page.owners >= capacity ||
        offer.apron.some((k) => {
          const old = occupied.get(k);
          return old && (sharedSamples.has(k) || !commonGrade(grants, old, offer.plot, field, k));
        })
      )
        return false;
      if (!withinLimits(context, [...selected, offer.plot])) return false;
      const match = checkedOffer(offer);
      if (!match) return false;
      const { bytes, plot } = match;
      if (page.bytes + bytes > stockPageBytes || (peer && peer.bytes + bytes > stockPageBytes)) {
        decisions?.record("page_allowance");
        fitState.resourceRefused = true;
        return false;
      }
      page.owners++;
      page.bytes += bytes;
      blocks.set(offer.block, page);
      if (offer.peer && peer) {
        peer.owners++;
        peer.bytes += bytes;
        blocks.set(offer.peer, peer);
      }
      for (const k of offer.apron) {
        if (occupied.has(k)) sharedSamples.add(k);
        else occupied.set(k, plot);
      }
      selected.push(plot);
      path?.push(offer);
      return true;
    };
    const undo = (offer: Offer) => {
      const page = blocks.get(offer.block),
        match = checks.get(offer);
      if (!page || !match) throw Error("Missing signed page reservation");
      if (--page.owners === 0) blocks.delete(offer.block);
      else page.bytes -= match.bytes;
      if (offer.peer) {
        const peer = blocks.get(offer.peer);
        if (!peer) throw Error("Missing joint page reservation");
        if (--peer.owners === 0) blocks.delete(offer.peer);
        else peer.bytes -= match.bytes;
      }
      selected.pop();
      path?.pop();
      for (const k of offer.apron) if (!sharedSamples.delete(k)) occupied.delete(k);
    };
    // Native trials share the same debit as hard offers. Hitting the private
    // half-way stop discards a speculative reading, not the original owner.
    // Only this identity is caught: never mask a real cancellation/exception.
    const endHint = path ? Error("Spacing allowance consumed") : budget;
    const read = (offer: Offer) => {
      if (faces >= faceLimit / 2) return;
      try {
        const checked = measureOffer(offer, offer.plot.item, () => {
          if (faces >= faceLimit / 2) throw endHint;
          spend();
        });
        if (!checked) return;
        checks.set(offer, checked);
        return checked.plot;
      } catch (error) {
        if (error !== endHint) throw error;
        return;
      }
    };
    // Reservations, including bilateral samples and paired page charges, are
    // a stack. A one-at-a-time move must replay *all* subsequent siblings via
    // ordinary admission, not merely test its own rectangle against an AABB.
    const rewind = (index: number) => {
      while (path && path.length > index) {
        const q = path.at(-1);
        if (!q) throw Error("Missing prior signed street address");
        undo(q);
      }
    };
    const restore = (index: number, prior: readonly Offer[]) => {
      rewind(index);
      if (!prior.every(add)) throw Error("Lost measured frontage reservation");
    };
    const shift = (index: number, next: Offer) => {
      if (!path || probes + 3 * path.length >= probeLimit / 2 || faces >= faceLimit / 2)
        return false;
      const old = path.slice(index);
      rewind(index);
      if (add(next) && old.slice(1).every(add)) return true;
      restore(index, old);
      return false;
    };
    const fit = (): DistrictFit => {
      if (share) {
        probes += share.work(selected.length);
        // A metered refusal is fatal for mandatory placement. When an
        // unrelated volume is trying optional infill, return through
        // its standard undo path and preserve the measured minimum.
        if (probes > probeLimit) return "Exhausted";
        // Reject a short side before paying for the independent whole-page
        // audit. A different lawful selection can still meet the same role
        // counts. Never transfer unused width from the opposite frontage.
        if (!walls || !share.fits(selected, walls)) {
          decisions?.record("frontage_share_declined");
          return "Rejected";
        }
      }
      return admitted?.(selected) ?? "Fits";
    };
    // Enumerate combinations, not permutations. No existing occupancy is
    // rewritten during a backtrack. At most 128 owners and 16 service groups bound the recursion.
    const place = (
      i: number,
      start: number,
      achieved: number,
      guided: false | "split" | "bands",
      branch?: readonly Offer[],
    ): boolean => {
      const group = proposals[i];
      if (!group) {
        const before = guided ? path?.slice() : undefined;
        if (before && path && walls) policy?.shift?.(path, selected, walls, read, shift);
        let result = fit();
        if (before && path?.some((entry, i) => entry !== before[i])) {
          if (result === "Fits") decisions?.record("frontage_rebalanced");
          else {
            decisions?.record("frontage_retry");
            restore(0, before);
            // A failed measured halo is not permission to forget the original
            // order. Its own census must fit the remaining, unreset budget.
            if (result !== "Exhausted") result = fit();
          }
        }
        if (result === "Exhausted") throw budget;
        if (result === "TooLarge") {
          decisions?.record("page_allowance");
          fitState.resourceRefused = true;
        }
        return result === "Fits";
      }
      if (achieved === group.zone.count[0]) return place(i + 1, 0, 0, guided);
      if (guided && (probes >= probeLimit / 2 || faces >= faceLimit / 2)) return false;
      const candidates = branch ?? group.offers;
      const ranked = guided
        ? prefer?.(group.zone.id, candidates, start, selected, guided === "bands")
        : undefined;
      const ordered = ranked ?? candidates;
      for (let j = ranked ? 0 : start; j < ordered.length; j++) {
        const offer = ordered[j];
        if (guided && (probes >= probeLimit / 2 || faces >= faceLimit / 2)) break;
        if (!offer || !add(offer)) continue;
        if (place(i, j + 1, achieved + 1, guided, ordered)) return true;
        undo(offer);
        // A policy is not authority to spend the entire physical search
        // chasing a nicer distribution. On the first dead branch restore
        // every reservation, retain measured offers, and let the original
        // capacity-first search use the remainder of the same accounts.
        if (guided) return false;
      }
      return false;
    };
    // Preserve the ordinary witness when it already meets the bound.
    // An opt-in failure can ask for one more finite-roster placement under
    // the same half-account. Ordinary backtracking retains its allowance.
    let placed =
      (!!prefer && place(0, 0, 0, "split")) ||
      (!!policy?.spread && place(0, 0, 0, "bands")) ||
      place(0, 0, 0, false);
    // Keep the exact original successful selection and optional infill. Only
    // an actual refusal opens other heights on the same already-drawn lots.
    // The restored stack reuses approval bytes and unsuccessful readings;
    // neither terrain, candidate order nor remaining work is resampled.
    if (!placed && floorRetry.eligible) {
      floorRetry.enabled = true;
      placed = place(0, 0, 0, false);
    }
    if (!placed)
      return {
        kind: "Unresolved",
        reason: fitState.resourceRefused ? "BudgetExceeded" : "NoFrontage",
      };
    // The hard minima already have a complete measured solution. Optional
    // infill cannot consume that witness when another probe is too expensive.
    optional: for (const group of proposals) {
      let n = group.zone.count[0];
      let pool: readonly Offer[] = group.offers,
        refresh = true;
      for (let j = 0; j < pool.length; j++) {
        if (n === group.zone.count[1]) break;
        if (refresh && prefer) {
          const ranked = prefer(group.zone.id, pool, j, selected);
          if (ranked) {
            pool = ranked;
            j = 0;
          }
          refresh = false;
        }
        const offer = pool[j];
        if (!offer) break;
        let added: boolean;
        try {
          added = add(offer);
        } catch (error) {
          // add() debits and measures before reserving any station or page.
          // Exhaustion leaves the last checked prefix intact. Do not reset
          // the account or hide a different physical or contract failure.
          if (error !== budget) throw error;
          decisions?.record("work_limit");
          break optional;
        }
        if (!added) continue;
        const result = fit();
        if (result === "Fits") {
          n++;
          refresh = true;
        } else {
          undo(offer);
          if (result === "Exhausted") {
            decisions?.record("work_limit");
            break optional;
          }
        }
      }
    }
    const plots = selected.sort((a, b) => (a.item.id < b.item.id ? -1 : 1));
    if (!verifyDistricts(context, zones, plots)) {
      decisions?.record("readback_declined");
      return { kind: "Unresolved", reason: "Unsupported" };
    }
    // The caller retains its own zone styling and must be free to edit a new
    // request. Freeze only detached records, never user-provided objects.
    return {
      kind: "Planned",
      plots: freezeData(
        plots.map((p) => ({ ...p, item: { ...p.item, style: { ...p.item.style } } })),
      ),
    };
  } catch (error) {
    if (error === budget) decisions?.record("work_limit");
    return { kind: "Unresolved", reason: error === budget ? "BudgetExceeded" : "Unsupported" };
  }
}
