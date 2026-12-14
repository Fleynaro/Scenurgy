import { frontierContactIndexBytes } from "../../builders/site/frontier-resources";
import { foundationCut, seamCharge } from "./page-seam";
import { commonGrade, gradeScopes } from "./side-grade";
import { promenadeNormal } from "./promenade";
import { commonRims, fitsRim } from "./urban-rim";
import { pairedDistricts } from "./urban-pairs";
import { streetChord } from "./street-chord";
import { FrontEnvelope, angledFaceBytes, frontSweep } from "../../builders/site/oblique-front";
import { wallDemand } from "./wall-share";
import { WallRead, type FrontSpan } from "./wall-read";
import { NativeFootprint, matchesStreetFootprint, type StreetFootprint } from "./massing";
import { rigidExterior, rigidOpening } from "../../builders/site/fabrication";
import { rigidVariant } from "../../builders/site/rigid-variant";
import {
  installedStreetFronts,
  installedUrbanBearing,
  installedUrbanContact,
  installedUrbanSupport,
  installedUrbanBlocks,
  installedDensePages,
} from "./connection-identity";
import { stockExtents, type SiteStockRecipe } from "../../builders/site/stock";
import { directions } from "../lattice";
import { densePageOwnerLimit, frontierSide } from "../frontier";
import { matchesParcel } from "../parcel";
import { sitePathLiftM, sitePedestrian, type Cell, type SitePlacement } from "../model";
import {
  blockPremisesLimit,
  isStreetNormal,
  frontageGroupLimit,
  containsStation,
  plotId,
  regionIssue,
  type FrontageZone,
  type RegionContext,
  type StreetPlot,
} from "./contracts";

/** Existing dry-lot cut/fill ceiling in metres. A small pitch may allow less
 * than the engineering cap; a wider grid does not make a cliff buildable. */
export const frontageEarthworkLimit = (pitch: number): number => Math.min(3, pitch * 0.8);

/** Exact owning block for an integer parcel centre. Floor rather than truncation
 * is essential for negative addresses (e.g. station -1 belongs to block -1).
 * @param at - Signed station. @returns The canonical signed block key. */
export const districtBlock = ([x, z]: Cell) =>
  [Math.floor(x / frontierSide), Math.floor(z / frontierSide)].join(":");

/** @param kit - Trusted provider linkage. @param zone - Required frontage use.
 * @param row - Local provider. @returns Whether the declared service, dry support
 * and approach contracts match. Subtractive ground joints need their own cut proof. */
export function serves({ kit }: RegionContext, zone: FrontageZone, row: SiteStockRecipe): boolean {
  return (
    (!zone.footprint || rigidExterior(row)) && suppliesDryFrontage(kit.metadata, zone.type, row)
  );
}

/** @param catalog - Exact active type hierarchy. @param role - Requested abstract type.
 * @param row - One installed native provider. @returns Shared dry frontage eligibility.
 * This tests a capability, never proof that a particular ground parcel is free. */
export function suppliesDryFrontage(
  catalog: RegionContext["kit"]["metadata"],
  role: string,
  row: SiteStockRecipe,
): boolean {
  return (
    !row.water &&
    !row.groundJoint &&
    (row.entrance || row.useApproach) &&
    catalog.hasActiveType(role, { setting: "site:setting" }) &&
    catalog.isSubtype(row.type, role)
  );
}

/** Enumerate the entire pad and its one-station earthwork apron. Both halves
 * of an adjacent shared quad must see the same height even when its owner
 * belongs to a different block. @param p - Odd, metric-checked oriented parcel.
 * @param visit - Called at each station with integer local XZ offsets and an
 * indication of whether this is a foundation station. @returns True on complete coverage. */
export function visitPad(
  p: SitePlacement,
  visit: (x: number, z: number, foundation: boolean) => boolean,
): boolean {
  const [dx, dz] = directions[p.turn],
    u = (p.width + 1) / 2,
    v = (p.depth + 1) / 2;
  for (let j = -v; j <= v; j++)
    for (let i = -u; i <= u; i++) {
      const x = p.at[0] + dz * i + dx * j,
        z = p.at[1] - dx * i + dz * j;
      if (!visit(x, z, Math.abs(i) < u && Math.abs(j) < v)) return false;
    }
  return true;
}

/** Exact stationary reservation bounds shared by lot verification and the road
 * search's cheaper capacity hint. This does not read lanes, terrain or grants.
 * @param zone - Original half-open district. @param n - Retained survey side.
 * @param p - Complete odd footprint and quarter turn. @returns Whether its
 * grading apron fits the permitted page partition for this single owner. */
