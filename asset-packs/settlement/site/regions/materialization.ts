import { linkChart } from "./cross-link";
import { foundationCut } from "./page-seam";
import { promenadeBand, promenadeFrame, type PromenadeBand } from "./promenade";
import { commonRims, fitsRim } from "./urban-rim";
import { collectorSection } from "./collector";
import { junctionNetwork, type MotorStation } from "./junction-network";
import { canonicalJson, freezeData } from "@scenurgy/contracts";
import {
  installedUrbanBlocks,
  installedStreetSections,
  installedStreetRibbons,
  installedStreetFronts,
  installedUrbanBearing,
  installedUrbanLink,
  installedStreetLanes,
  installedStreetJunctions,
  installedBlockStreets,
  installedConnector,
  installedDensePages,
  installedUrbanPairs,
  installedPromenadeWalk,
  installedPageSeam,
  installedSideSeam,
  installedUrbanSupport,
} from "./connection-identity";
import type { SiteStockRegistry } from "../../builders/site/stock";
import type { Cell, SitePlan, SiteRequest } from "../model";
import {
  planSiteFrontier as baseBoundary,
  type SiteFrontier,
  type FrontierRefusal,
} from "../frontier";
import { checkedNetwork } from "./binding";
import { needsTributary } from "./tributary-grant";
import { openSpring } from "./tributary-binding";
import {
  blockPremisesLimit,
  isStreetNormal,
  containsStation,
  type FrontageZone,
  frontageGroupLimit,
  type RegionKit,
  type StreetPlot,
} from "./contracts";
import { visitPad, districtBlock } from "./plots";

const emptyPage: readonly StreetPlot[] = Object.freeze([]);

/** @param input - Already checked plot descriptors, never a grant.
 * @param kit - Optional independently linked issuer, required only to
 * reserve the larger multi-neighbourhood directory. @returns
 * One immutable owner index for both bounded page readers and older singleton
 * consumers. Only the exact subdivision or dense-page authority may expose
 * two plots. Legacy readers cannot silently select one of those owners. */
export function indexSignedPlots(input: readonly StreetPlot[], kit?: RegionKit) {
  // Match the current signed admission limit, independent of the distance
  // between two pages, and never copy unowned extra fields from a receipt.
  if (
    input.length >
    (installedUrbanBlocks(kit, kit?.metadata.lock) ? blockPremisesLimit : frontageGroupLimit)
  )
    throw RangeError("Signed plot allowance exceeded");
  const grouped = new Map<string, StreetPlot[]>(),
    seen = new Set<string>();
  for (const { zone, port, front, item, frontNormal, advanceMm } of input) {
    if (
      advanceMm !== undefined &&
      (!installedPromenadeWalk(kit, kit?.metadata.lock) ||
        !frontNormal ||
        !Number.isSafeInteger(advanceMm) ||
        advanceMm < 50 ||
        advanceMm > 6000)
    )
      throw Error("Invalid signed front displacement");
    if (
      frontNormal !== undefined &&
      (!installedStreetFronts(kit, kit?.metadata.lock) ||
        !isStreetNormal(frontNormal, installedUrbanBearing(kit, kit?.metadata.lock)))
    )
      throw Error("Invalid signed frontage direction");
    const { id, form, width, depth, floors, style, support, entrance, at, turn, y, pavedEntry } =
      item;
    if (seen.has(id)) throw Error("Duplicate signed plot owner");
    seen.add(id);
    const snapshot: StreetPlot = freezeData({
      zone,
      port,
      front: [front[0], front[1]],
      ...(advanceMm !== undefined && { advanceMm }),
      ...(frontNormal !== undefined && { frontNormal: [frontNormal[0], frontNormal[1]] as const }),
      item: {
        id,
        form,
        width,
        depth,
        floors,
        support,
        entrance,
        turn,
        y,
        at: [at[0], at[1]],
        style: { period: style.period, richness: style.richness, hue: style.hue },
        ...(pavedEntry !== undefined && { pavedEntry }),
      },
    });
    const cut = foundationCut(snapshot.item, installedSideSeam(kit, kit?.metadata.lock));
    if (cut === false || (cut && !installedPageSeam(kit, kit?.metadata.lock)))
      throw Error("Unlinked signed foundation split");
    const attach = (key: string) => {
      const plots = grouped.get(key);
      if (plots) plots.push(snapshot);
      else grouped.set(key, [snapshot]);
    };
    attach(districtBlock(snapshot.item.at));
    // Both sparse lookups return the SAME immutable owner. No second asset,
    // receipt, provider draw, service count, or ownership by the camera.
    if (cut) attach(cut.peer.join(":"));
  }
  for (const plots of grouped.values()) {
    plots.sort((a, b) => (a.item.id < b.item.id ? -1 : 1));
    Object.freeze(plots);
  }
  const plots = (cell: Cell): readonly StreetPlot[] => grouped.get(cell.join(":")) ?? emptyPage;
  return Object.freeze({
    plots,
    at(cell: Cell): StreetPlot | undefined {
      const group = plots(cell);
      if (group.length > 1) throw Error("Legacy signed plot reader requires a single owner");
      return group[0];
    },
  });
}

