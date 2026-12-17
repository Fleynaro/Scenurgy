import { privateHousePins } from "@scenurgy/russia-pack/urban/parameters";
import type { Context, PageInput, VectorMap } from "../contracts";
import { dice } from "../core/geometry";
import { regionalOffer } from "../resolver/regional";
import type { Parcel } from "./frontage";
import type { Kind } from "./pockets";
import { collectorWidth } from "./interchange";
import { districtCottage } from "./soft-district";

/** A policy nominates an envelope, not an asset or a palette. Generic
 * zoning remains the fit fallback and owns all preserved civic programmes. */
type DistrictPolicy = {
  stock: (lot: Parcel, seed: number) => Kind | undefined;
  cottage?: typeof privateHousePins;
  playPairs?: boolean;
  garages?: boolean;
};

/**
 * @param lot - Ground-tested frontage, including both banks of a block address.
 * @param seed - Drawing seed, unrelated to camera, owner, or candidate order.
 * @returns A programme for an ordinary serviced site, never an obligation.
 *
 * Nearby addresses were often built together. Pick the main housing campaign
 * for both banks of two consecutive blocks, then let individual plots opt
 * out. Changing the lot's finish must not re-roll its neighbours. Wealth
 * biases renewal; location favours a retained older centre independently.
 */
function microdistrict(lot: Parcel, seed: number): Kind | undefined {
  const { id, block, corridor, density, width, depth, centerScore, urbanity } = lot;
  // Only selection uses this small prior. Do not write it back to the
  // effective centrality/density, or couple residential type to cost.
  const bias = lot.context.centrality !== undefined ? 0
    : lot.districtBias === "core" ? .10 : lot.districtBias === "panel" ? -.09 : 0;
  const core = Math.max(0,Math.min(1,centerScore+bias));
  const draw = (key: string) => dice(seed, id + ":plot:" + key);
  const sector = (key: string) =>
    dice(seed, JSON.stringify([corridor, Math.floor(block / 2), key]));
  const cost = lot.context.cost ?? 0.28 + 0.42 * sector("investment");
  const main = lot.roadWidth >= collectorWidth;
  const corner = lot.station === 0 || lot.station + 1 === lot.count;
  // A market ribbon owns its pair of street thresholds, and a graded
  // terrace accepts only the residence whose foundations it surveyed.
  if (lot.ribbon || lot.bench || lot.green || lot.bank || lot.exposed) return;
  if (lot.village || density <= 0.53 || urbanity < 0.59 || districtCottage(lot,seed)) {
    if (lot.court) return;
    if (width >= 12 && depth >= 15 && draw("timber") < 0.65 - 0.41 * cost)
      return regionalOffer("timber-home");
    // Leave corner services where the zoner put them; no detached
    // residence between two transit platforms.
    return;
  }
  // A repaired pedestrian seam is not a new street address. In particular
  // a standing apartment keeps its existing footprint and stair position.
  if (!lot.kerbReach && !lot.returns.length && (!lot.courtLink || lot.courtLink.accessOnly)) return;
  if (width < 15 || depth < 16) return;

  const frontage = !lot.court && !!lot.kerbReach;
  // A smaller inherited centre can retain older regular street houses.
  // Explicit 0 centrality, private sectors and service lots cannot be
  // promoted to a civic programme by the town inventory.
  const market = lot.townGrain === "market";
  const masonry = market ? 0.11 * core : 0;
  const estate = lot.townGrain === "estate" && core < 0.78;
  const inflection = 0.67 * core + 0.33 * cost;
  const sale = draw("programme");
  // An old through route has narrow individual properties. Do not admit
  // a second high-rise campaign or a large single-storey retail box there.
  if (lot.linkHouse) {
    if (depth < 18 || cost < 0.32 || sale < 0.26) return regionalOffer("walk-up");
    if (market || sale < 0.76) return regionalOffer("historic-row");
    return { ...regionalOffer("civic"), params: { floors: 3 + Math.floor(draw("storeys") * 3) } };
  }
  const renovated = 0.08 + cost * (0.25 + 0.19 * core);
  if (frontage && core >= 0.46 && width >= 22 && depth >= 20) {
    // An occasional small parish compound on the public edge, not a
    // cathedral per block. Drawn landmarks have priority over this lease.
    if (main && corner && depth >= 24 && sale < 0.055 * core)
      return regionalOffer("parish");
    // A single building campaign turns BOTH ends of a frontage inward.
    // Stations advance toward local −X, so the first return belongs on
    // +X. Each end still answers to its own district, kerb, landmarks and
    // dimensional admission; a narrow neighbour never borrows this plot.
    if (corner && lot.count > 1 && width >= 25 && depth >= 23 && urbanity >= 0.82 &&
        density >= 0.6 && cost >= 0.3 && (lot.context.industry ?? 0) < 0.45 &&
        (lot.context.urbanDetail ?? 1) > 0 && !lot.estateFeeder &&
        sector("perimeter") < 0.12 + core * 0.28 + masonry) {
      const modules = Math.min(10, Math.floor((width - 3) / 3.05));
      const flankBays = modules >= 9 ? 3 : 2;
      const pavilionBays = modules - (2 * flankBays + 1);
      // Respect the builder's 5 cm bay module. Deduct the plinth
      // entrance and projection margin before granting any rear wing.
      const bayWidth = Math.min(3.95, Math.floor((width - 3) * 20 / modules) / 20);
      const wingBays = Math.min(5, Math.floor((depth - 16) / bayWidth));
      if (wingBays >= 2)
        return {
          ...regionalOffer("masonry-block"),
          params: {
            corner: lot.station === 0 ? "right" : "left",
            flankBays, pavilionBays, bayWidth, wingBays, depth: 10.5,
            floors: 4 + Math.floor(3 * sector("perimeter-height")) + Number(draw("attic") > 0.69),
          },
        };
    }
    if (sale < 0.07 + 0.32 * core ** 2 + masonry + 0.12 * (lot.context.gothic ?? 0))
      return regionalOffer("historic-row");
    if (sale < (main ? 0.85 : 0.64) * inflection)
      return regionalOffer("civic");
  }
  const updated = draw("renewal");
  if (frontage && updated < 0.07 + 0.39 * inflection ** 2 + 0.16 * cost + masonry && width >= 19)
    return regionalOffer("masonry-block");
  // Keep new mixed-use residences and workplaces in the common pack.
  // Off-centre inexpensive wards keep a strong majority of older housing
  // even if a tall commercial building could physically fit the ground.
  if (updated > 1 - renovated && width >= 21 && depth >= 18)
    return {
      classId: "apartment",
      params: {
        floors: 5 + Math.floor((4 + 12 * density * core) * draw("storeys")),
        footprint: "bar",
        taper: 0,
        twist: 0,
        modern: 0.91,
        roof: "flat",
      },
    };

  const series = draw("independent") < 0.22 ? draw("series") : sector("series");
  const elevator = 0.16 + 0.23 * density + 0.19 * cost + (main ? 0.09 : 0) + (estate ? 0.09 : 0);
  return regionalOffer(series < elevator && depth >= 17 ? "lift-slab" : "walk-up");
}