export function fitsDistrictFootprint(
  zone: FrontageZone,
  n: number,
  { at: [x, z], turn, width, depth }: Pick<SitePlacement, "at" | "turn" | "width" | "depth">,
): boolean {
  const hx = ((turn % 2 ? depth : width) + 1) / 2;
  const hz = ((turn % 2 ? width : depth) + 1) / 2;
  const cut = foundationCut({ at: [x, z], turn, width, depth }, zone.sideSeam);
  return (
    containsStation(zone, x - hx, z - hz) &&
    containsStation(zone, x + hx, z + hz) &&
    fitsRim(zone.outline, x, z, hx, hz) &&
    (x + hx < -1 || x - hx > n || z + hz < -1 || z - hz > n) &&
    (cut === undefined || (!!cut && zone.pageSeam === true && zone.subdivide === true))
  );
}

/** A conservative source-side fit check independent of the constructive search.
 * @param context - Original field plus independently authorized bounds/negatives.
 * @param zone - Required ownership. @param lot - Oriented proposed recipe.
 * @returns True only for one dry, existing port facing a complete exterior pad. */
export function fitsDistrict(context: RegionContext, zone: FrontageZone, lot: StreetPlot): boolean {
  const { field, grant } = context,
    { item: p, front, port } = lot,
    step = field.plan.cellSize;
  const pair = (v: readonly number[]) =>
    Array.isArray(v) && v.length === 2 && v.every(Number.isSafeInteger);
  const direction = directions[p.turn];
  if (
    p.turn < 0 ||
    p.turn > 3 ||
    !Number.isSafeInteger(p.turn) ||
    !pair(p.at) ||
    !pair(front) ||
    p.id !== plotId(zone.id, front, p.turn) ||
    lot.zone !== zone.id ||
    p.width > frontierSide - 2 ||
    p.depth > frontierSide - 2 ||
    !fitsDistrictFootprint(zone, field.plan.size, p) ||
    (zone.promenade && !promenadeNormal(zone.promenade, front, p, step, zone.walkWidth))
  )
    return false;
  const far = (p.depth + 1) / 2;
  if (front[0] !== p.at[0] + direction[0] * far || front[1] !== p.at[1] + direction[1] * far)
    return false;
  const target = field.sample(...front);
  if (
    !target.road ||
    target.bridge ||
    target.water ||
    target.excluded ||
    !target.port ||
    target.port !== port ||
    target.y !== p.y
  )
    return false;
  return visitPad(p, (x, z, foundation) => {
    if (grant.excluded.some((b) => containsStation(b, x, z))) return false;
    const t = field.sample(x, z);
    if (t.water || t.bridge || t.excluded || t.streetReserve) return false;
    if (t.road) return !foundation && t.port === port && t.y === p.y;
    // A local permit does not flatten a cliff. Bound cut/fill relative to pitch
    // and in metres, irrespective of the apparent screen-space slope.
    return Math.abs(t.y - p.y) <= frontageEarthworkLimit(step);
  });
}

// This stock allowance already covered one complete page. A second owner
// shares it instead of doubling geometry or the native reservation.
export const stockPageBytes = 1536 * 1024;

/** @param context - Fixed stock, pitch and seed for one independent pass.
 * @param walls - Optional, attempt-local side channel for scoring approved poses;
 * no wire field, receiver decision or cached proof depends on its presence.
 * @returns An attempt-local physical verifier. Separate instances share only
 * measurements of the SAME native local-space prototype. Each address pays
 * its own full page cost. Durability, other realms, readback, subsequent
 * attempts and unrelated builders never inherit the cache. */
