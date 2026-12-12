import { canonicalJson, freezeData } from "@scenurgy/contracts";
import { planSiteFrontier, type FrontierPort, type SiteFrontier } from "../frontier";
import { cell } from "../lattice";
import type { SitePlan, SiteRequest } from "../model";
import {
  avenueId,
  avenueVersion,
  containsStation,
  regionalLimitM,
  regionIssue,
  type DryFeeder,
  type FrontageZone,
  type RegionalGrant,
  type RegionKit,
  type SignedAvenue,
  type StationBox,
  type StreetPlot,
} from "./contracts";
import { verifyFeeders } from "./feeder-proof";
import { recoverSurvey } from "./connection-recovery";
import { verifyDistrictNetwork } from "./avenues";

const list = (value: unknown): boolean => Array.isArray(value);

export const connectorVersion = "site:connector/v1";

/** A trusted *fresh* survey and separate signed permission. A previous World,
 * an anonymous proposal or a role on the road cannot supply the grant. */
export interface ConnectionSource {
  readonly request: SiteRequest;
  readonly survey: SitePlan;
  readonly kit: RegionKit & {
    readonly regional?: true;
    readonly feeders?: true;
    readonly avenues?: true;
    readonly connectors?: true;
  };
  readonly grant: RegionalGrant & { readonly connector: typeof connectorVersion };
}

/** A delta, never a replacement survey. The receiving host owns all heights,
 * existing roles and obstacles, even at the new arm's landing. */
export interface Connection {
  readonly feeder: DryFeeder;
  readonly avenue: SignedAvenue;
  readonly districts: readonly StreetPlot[];
}

/** @param source - Independently trusted source, not proposed street records.
 * @returns The one band with no existing road; a second gap needs a larger
 * proof. Validate bounded domains before reading a single signed station. */
export function unserved(source: ConnectionSource) {
  const { request, survey, grant, kit } = source;
  const zones = request.frontages;
  if (
    !zones ||
    survey.avenue ||
    survey.feeders ||
    survey.districts ||
    !kit.regional ||
    !kit.feeders ||
    !kit.avenues ||
    !kit.connectors ||
    grant.network !== avenueVersion ||
    !Object.is(grant.connector, connectorVersion) ||
    !["regional", "feeder", "avenue", "connector"].every(
      (p) => kit.metadata.packPin?.(p)?.namespace === p,
    )
  )
    return;
  const field = planSiteFrontier(request, survey, kit.stock);
  if (field.kind !== "Planned" || regionIssue({ field, grant, kit }, zones)) return;
  let missing: FrontageZone | undefined;
  let area = 0;
  next: for (const zone of zones) {
    if ([...zone.min, ...zone.end].some((q) => Math.abs(q * survey.cellSize) > regionalLimitM))
      return;
    area += (zone.end[0] - zone.min[0]) * (zone.end[1] - zone.min[1]);
    for (let z = zone.min[1]; z < zone.end[1]; z++)
      for (let x = zone.min[0]; x < zone.end[0]; x++) if (field.sample(x, z).road) continue next;
    if (missing) return;
    missing = zone;
  }
  return missing ? { field, missing, zones, area } : undefined;
}

/** @param grant - Host envelope, including forbidden parcels.
 * @param zone - Remote location. @param port - Newly measured outlet.
 * @returns Proof that the whole connecting band lies within authority.
 * Integer guides cannot deviate by more than swing. Bounding their full
 * envelope is conservative and independent of the number of intervening pages.
 * Never assume two disjoint licensed endpoints license the space between. */
function corridor(grant: RegionalGrant, zone: FrontageZone, port: FrontierPort) {
  const axis = port.out[0] === 0 ? 1 : 0;
  const cross = port.at[axis === 0 ? 1 : 0];
  const start = port.at[axis];
  const tip = port.out[axis] > 0 ? zone.end[axis] - 1 : zone.min[axis];
  if ((tip - start) * port.out[axis] <= 0) return false;
  const lo = Math.min(start, tip),
    hi = Math.max(start, tip) + 1;
  const left = cross - port.swing,
    right = cross + port.swing + 1;
  const band: StationBox =
    axis === 0 ? { min: [lo, left], end: [hi, right] } : { min: [left, lo], end: [right, hi] };
  return (
    containsStation(grant, ...band.min) &&
    containsStation(grant, band.end[0] - 1, band.end[1] - 1) &&
    grant.excluded.every(
      (b) =>
        b.end[0] <= band.min[0] ||
        b.min[0] >= band.end[0] ||
        b.end[1] <= band.min[1] ||
        b.min[1] >= band.end[1],
    )
  );
}

/** @param source - Exact host-owned assignment.
 * @param original - Verified field before any feeder.
 * @param target - Proven unserved band. @param feeder - Proposed ordered local path.
 * @returns Actual independently projected boundary *before* any signed
 * paving. Opening one new outlet must not shift any other guide or grade. */