const policies: Partial<Record<NonNullable<Context["region"]>, DistrictPolicy>> = {
  russia: { stock: microdistrict, cottage: privateHousePins, playPairs: true, garages: true },
};

/** @param lot - Final site, not the road or closest worker.
 * @param seed - Stable revision seed. @returns An optional first choice.
 * An omitted era is the existing contemporary world; never infer this
 * stock on deliberately historic or science-fiction ground. */
export function localProgramme(lot: Parcel, seed: number): Kind | undefined {
  return regionalStock(lot.context)?.stock(lot, seed);
}

/** @param c - Effective address after area masks and local overrides.
 * @returns A present-day programme, never an implicit period conversion. */
export function regionalStock(c: Context) {
  return (c.era === "modern" || c.era === undefined) && c.region !== undefined
    ? policies[c.region] : undefined;
}

// Non-regional maps keep their exact old path, even on a page seam where
// asking for an extra address could itself report an unrelated conflict.
const localMaps = new WeakMap<VectorMap, boolean>();
/** @param lot - Planned street slot. @param input - This revision only.
 * @returns The occupied address if a neighbouring area could override it. */
export function attributedSite(lot: Parcel, input: PageInput) {
  const map = input.map;
  let active = localMaps.get(map);
  if (active === undefined) {
    const declared = (c?: Context) => !!c && (!!c.region || c.centrality !== undefined);
    active = declared(map.context) || map.features.some((f) => declared(f.context));
    localMaps.set(map, active);
  }
  return active ? regionalSite(lot, input.contextAt(lot.at), map.seed) : lot;
}

/** @param lot - Street frontage with reservation geometry kept intact.
 * @param site - Address beneath the building, not its nearest junction.
 * @param seed - Global revision. @returns Site-local service gradient.
 * A dedicated core of zero is not "missing". Old low-rise pockets follow
 * stable corridor blocks, never an independent lottery per parcel.
 * Do not reduce an authored dense interior or turn an exposed ramp into
 * a detached driveway. Local use intensity does not move the roads. */
export function regionalSite(lot: Parcel, site: Context, seed: number): Parcel {
  if (site.era !== undefined && site.era !== "modern")
    return lot.context.region && lot.context.era !== "medieval" ? { ...lot, context: site } : lot;
  if (!site.region && !lot.context.region && site.centrality === undefined) return lot;
  const core = site.centrality ?? lot.centerScore;
  const intensity = site.density ?? lot.density;
  const edge = lot.urbanity < 0.75 || core < 0.15;
  const district = dice(seed, JSON.stringify([lot.corridor, Math.floor(lot.block / 2), "garden-lanes"]));
  // A drawn outer district can still be a densely occupied residential
  // belt. On fully urban ground keep its explicit (possibly inherited)
  // intensity separate from the choice of proximity to the centre. The
  // actual terrain fringe and purely inferred core retain their lottery.
  const denseWard = site.centrality !== undefined && site.density !== undefined &&
    intensity >= 0.75 && lot.urbanity >= 0.75;
  const pockets = !denseWard && !lot.court && !lot.exposed && lot.roadWidth < collectorWidth &&
    core < 0.49 && regionalStock(site)?.cottage &&
    (edge || (intensity < 0.75 && district < (0.49 - core) * 0.58));
  const low = pockets && (!edge || district < (lot.urbanity < 0.75 ? 0.85 : 0.29));
  return {
    ...lot, context: site, centerScore: core,
    density: low ? Math.min(intensity, 0.47) : intensity,
  };
}

/** @param lot - Serviced and site-tested private plot.
 * @param seed - Drawing seed. @returns A sparse dwelling palette only;
 * the footprint, gate, porch and garage still use the shared parcel survey. */
export function cottage(lot: Parcel, seed: number) {
  const recipe = regionalStock(lot.context)?.cottage;
  if (!recipe) return;
  const salt = Math.floor(dice(seed, lot.id + ":country-house") * 0xffffffff);
  return recipe(lot.context, salt);
}