export function districtProof(context: RegionContext, walls?: WeakMap<SitePlacement, FrontSpan>) {
  const { field, kit } = context;
  const active = field.plan.blockStreets && installedUrbanBlocks(kit, context.grant.catalog);
  const angles = active && installedStreetFronts(context.kit, context.grant.catalog);
  const support = angles && installedUrbanSupport(kit, context.grant.catalog);
  const narrow = support && installedUrbanContact(kit, context.grant.catalog);
  const sizes = new Map<
    string,
    {
      bytes: number;
      corners: number;
      envelope: FrontEnvelope | undefined;
      wall: FrontSpan | undefined;
      body: ReturnType<NativeFootprint["span"]>;
    }
  >();
  const proof = (
    p: SitePlacement,
    spend: () => void,
    size: (bytes: number, angle?: Cell, advanceMm?: number) => void,
    normal?: Cell,
    inset = false,
    footprint?: StreetFootprint,
  ): boolean => {
    const variant = active ? rigidVariant(kit.stock, p, field.plan.seed) : undefined;
    // An unproven silhouette is not a fit. The historical nonrigid path
    // remains eligible only when the director did not ask for this evidence.
    if (footprint && variant === undefined) return false;
    if (variant === undefined)
      return measuredDistrict(context, p, spend, (n) => {
        size(n);
      });
    // Y participates in absolute envelope limits. Translation in XZ and a
    // quarter turn are rigid isometries; the solver always re-checks their
    // actual apron, support, door, port and ownership independently.
    // Cache supports only in the exact pad bearing. Translating a stock
    // prototype is free; a new sweep pays the full native measurement debit.
    const sweep = support && normal && inset ? frontSweep(p, normal) : undefined;
    const key = JSON.stringify([
      p.form,
      p.width,
      p.depth,
      p.floors,
      p.style.period,
      p.style.richness,
      p.style.hue,
      p.y,
      variant,
      sweep,
      ...(footprint ? ["body"] : []),
    ]);
    let measuredStock = sizes.get(key);
    if (measuredStock === undefined) {
      const envelope = angles ? new FrontEnvelope(sweep) : undefined;
      const door = walls && sweep ? rigidOpening(kit.stock.form(p.form)) : undefined;
      const gauge = door?.wall && door.kind === "door" ? new WallRead(door) : undefined;
      const body = footprint ? new NativeFootprint() : undefined;
      let measured = 0,
        corners = 0;
      if (
        !measuredDistrict(
          context,
          p,
          spend,
          (n, indices) => {
            measured = n;
            corners = indices;
          },
          variant,
          envelope,
          gauge,
          body,
        )
      )
        return false;
      measuredStock = {
        bytes: measured,
        corners,
        envelope,
        wall: gauge?.span(),
        body: body?.span(),
      };
      sizes.set(key, measuredStock);
    }
    const { bytes, envelope, body } = measuredStock;
    if (footprint && (!body || !matchesStreetFootprint(body, footprint))) return false;
    if (
      normal &&
      envelope &&
      bytes + angledFaceBytes <= stockPageBytes &&
      envelope.joint(p, field.plan.cellSize, normal)
    ) {
      spend();
      if (measuredStock.wall) walls?.set(p, measuredStock.wall);
      let reservation = bytes + angledFaceBytes;
      // A signed city draws its compact rigid exterior identically at both
      // detail tiers. The approach replaces one stock quad with two, hence
      // six additional index corners. Even if the entire body were solid
      // and no two triangles shared a vertex, this many contact vertices
      // would suffice. Use the SAME per-owner stride as cold readback.
      //
      // Re-establish eligibility at *each* address, never on the cached
      // prototype. A sibling with the very same mesh can span two pages;
      // its independent 32-bit worst-case clipping escrow does not change.
      // The original single-owner ceiling above and 32-bit render charge
      // apply regardless of this width proof. The final page must still
      // pass the indexed whole-scene census, including all neighbours.
      if (narrow && inset && foundationCut(p, true) === undefined) {
        const corners = measuredStock.corners + 6;
        reservation -= corners * (4 - frontierContactIndexBytes(corners));
      }
      size(
        reservation,
        normal,
        inset ? envelope.advance(p, field.plan.cellSize, normal) : undefined,
      );
    } else size(bytes);
    return true;
  };
  return context.coldGeometry?.wrap(context, proof, walls) ?? proof;
}

/** Per-candidate physical verification. Both emitted tiers must fit the same
 * rotated parcel. A recipe does not pass merely because its descriptor does.
 * @param context - Verified pitch, seed and installed construction functions.
 * @param p - Checked plot entry. @param spend - Independent bounded face charge.
 * @param size - Original worst-case byte charge and fan index count of the same stream.
 * @param variant - A local-space template variant, never a placement ID.
 * @param envelope - Optional attempt-local doorway and full body evidence.
 * @param gauge - Observe masonry on the same charged compact prototype.
 * @param body - If required, observe the actual exterior but never its generated approach.
 * @returns True when all emitted vertices and the detail input fit the reservation. */
