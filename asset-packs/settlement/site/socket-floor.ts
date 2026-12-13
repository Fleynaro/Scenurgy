import type { SpatialBudget } from "@scenurgy/spatial-solver";
import {
  stockExtents,
  type SiteStockRegistry,
  type StockObservation,
  type SupportDelivery,
} from "../builders/site/stock";
import { stockSeed, type SiteBounds, type SitePoint } from "../builders/site/stream";
import type { ServiceContact } from "../semantics/services";
import type { SiteItem, SiteRequest } from "./model";
import { nativeFloorBearing, siteFloorContact, SiteFloorBearingFailure } from "./floor-bearing";
import type { Floor } from "./interiors";
import type { SiteFloorSocket } from "./socket";

/** Stock observation is local to the host. 30 µm covers the round trip
 * through native Float32 buffers; it is not a placement allowance. */
const tol = 0.00003;
type Contact = NonNullable<ServiceContact["interior"]>;
export interface Scope {
  readonly item: SiteItem;
  readonly contact: Contact;
}

/** @param points - Actual corners of a projected rectangular plate or gate.
 * @param u - First varying coordinate. @param v - Second varying coordinate.
 * @param box - Measured limits. @returns A compact corner mask for one
 * nondegenerate triangle or zero. The two faces must use the same
 * physical diagonal, not merely share an area and bounding rectangle. */
function mask(points: readonly SitePoint[], u: 0 | 2, v: 1 | 2, box: SiteBounds) {
  if (points.length !== 3 || box.min[u] === box.max[u] || box.min[v] === box.max[v]) return 0;
  let seen = 0;
  for (const p of points) {
    if (
      (p[u] !== box.min[u] && p[u] !== box.max[u]) ||
      (p[v] !== box.min[v] && p[v] !== box.max[v])
    )
      return 0;
    const corner = 1 << (Number(p[u] === box.max[u]) + 2 * Number(p[v] === box.max[v]));
    if (seen & corner) return 0;
    seen |= corner;
  }
  return seen;
}

/** A measured rectangle; duplicate, missing or incompatible halves fail. */
class Rectangle {
  private bounds?: SiteBounds;
  private corners = 0;
  /** @param box - Physical face extents, not nominal room bounds.
   * @param bits - Three distinct corner indices. */
  add(box: SiteBounds, bits: number) {
    if (!bits || this.corners === 15) return false;
    const old = this.bounds;
    if (
      old &&
      (((bits & this.corners) !== 6 && (bits & this.corners) !== 9) ||
        old.min.some((v, i) => box.min[i] !== v) ||
        old.max.some((v, i) => box.max[i] !== v))
    )
      return false;
    this.corners |= bits;
    this.bounds = box;
    return true;
  }
  /** @returns The unique physical panel, never a single half. */
  read() {
    return this.corners === 15 ? this.bounds : undefined;
  }
}

/** @param grant - Trusted local geometric obligation, never a command rectangle.
 * @param contact - Independently installed clearance policy.
 * @returns One small accumulator per distinct room, shared by all of its
 * occupants. Each cap is authenticated against the actual donor's named
 * slots, and unknown triangles obstruct the usable volume conservatively. */
function observe(grant: SiteFloorSocket, contact: Contact) {
  const {
    region: [a, b, c, d],
    elevation: y,
    gate,
    along,
    surface,
  } = grant;
  const { margin, aisle, headroom } = contact;
  const x = a + margin,
    X = c - margin,
    z = b + margin,
    Z = d - margin;
  const across = along === "x";
  const axis = across ? 0 : 2,
    transverse = across ? 2 : 0;
  const centre = across ? (b + d) / 2 : (a + c) / 2;
  const anchor = gate.edge === "min" ? (across ? a : b) : across ? c : d;
  if (
    ![a, b, c, d, y, gate.rise].every(Number.isFinite) ||
    !surface ||
    !gate.slot ||
    !(x < X && z < Z && (across ? Z - z : X - x) > aisle && gate.rise >= headroom) ||
    !["x", "z"].includes(along) ||
    !["min", "max"].includes(gate.edge)
  )
    return;
  const sheets = { near: new Rectangle(), far: new Rectangle() };
  const lintels = { near: new Rectangle(), far: new Rectangle() };
  const obstacles: SiteBounds[] = [];
  let valid = true,
    unknown = false;
  return {
    /** @param part - Real surface identity. @param points - Local vertices.
     * @param tier - Requested representation. @param physical - Must be
     * proven at the exact slot, never inferred from the material name.
     * @param box - Local triangle extents shared across the host's probes. */
    inspect(
      part: string,
      points: readonly SitePoint[],
      tier: "near" | "far",
      physical: ReturnType<typeof siteFloorContact>,
      box: SiteBounds,
    ) {
      if (!valid) return;
      const { min, max } = box;
      if (part === gate.slot) {
        unknown ||= physical === "IncompleteContext";
        valid =
          physical === "Bearing" &&
          Math.abs(min[axis] - anchor) < tol &&
          Math.abs(max[axis] - anchor) < tol &&
          Math.abs((min[transverse] + max[transverse]) / 2 - centre) < tol &&
          max[transverse] - min[transverse] >= aisle &&
          Math.abs(min[1] - y - gate.rise) < tol &&
          lintels[tier].add(box, mask(points, transverse, 1, box));
        return;
      }
      if (
        max[0] <= x ||
        min[0] >= X ||
        max[2] <= z ||
        min[2] >= Z ||
        max[1] < y - tol ||
        min[1] >= y + headroom
      )
        return;
      if (part === surface && Math.abs(min[1] - y) < tol && min[1] === max[1]) {
        unknown ||= physical === "IncompleteContext";
        const [p, q, r] = points;
        valid =
          physical === "Bearing" &&
          !!p &&
          !!q &&
          !!r &&
          (q[2] - p[2]) * (r[0] - p[0]) > (q[0] - p[0]) * (r[2] - p[2]) &&
          min[0] <= x &&
          max[0] >= X &&
          min[2] <= z &&
          max[2] >= Z &&
          sheets[tier].add(box, mask(points, 0, 2, box));
        return;
      }
      if (max[1] <= y - tol) return;
      // No solid or decorative intruder may bisect the through lane.
      if (min[transverse] < centre + aisle / 2 && max[transverse] > centre - aisle / 2)
        valid = false;
      else obstacles.push(box);
    },
    missing: () => unknown,
    /** @returns A single common support height or no floor; differing
     * LOD datums cannot be reconciled by moving a published entity. */
    read(): Floor | undefined {
      const near = sheets.near.read(),
        far = sheets.far.read();
      if (
        !valid ||
        !near ||
        !far ||
        !lintels.near.read() ||
        !lintels.far.read() ||
        near.min[1] !== far.min[1]
      )
        return;
      return {
        y: near.min[1],
        x: (X - x) / 2,
        z: (Z - z) / 2,
        headroom,
        aisle,
        obstacles,
        local: { x: (x + X) / 2, z: (z + Z) / 2, across },
      };
    },
  };
}