// Mark the projection only *after* independent proof. This capability
// cannot cross a transfer: a receiving realm must measure its own field.
const signedSources = new WeakMap<SiteFrontier, RegionKit>();
/** @param field - Independently verified source in this realm.
 * @returns Whether native page fragments may be built from that authority. */
export function issuedPageSeams(field: SiteFrontier): boolean {
  const kit = signedSources.get(field);
  return installedPageSeam(kit, kit?.metadata.lock);
}
/** @param field - Independently reissued signed source for this exact realm.
 * @returns Whether registered side-wall apertures may be read at home. */
export function issuedSideSeams(field: SiteFrontier): boolean {
  const kit = signedSources.get(field);
  return installedSideSeam(kit, kit?.metadata.lock);
}
// One shared section per grid. Resolve sparse positions in O(1) without
// walking the route, consulting page residency, or trusting a packet flag.
const promenades = new WeakMap<SiteFrontier, ReadonlyMap<string, PromenadeBand>>();
/** @param field - Replayed, validated projection.
 * @param x - Signed station. @param z - Signed station.
 * @returns Only the physical cut held by this projection, never by a copied DTO. */
export function issuedPromenade(
  field: SiteFrontier,
  x: number,
  z: number,
): PromenadeBand | undefined {
  return promenades.get(field)?.get(String(x) + ":" + String(z));
}
/** @param field - Locally replayed field. @param front - Verified public landing.
 * @returns Whether actual exterior support is allowed on this measured walk.
 * Neither a normal in a packet nor a copied plot grants this authority. */
export function issuedUrbanSupport(field: SiteFrontier, front: Cell): boolean {
  const kit = signedSources.get(field);
  return (
    installedUrbanSupport(kit, kit?.metadata.lock) &&
    issuedPromenade(field, front[0], front[1])?.walkWidth !== undefined
  );
}
// Keep author intents beside the issued section. A raster contact window
// may cover thousands of stations but must not re-scan all district owners
// on each probe. Never infer a second grant from the presence of an apron.
const landingMasks = new WeakMap<SiteFrontier, ReadonlyMap<string, number>>();
/** @param field - Validated street projection.
 * @param x - Signed column. @param z - Signed row.
 * @returns All authorized landing bits at this cut, or zero. */
export function promenadeLandings(field: SiteFrontier, x: number, z: number) {
  return landingMasks.get(field)?.get(String(x) + ":" + String(z)) ?? 0;
}
const collectors = new WeakMap<SiteFrontier, ReadonlyMap<string, MotorStation>>();
/** @param field - Verified resident, not a shallow copy. @param x - Signed X. @param z - Signed Z.
 * @returns The checked cross-section on an authorized collector, transverse or shared junction. */