function measuredDistrict(
  context: RegionContext,
  p: SitePlacement,
  spend: () => void,
  size: (nearBytes: number, corners: number) => void,
  variant?: number,
  envelope?: FrontEnvelope,
  gauge?: WallRead,
  body?: NativeFootprint,
): boolean {
  const { field, kit } = context,
    { cellSize, seed } = field.plan;
  const x = (p.width * cellSize) / 2,
    z = (p.depth * cellSize) / 2;
  // At a small pitch a sloped tile can overhang its plot by centimetres.
  // Give overhangs part of the separately locked apron, and only above
  // the road clearance. A low wall or leaning column is not a roof.
  const clearance = sitePathLiftM + sitePedestrian.height + sitePedestrian.skinMetres;
  let charge = 0,
    corners = 0;
  const check = { safe: true };
  const compact = field.plan.blockStreets !== undefined;
  const bounds = stockExtents(
    p,
    cellSize,
    seed,
    spend,
    kit.stock,
    (part, points, detail, _material, approach) => {
      envelope?.add(points, approach);
      if (!approach) {
        gauge?.add(part, points);
        body?.add(points);
      }
      // A near vertex carries position/normal/colour (40 B) plus a 12 B contact
      // copy. Charge two 32-bit indices per triangle corner even on 16-bit draws.
      const outside = (u: number, v: number) => Math.abs(u) > x + 2e-6 || Math.abs(v) > z + 2e-6;
      if (points.some(([u, , v]) => outside(u, v))) {
        // A sloping facade rib can have a recessed foot and an overhanging head.
        // Clip the convex hull of its construction face at the clearance plane.
        // Testing every low vertex and low/high segment is conservative for
        // triangulated or concave faces, unlike just testing the vertex heights.
        for (const [u, h, v] of points) {
          if (h > clearance) continue;
          if (outside(u, v)) check.safe = false;
          for (const [a, b, c] of points)
            if (b > clearance) {
              const t = (clearance - h) / (b - h);
              if (outside(u + (a - u) * t, v + (c - v) * t)) check.safe = false;
            }
        }
      }
      if (detail === "near" || compact) {
        charge += 52 * points.length + 24 * (points.length - 2);
        corners += 3 * (points.length - 2);
      }
    },
    compact,
    variant,
  );
  if (!bounds || !check.safe || charge > stockPageBytes) return false;
  size(charge, corners);
  const eps = cellSize * 0.2;
  return (
    bounds.min[0] >= -x - eps &&
    bounds.max[0] <= x + eps &&
    bounds.min[2] >= -z - eps &&
    bounds.max[2] <= z + eps &&
    p.y + bounds.min[1] >= -64 &&
    p.y + bounds.max[1] <= 256
  );
}

/** @param context - Exact catalog and complete retained occupancy. @param plots - New
 * owners only. @returns Whether every previously applicable global type cap survives. */
export function withinLimits(context: RegionContext, plots: readonly StreetPlot[]): boolean {
  const limits = context.field.limits;
  if (!limits?.length) return true;
  const { stock, metadata } = context.kit;
  const types = [...context.field.plan.placed, ...plots.map((l) => l.item)].map(
    (p) => stock.form(p.form)?.type,
  );
  return limits.every(
    (b) => types.filter((t) => t !== undefined && metadata.isSubtype(t, b.type)).length <= b.max,
  );
}

/** Independently re-read every installed type, contact, measured envelope,
 * aperture, occupancy and count. Never use search scores or visit order as evidence.
 * @param context - Host scope. @param zones - Original demands. @param plots - Untrusted
 * proposed records. @param observe - Optional native measurement from this exact
 * successful pass. @returns Whether this complete proposal is safe to bind. */