/** @param owner - The measured host; no descendant or self contacts.
 * @param grants - Exact bindings to this host after semantic and cycle checks.
 * @param request - Survey pitch and seed. @param stock - Installed capabilities.
 * @param budget - Shared search account.
 * @param delivery - Observed detached host phase, not an optimistic connection.
 * @param unavailable - Optional observer of a missing required native measurement.
 * @returns Directly measured room support per dependent. Observe both tiers exactly once for the whole host,
 * not once per furnishing. Only the small active grant set sees each face. */
export function socketFloors(
  owner: SiteItem,
  grants: readonly Scope[],
  request: SiteRequest,
  stock: SiteStockRegistry,
  budget?: SpatialBudget,
  delivery?: SupportDelivery,
  unavailable?: () => void,
) {
  const refuse = (unknown = false) => {
    if (unknown) unavailable?.();
    if (budget)
      throw new SiteFloorBearingFailure(unknown ? "IncompleteContext" : "RejectedAssignment");
  };
  const locate = stock.form(owner.form)?.locateSocket;
  if (!locate || grants.length > 16) {
    refuse();
    return;
  }
  const probes = new Map<string, NonNullable<ReturnType<typeof observe>>>();
  const keys = new Map<string, string>();
  for (const { item, contact } of grants) {
    const socket = item.socket;
    if (!socket || contact.bearing !== nativeFloorBearing) {
      refuse();
      return;
    }
    const key = JSON.stringify([
      socket.name,
      contact.surface,
      contact.margin,
      contact.aisle,
      contact.headroom,
    ]);
    keys.set(item.id, key);
    if (probes.has(key)) continue;
    let probe: ReturnType<typeof observe>;
    try {
      const grant = locate(
        owner,
        owner.depth * request.cellSize,
        stockSeed(owner.id, request.seed),
        socket.name,
      );
      if (grant?.family === contact.surface) probe = observe(grant, contact);
    } catch {
      // The supplier could not read its grant. This is not evidence of
      // a blocked room. Never intercept budget/abort during the mesh scan.
      refuse(true);
      return;
    }
    if (!probe) {
      refuse();
      return;
    }
    probes.set(key, probe);
  }
  const inspect: StockObservation = (part, points, tier, _material, approach, optical, solid) => {
    const low: [number, number, number] = [Infinity, Infinity, Infinity],
      high: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    for (const p of points)
      for (const i of [0, 1, 2] as const) {
        low[i] = Math.min(low[i], p[i]);
        high[i] = Math.max(high[i], p[i]);
      }
    const box: SiteBounds = { min: low, max: high };
    // Scoped masonry requires an opaque surface as well as a true bearing.
    // Neither visibility nor a common name implies physical membership.
    const contact = siteFloorContact(solid);
    const physical = approach
      ? "RejectedAssignment"
      : contact !== "Bearing"
        ? contact
        : !optical
          ? "IncompleteContext"
          : optical.kind === "opaque"
            ? "Bearing"
            : "RejectedAssignment";
    for (const probe of probes.values()) probe.inspect(part, points, tier, physical, box);
  };
  const body = stockExtents(
    owner,
    request.cellSize,
    request.seed,
    () => budget?.spend(probes.size),
    stock,
    Object.assign(inspect, { slotDetail: "both" as const }),
    false,
    undefined,
    delivery,
  );
  if (!body) {
    refuse(true);
    return;
  }
  const floors = new Map<string, Floor>();
  for (const [id, key] of keys) {
    const probe = probes.get(key),
      floor = probe?.read();
    if (!floor || floor.y + floor.headroom > body.max[1]) {
      refuse(probe?.missing());
      return;
    }
    floors.set(id, floor);
  }
  return floors;
}