export function issuedCollector(
  field: SiteFrontier,
  x: number,
  z: number,
): MotorStation | undefined {
  return collectors.get(field)?.get(String(x) + ":" + String(z));
}
// Copy no survey or author-provided flags to the mesh DTO. A discarded field
// releases its at most sixteen verified scopes. Even spreading the original
// field cannot move this right to an anonymous sampler.
const sections = new WeakMap<SiteFrontier, readonly { port: string; zone: FrontageZone }[]>();
const crossings = new WeakMap<SiteFrontier, ReadonlyMap<string, 0 | 1>>();
/** @param field - Exact frozen result of the independent network read.
 * @param x - Signed column. @param z - Signed row.
 * @returns Axis of a proved dry two-port link here, never permission
 * to join every other coincident station with one of these port names. */
export function issuedCrossAxis(field: SiteFrontier, x: number, z: number) {
  return crossings.get(field)?.get([x, z].join(":"));
}

/** @param field - The locally validated projection.
 * @returns Whether its constructor can issue a metric building and joint. */
export function issuedStreetFronts(field: SiteFrontier): boolean {
  const kit = signedSources.get(field);
  return !!kit && sections.has(field) && installedStreetFronts(kit, kit.metadata.lock);
}

/** @param field - The locally validated projection, not a worker's flag.
 * @returns Only a compiled physical writer may replace corner arms. */
export function issuedStreetRibbons(field: SiteFrontier): boolean {
  const kit = signedSources.get(field);
  return !!kit && sections.has(field) && installedStreetRibbons(kit, kit.metadata.lock);
}

/** @param field - Final checked projection, not a proposed road overlay.
 * @param x - Signed column. @param z - Signed row.
 * @returns Authority only for the named road in the actual commissioned box.
 * A kilometre farther along the same port is not an implicit building permit. */
export function issuedStreetSection(field: SiteFrontier, x: number, z: number): boolean {
  const domains = sections.get(field);
  if (!domains) return false;
  const t = field.sample(x, z);
  return (
    t.road &&
    !t.bridge &&
    !t.water &&
    !t.excluded &&
    domains.some(
      ({ port, zone }) =>
        port === t.port && containsStation(zone, x, z) && fitsRim(zone.outline, x, z),
    )
  );
}

/** @param field - Original object returned to the resident.
 * @returns Whether this exact local field, not a spread, owns a paired route. */
export function issuedConnection(field: SiteFrontier) {
  const kit = signedSources.get(field);
  return !!kit && installedConnector(kit, kit.metadata.lock);
}

/** @param field - An immutable signed projection sealed by the local reader.
 * @returns Whether its exterior graph may use compact stock and dry support. */
export function issuedBlockStreets(field: SiteFrontier): boolean {
  const kit = signedSources.get(field);
  return !!kit && installedBlockStreets(kit, kit.metadata.lock);
}

/** @param field - Immutable authority for all poses in this signed grid.
 * @returns Whether the indexed constructors may use rigid variants. */
export function issuedUrbanBlocks(field: SiteFrontier): boolean {
  const kit = signedSources.get(field);
  return !!kit && installedUrbanBlocks(kit, kit.metadata.lock);
}

/** @param field - Exact independently issued projection, not serialized bits.
 * @returns Whether this source may deliver the bounded multi-premise format. */
export function issuedDensePages(field: SiteFrontier): boolean {
  const kit = signedSources.get(field);
  return (
    !!kit &&
    (installedDensePages(kit, kit.metadata.lock) ||
      (installedUrbanPairs(kit, kit.metadata.lock) &&
        field.plan.blockStreets?.some((g) => g.subdivide) === true))
  );
}

/** @param request - Retained joint demand. @param plan - Exact surface recipe.
 * @param stock - Active constructors. @param kit - Separate installation
 * authority, mandatory only for a declared signed zone. @returns A signed
 * field and sparse pad map or an explicit failure. Crucially the unmodified
 * boundary is used for verification, so a proposed pad cannot certify itself. */