export function verifyDistricts(
  context: RegionContext,
  zones: readonly FrontageZone[],
  plots: readonly StreetPlot[],
  observe?: (bytes: number) => void,
): boolean {
  try {
    const list = (x: unknown): boolean => Array.isArray(x);
    if (
      !context.field.plan.blockStreets &&
      zones.some(
        (z) =>
          z.collectorLane !== undefined || z.subdivide || z.outline || z.promenade || z.footprint,
      )
    )
      return false;
    const limit =
      context.field.plan.blockStreets && installedUrbanBlocks(context.kit, context.grant.catalog)
        ? blockPremisesLimit
        : frontageGroupLimit;
    if (regionIssue(context, zones) || !list(plots) || plots.length > limit) return false;
    const effective = commonRims(zones);
    const paired = pairedDistricts(context, zones);
    const grants = gradeScopes(effective, paired);
    const legacy = installedDensePages(context.kit, context.kit.metadata.lock);
    const owned = new Map<string, { count: number; bytes: number; domain: string | undefined }>(),
      // A null value is a physically accounted strip with two owners.
      // Reconstruct occupancy from the actual receivers, never solver order.
      locks = new Map<string, StreetPlot | null>(),
      counts = new Map<string, number>();
    const share = wallDemand(effective, context.field.plan.cellSize);
    const walls = share ? new WeakMap<SitePlacement, FrontSpan>() : undefined;
    const measure = districtProof(context, walls);
    let faces = 0;
    for (const lot of plots) {
      const zone = effective.find((s) => s.id === lot.zone);
      if (!zone) return false;
      const p = lot.item,
        stock = context.kit.stock.form(p.form),
        step = context.field.plan.cellSize;
      if (
        !stock ||
        !serves(context, zone, stock) ||
        !matchesParcel(stock, p, step) ||
        !Number.isSafeInteger(p.floors) ||
        p.support !== "land" ||
        !Object.is(p.entrance, true) ||
        p.joint ||
        p.bay ||
        p.pin ||
        p.facing !== undefined ||
        p.region ||
        p.allowedCells ||
        (zone.floors
          ? p.floors < zone.floors[0] || p.floors > zone.floors[1]
          : p.floors !== stock.floors)
      )
        return false;
      const style = zone.style ?? context.field.plan.style;
      if (
        p.style.hue !== style.hue ||
        p.style.period !== style.period ||
        p.style.richness !== style.richness ||
        !fitsDistrict(context, zone, lot)
      )
        return false;
      const b = districtBlock(p.at);
      const cut = foundationCut(p, zone.sideSeam);
      if (
        cut === false ||
        (cut && rigidVariant(context.kit.stock, p, context.field.plan.seed) === undefined)
      )
        return false;
      const peerKey = cut?.peer.join(":");
      const domain = paired.get(lot.zone);
      const capacity = legacy || domain !== undefined ? densePageOwnerLimit : 1;
      const page = owned.get(b) ?? { count: 0, bytes: 0, domain };
      if (page.domain !== domain || page.count >= capacity) return false;
      const peer = peerKey ? (owned.get(peerKey) ?? { count: 0, bytes: 0, domain }) : undefined;
      if (peer && (domain === undefined || peer.domain !== domain || peer.count >= capacity))
        return false;
      if (
        !visitPad(p, (x, z, foundation) => {
          const key = [x, z].join(":");
          const previous = locks.get(key);
          if (previous !== undefined) {
            if (foundation || !previous || !commonGrade(grants, previous, lot, context.field, key))
              return false;
            // Both margins, not just one of them, must own this specific
            // lateral sample. Neither end of a door may be co-reserved.
            const axis = p.turn % 2 ? 1 : 0;
            const at = axis ? z : x;
            for (const owner of [p, previous.item])
              if (Math.abs(at - owner.at[axis]) !== (owner.width + 1) / 2) return false;
            locks.set(key, null);
          } else locks.set(key, lot);
          return true;
        })
      )
        return false;
      let normal: Cell | undefined, advanceMm: number | undefined;
      if (
        !measure(
          p,
          () => {
            if (++faces > 300_000) throw Error("Exceeded readback");
          },
          (size, angle, advance) => {
            advanceMm = advance;
            if (peer) {
              const charge = seamCharge(size);
              peer.bytes += charge;
              page.bytes += charge;
            } else page.bytes += size;
            normal = angle;
          },
          streetChord(context, effective, lot),
          zone.walkWidth !== undefined,
          zone.footprint,
        ) ||
        advanceMm !== lot.advanceMm ||
        (zone.promenade && !normal) ||
        (normal
          ? !isStreetNormal(
              lot.frontNormal,
              installedUrbanBearing(context.kit, context.grant.catalog),
            ) ||
            lot.frontNormal[0] !== normal[0] ||
            lot.frontNormal[1] !== normal[1]
          : lot.frontNormal !== undefined) ||
        (peer && peer.bytes > stockPageBytes) ||
        page.bytes > stockPageBytes
      )
        return false;
      page.count++;
      owned.set(b, page);
      if (peer && peerKey) {
        peer.count++;
        owned.set(peerKey, peer);
      }
      counts.set(zone.id, (counts.get(zone.id) ?? 0) + 1);
    }
    const ready =
      zones.every((zone) => {
        const n = counts.get(zone.id) ?? 0;
        return n >= zone.count[0] && n <= zone.count[1];
      }) &&
      withinLimits(context, plots) &&
      (!share || (!!walls && share.fits(plots, walls)));
    if (ready && observe) {
      let bytes = 0;
      for (const entry of owned.values()) bytes += entry.bytes;
      observe(bytes);
    }
    return ready;
  } catch {
    return false;
  }
}