export function newBoundary(
  source: ConnectionSource,
  original: SiteFrontier,
  target: FrontageZone,
  feeder: DryFeeder,
) {
  const { request, survey, kit, grant } = source;
  const { cells, port } = feeder;
  const tiles = survey.tiles.slice();
  if (
    Object.keys(feeder).length !== 2 ||
    !Object.hasOwn(feeder, "port") ||
    !Object.hasOwn(feeder, "cells") ||
    !list(cells) ||
    cells.length < 2 ||
    cells.length > tiles.length
  )
    return;
  for (let j = 0; j < cells.length; j++) {
    const i = cells[j];
    if (i === undefined || !Number.isSafeInteger(i)) return;
    const t = tiles[i],
      at = cell(i, survey.size);
    if (
      !t ||
      t.road !== (j === 0) ||
      t.excluded ||
      t.water ||
      t.bridge ||
      !containsStation(grant, ...at) ||
      grant.excluded.some((b) => containsStation(b, ...at))
    )
      return;
    if (j > 0) tiles[i] = { ...t, road: true, vegetation: 0, rock: 0 };
  }
  const next = planSiteFrontier(request, { ...survey, tiles }, kit.stock);
  if (next.kind !== "Planned" || next.ports.length !== original.ports.length + 1) return;
  const outlet = next.ports.find((p) => p.id === port && p.kind === "road");
  if (
    !outlet ||
    !corridor(grant, target, outlet) ||
    canonicalJson(original.ports) !== canonicalJson(next.ports.filter((p) => p !== outlet))
  )
    return;
  return next;
}

/** @param source - Trusted installation and unmodified assignment.
 * @param value - Untrusted delta. @returns Verified result or no admission.
 * The original and added streets must each serve real stock. Each proof is
 * repeated from measurements, never from candidate scores or solver output. */
function projected(source: ConnectionSource, value: Connection): SiteFrontier | undefined {
  try {
    const scope = unserved(source);
    if (
      !scope ||
      Object.keys(value).length !== 3 ||
      !["feeder", "avenue", "districts"].every((k) => Object.hasOwn(value, k))
    )
      return;
    const { request, kit, grant } = source;
    // A lawful delta has at most 2,304 local indices, 256 signed stations
    // and 48 plot records. Bound even irrelevant metadata before copying,
    // detach caller-owned arrays, then assess only that immutable snapshot.
    canonicalJson(value, {
      maxBytes: 128 * 1024,
      maxDepth: 10,
      maxNodes: 12000,
      maxArrayItems: 2304,
      maxObjectFields: 24,
    });
    const { feeder, avenue, districts } = freezeData(structuredClone(value));
    const { field, missing, zones } = scope;
    if (
      !list(districts) ||
      districts.length > 48 ||
      avenue.zone !== missing.id ||
      feeder.port !== avenue.port ||
      !districts.some((p) => p.zone === missing.id && p.port === feeder.port) ||
      !districts.some((p) => p.zone === missing.id && p.port === avenueId(missing.id))
    )
      return;
    const next = newBoundary(source, field, missing, feeder);
    if (!next) return;
    const plan = { ...next.plan, feeders: [feeder], districts, avenue };
    if (!verifyFeeders(request, { ...next, plan }, kit.stock, true)) return;
    const admitted = verifyDistrictNetwork({ field: next, kit, grant }, zones, districts, avenue);
    return admitted && { ...admitted, plan };
  } catch {
    return;
  }
}

/** @param source - Trusted original along with its independent authority.
 * @param value - Candidate compact delta. @returns Verified reversible layout. */
export function readConnection(source: ConnectionSource, value: Connection): SitePlan | undefined {
  try {
    const field = projected(source, value);
    if (!field) return;
    const { plan } = field;
    const { request, kit } = source;
    // Paving is not a licence to discard an unknown pre-existing surface.
    // The inverse receives the result only, never the original survey or an
    // asserted pair of deleted cover densities. Check the entire preimage.
    const original = recoverSurvey(request, plan, kit.stock);
    if (!original || canonicalJson(original) !== canonicalJson(source.survey)) return;
    return plan;
  } catch {
    return;
  }
}

/** @param request - Immutable issued conditions.
 * @param field - Verified ordinary projection before district grading.
 * @param kit - Independently linked local implementations.
 * @param grant - Host scope, not the extent of the proposed road.
 * @returns A measured cold projection only if the unique predecessor passes
 * every fresh proof and gives back the exact received bytes. A recovered
 * height field is never by itself authority to route anything. */
export function readIssuedConnection(
  request: SiteRequest,
  field: SiteFrontier,
  kit: ConnectionSource["kit"],
  grant: ConnectionSource["grant"],
): SiteFrontier | undefined {
  const { plan } = field;
  const { avenue, districts, feeders } = plan;
  const feeder = feeders?.[0];
  if (
    !avenue ||
    !districts ||
    !feeder ||
    !list(feeders) ||
    feeders.length !== 1 ||
    !list(feeder.cells) ||
    feeder.cells.length < 2 ||
    feeder.cells.length > plan.tiles.length
  )
    return;
  const exact = canonicalJson(plan);
  const survey = recoverSurvey(request, plan, kit.stock);
  if (!survey) return;
  const restored = projected({ request, survey, kit, grant }, { feeder, avenue, districts });
  return restored && canonicalJson(restored.plan) === exact ? { ...restored, plan } : undefined;
}