export function planSiteFrontier(
  request: SiteRequest,
  plan: SitePlan,
  stock?: SiteStockRegistry,
  kit?: RegionKit & { readonly regional?: true; readonly feeders?: true; readonly avenues?: true },
): SiteFrontier | FrontierRefusal {
  const streets = plan.blockStreets !== undefined;
  if (
    streets &&
    (!request.frontages ||
      plan.tributary !== undefined ||
      !installedBlockStreets(kit, kit?.metadata.lock))
  )
    return {
      kind: "Unresolved",
      reason: "InvalidSource",
      detail: "Unlinked block street projection",
    };
  if (needsTributary(stock) || plan.tributary !== undefined) {
    const result = kit && kit.stock === stock && openSpring(request, plan, kit);
    return (
      result || {
        kind: "Unresolved",
        reason: "InvalidSource",
        detail: "No verified signed spring authority",
      }
    );
  }
  const paired = plan.avenue !== undefined && plan.feeders !== undefined;
  const dense = installedDensePages(kit, kit?.metadata.lock);
  if (paired || dense || streets) {
    const refusal: FrontierRefusal = {
      kind: "Unresolved",
      reason: "InvalidSource",
      detail: paired
        ? "Unlinked or invalid paired road projection."
        : "Unlinked or invalid dense signed page projection.",
    };
    try {
      if (!kit || kit.stock !== stock || (paired && !installedConnector(kit, kit.metadata.lock)))
        return refusal;
      // The public entry can also be called in process. Apply the same
      // canonical input ceiling *before* copying. Never freeze a caller.
      const source = { request, plan };
      canonicalJson(source);
      ({ request, plan } = freezeData(structuredClone(source)));
    } catch {
      return refusal;
    }
  }
  const source = baseBoundary(request, plan, stock);
  if (
    source.kind !== "Planned" ||
    (request.frontages === undefined &&
      plan.districts === undefined &&
      plan.feeders === undefined &&
      plan.avenue === undefined &&
      !streets)
  )
    return source;
  const field = kit && kit.stock === stock ? checkedNetwork(request, source, kit) : undefined;
  if (!field || !kit || kit.stock !== stock || !plan.districts)
    return {
      kind: "Unresolved",
      reason: "InvalidSource",
      detail: "Unverified signed district or missing placement authority.",
    };
  const growth = Object.freeze({
    stock,
    ...indexSignedPlots(plan.districts, streets ? kit : undefined),
  });
  const pads = new Map<string, number>();
  for (const plot of plan.districts) {
    // A block on the other side of the apron reads the exact same heights.
    // No consult of neighbours' residence, cache hits or generation sequence.
    visitPad(plot.item, (x, z) => {
      pads.set([x, z].join(":"), plot.item.y);
      return true;
    });
  }
  const result: SiteFrontier = {
    ...field,
    growth,
    sample(x, z) {
      const sample = field.sample(x, z),
        grade = pads.get([x, z].join(":"));
      // Local samples in the recovery reader can be freshly repaved
      // working tiles. Expose only the immutable, canonically identical
      // owned tiles; never give a caller a reference into that scratch.
      if (paired && x >= 0 && x < plan.size && z >= 0 && z < plan.size) {
        const tile = plan.tiles[z * plan.size + x];
        if (!tile) throw Error("Missing issued ground");
        return tile;
      }
      // Preserve the address, slope and contact of every legal street,
      // including its approach landing. No river or original halo is zonable.
      return grade === undefined || sample.road
        ? sample
        : { ...sample, y: grade, vegetation: 0, rock: 0 };
    },
  };
  if (!paired && !dense && !streets) return result;
  // Port vectors may otherwise alias the shared cardinal directions.
  const owned = Object.freeze({
    ...result,
    ports: freezeData(structuredClone(field.ports)),
  });
  if (plan.blockStreets && installedStreetSections(kit, kit.metadata.lock)) {
    const scopes = commonRims(request.frontages ?? []);
    const domains = plan.blockStreets.map(({ zone, port }) => {
      const box = scopes.find((z) => z.id === zone);
      if (!box) throw Error("Missing verified block region");
      return { port, zone: box };
    });
    sections.set(owned, domains);
    if (installedUrbanLink(kit, kit.metadata.lock) && plan.blockStreets.some((r) => r.crossLink)) {
      const axes = new Map<string, 0 | 1>();
      for (const r of plan.blockStreets)
        if (r.crossLink) {
          const { axis, point, distance } = linkChart(r.crossLink);
          for (let i = 0; i <= distance; i++) axes.set(point(i).join(":"), axis);
        }
      crossings.set(owned, axes);
    }
    if (plan.blockStreets.some((r) => r.promenade)) {
      const table = new Map<string, PromenadeBand>();
      for (const route of plan.blockStreets) {
        if (!route.promenade) continue;
        const f = promenadeFrame(route.promenade, installedUrbanBearing(kit, kit.metadata.lock));
        if (!f) throw Error("Unverified promenade");
        for (let i = f.first + 1; i < f.last; i++) {
          const band = promenadeBand(f, i, route.walkWidth);
          if (!band) throw Error("Missing promenade interval");
          freezeData(band);
          for (let c = band.low; c <= band.high; c++)
            table.set((f.axis === 0 ? [i, c] : [c, i]).join(":"), band);
        }
      }
      promenades.set(owned, table);
      const masks = new Map<string, number>();
      for (const { front, item } of plan.districts) {
        const key = front.join(":");
        if (table.has(key)) masks.set(key, (masks.get(key) ?? 0) | (1 << (item.turn + 2) % 4));
      }
      landingMasks.set(owned, masks);
    }
    if (plan.blockStreets.some((g) => g.collectorLane !== undefined)) {
      const table = new Map<string, MotorStation>();
      for (const route of plan.blockStreets) {
        if (route.collectorLane === undefined) continue;
        const p = owned.ports.find((v) => v.id === route.port);
        const axis = p?.out[0] === 0 ? 1 : 0;
        const section = p && collectorSection(plan.cellSize, route.collectorLane, axis, route.rows);
        if (!section || !installedStreetLanes(kit, kit.metadata.lock))
          return {
            kind: "Unresolved",
            reason: "InvalidSource",
            detail: "Unverified signed road profile",
          };
        for (const c of route.columns)
          for (let i = section.first; i <= section.last; i++) {
            const x = axis === 0 ? i : c,
              z = axis === 0 ? c : i;
            table.set(String(x) + ":" + String(z), section);
          }
        if (route.transverseLane === undefined) continue;
        const graph = junctionNetwork(route, axis, plan.cellSize);
        if (!graph || !installedStreetJunctions(kit, kit.metadata.lock))
          return {
            kind: "Unresolved",
            reason: "InvalidSource",
            detail: "Unverified signed motor junction",
          };
        const { transverse, across } = graph;
        if (graph.terminal) table.set(graph.terminal.at.join(":"), graph.terminal.profile);
        const crossing = Object.freeze({ ...transverse, crosswalk: true as const });
        for (const [row, junctions] of across) {
          for (let c = transverse.first; c <= transverse.last; c++) {
            const x = axis === 0 ? row : c,
              z = axis === 0 ? c : row;
            const onPath =
              owned.sample(x + (axis === 0 ? 1 : 0), z + (axis === 1 ? 1 : 0)).road ||
              owned.sample(x - (axis === 0 ? 1 : 0), z - (axis === 1 ? 1 : 0)).road;
            const profile = junctions.get(c) ?? (onPath ? crossing : transverse);
            table.set(String(x) + ":" + String(z), profile);
          }
        }
      }
      collectors.set(owned, table);
    }
  }
  signedSources.set(owned, kit);
  return owned;
}
