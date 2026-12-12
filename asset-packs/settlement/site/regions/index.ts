import { freezeData } from "@scenurgy/contracts";
import { stockSeed } from "../../builders/site/stream";
import { directions, noise } from "../lattice";
import { frontierSide } from "../frontier";
import { parcelCells } from "../parcel";
import {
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
  measuredDistrict,
  serves,
  verifyDistricts,
  visitPad,
  withinLimits,
} from "./plots";
import type { Cell, SitePlacement } from "../model";

export * from "./contracts";
export { verifyDistricts, visitPad } from "./plots";

/** One natively measurable proposal. Costs order choices; they can never waive
 * the street contract, type, storey limits, earthwork or proof obligations. */
interface Offer {
  /** The candidate committed if the entire search succeeds. */ readonly plot: StreetPlot;
  /** Exact signed block taking the stock geometry. */ readonly block: string;
  /** Grading and foundation station keys, including the access station. */ readonly apron: readonly string[];
  /** Style affinity plus stable draw; not a feasibility certificate. */ readonly score: number;
}

/** The requested minimum minus all possible foundation pages on this field.
 * It is an optimistic shortfall for this original street, not a bound on
 * the sites a later branch's terrain and pavement might make possible. */
export type DistrictShortfall = (zone: string, missing: number) => void;

/** @param context - Verified signed boundary, original installation and host
 * reservation authority. @param zones - Disjoint bounded demands; a service
 * type and an interval suffice. @param shortfall - Optional advisory upper-bound
 * reader for the supplied field only. @returns A complete, independently measured
 * city-side plan or an atomic refusal. Exact minima are solved before optional
 * infill, so extra buildings cannot starve another zone.
 */
export function planDistricts(
  context: RegionContext,
  zones: readonly FrontageZone[],
  shortfall?: DistrictShortfall,
): DistrictOutcome {
  const budget = Error("District budget exhausted");
  let scans = 0,
    probes = 0,
    faces = 0;
  const probe = () => {
    if (++probes > 180_000) throw budget;
  };
  const spend = () => {
    if (++faces > 300_000) throw budget;
  };
  try {
    const issue = regionIssue(context, zones);
    if (issue) return { kind: "Unresolved", reason: issue };
    const { field, kit } = context,
      { plan } = field;
    const proposals = zones.map((zone) => {
      const available = kit.stock.rows.filter((r) => serves(context, zone, r));
      const style = zone.style ?? plan.style;
      const offers: Offer[] = [];
      const possible = shortfall && new Set<string>();
      // Visit only declared sites. A zoning box a million stations away costs
      // the same as one immediately outside the retained survey.
      for (let z = zone.min[1]; z < zone.end[1]; z++)
        for (let x = zone.min[0]; x < zone.end[0]; x++) {
          const t = field.sample(x, z);
          if (!t.road || t.bridge || !t.port || t.water || t.excluded) continue;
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
              if (possible && possible.size < zone.count[0]) possible.add(block);
              const apron: string[] = [];
              visitPad(item, (a, b) => {
                apron.push([a, b].join(":"));
                return true;
              });
              const affinity = row.parcel?.affinity;
              const styleCost = affinity
                ? (style.period - affinity.period) ** 2 + (style.richness - affinity.richness) ** 2
                : 0.8;
              // A stable sub-seed breaks ties without depending on worker order.
              offers.push({
                plot,
                block,
                apron,
                score: styleCost + noise(draw ^ 0x17f6) * 0.75,
              });
              if (offers.length > 4096) throw budget;
            }
          }
        }
      if (possible && possible.size < zone.count[0])
        shortfall(zone.id, zone.count[0] - possible.size);
      offers.sort(
        (a, b) =>
          a.score - b.score ||
          (a.plot.item.id < b.plot.item.id ? -1 : a.plot.item.id > b.plot.item.id ? 1 : 0),
      );
      return { zone, offers };
    });
    proposals.sort((a, b) => a.offers.length - b.offers.length || (a.zone.id < b.zone.id ? -1 : 1));
    const checks = new Map<Offer, boolean>(),
      blocks = new Set<string>(),
      occupied = new Set<string>();
    const selected: StreetPlot[] = [];
    const add = (offer: Offer) => {
      probe();
      if (blocks.has(offer.block) || offer.apron.some((k) => occupied.has(k))) return false;
      if (!withinLimits(context, [...selected, offer.plot])) return false;
      let valid = checks.get(offer);
      if (valid === undefined) {
        valid = measuredDistrict(context, offer.plot.item, spend);
        checks.set(offer, valid);
      }
      if (!valid) return false;
      blocks.add(offer.block);
      for (const k of offer.apron) occupied.add(k);
      selected.push(offer.plot);
      return true;
    };
    // Enumerate combinations, not permutations. No existing occupancy is
    // rewritten during a backtrack. Bounds limit recursion to at most 64 calls.
    const place = (i: number, start: number, achieved: number): boolean => {
      const group = proposals[i];
      if (!group) return true;
      if (achieved === group.zone.count[0]) return place(i + 1, 0, 0);
      for (let j = start; j < group.offers.length; j++) {
        const offer = group.offers[j];
        if (!offer || !add(offer)) continue;
        if (place(i, j + 1, achieved + 1)) return true;
        selected.pop();
        blocks.delete(offer.block);
        for (const k of offer.apron) occupied.delete(k);
      }
      return false;
    };
    if (!place(0, 0, 0)) return { kind: "Unresolved", reason: "NoFrontage" };
    for (const group of proposals) {
      let n = group.zone.count[0];
      for (const offer of group.offers) {
        if (n === group.zone.count[1]) break;
        if (add(offer)) n++;
      }
    }
    const plots = selected.sort((a, b) => (a.item.id < b.item.id ? -1 : 1));
    if (!verifyDistricts(context, zones, plots))
      return { kind: "Unresolved", reason: "Unsupported" };
    // The caller retains its own zone styling and must be free to edit a new
    // request. Freeze only detached records, never user-provided objects.
    return {
      kind: "Planned",
      plots: freezeData(
        plots.map((p) => ({ ...p, item: { ...p.item, style: { ...p.item.style } } })),
      ),
    };
  } catch (error) {
    return { kind: "Unresolved", reason: error === budget ? "BudgetExceeded" : "Unsupported" };
  }
}
