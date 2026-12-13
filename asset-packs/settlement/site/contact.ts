import type { Cell, SiteItem, SiteLink, SitePlacement, SiteTurn } from "./model";
export { usePorts } from "../semantics/services";

import { phaseFraction } from "./interior-phase";
import { matchesSocket } from "./socket";
import { defaultSiteStock, type SiteStockRegistry } from "../builders/site/stock";

/** @param item - Exact post-service role including any coupled contact.
 * @param at - Surveyed centre. @param turn - Outward quarter turn.
 * @param y - Measured foundation elevation. @returns A new placement, not an
 * endorsement. Both the ordinary search and any detached alternative must
 * prove its access, footprint, joint, grade and support against the same request. */
export function sitePlacement(
  item: SiteItem,
  at: Cell,
  turn: SitePlacement["turn"],
  y: number,
): SitePlacement {
  return { ...item, at, turn, y };
}

/** @param items - Concrete implementations after role and provider search.
 * @param edges - Ordered functional dependencies, including explicit reuse.
 * @param step - Survey spacing in metres.
 * @param registry - Installed physical and service contracts.
 * @param links - Admitted connections, not observed road pixels.
 * @returns Coupled stations sharing an approach axis, or a classified refusal.
 * A physical use port cannot bind multiple independent users simultaneously. */
export function pairStations(
  items: readonly SiteItem[],
  edges: readonly SiteLink[],
  step: number,
  registry: SiteStockRegistry = defaultSiteStock,
  links: readonly SiteLink[] = [],
) {
  // Rebuild all mates from trusted functional interfaces. A retained witness
  // cannot suppress a missing joint or introduce a joint with no service edge.
  const pending = new Map<string, SiteItem>();
  for (const item of items) {
    const copy = { ...item };
    delete copy.joint;
    delete copy.bay;
    delete copy.pavedEntry;
    pending.set(copy.id, copy);
  }
  const services = (form: string) => registry.form(form)?.services;
  const routed = new Set(links.flatMap((l) => (l.kind === "connect" ? [l.from, l.to] : [])));
  const consumers = new Map<string, Set<string>>();
  for (const edge of edges) {
    const a = pending.get(edge.from),
      b = pending.get(edge.to);
    if (
      !a ||
      !b ||
      a === b ||
      !registry.policy.contacts.some(
        ({ parent, dependency }) =>
          services(a.form)?.includes(parent) && services(b.form)?.includes(dependency),
      )
    )
      return "RejectedAssignment" as const;
    for (const contract of registry.policy.contacts) {
      if (
        !contract.interior ||
        !services(a.form)?.includes(contract.parent) ||
        !services(b.form)?.includes(contract.dependency)
      )
        continue;
      // Do not retrofit a prior owner just because another lane was painted
      // nearby. The host persists this exact joint as part of the admitted role.
      if (routed.has(a.id) && registry.form(a.form)?.pavedSill)
        pending.set(a.id, { ...a, pavedEntry: true });
      const prior = pending.get(b.id)?.bay;
      if (
        prior &&
        (prior.owner !== a.id ||
          prior.parent !== contract.parent ||
          prior.dependency !== contract.dependency)
      )
        return "RejectedAssignment" as const;
      pending.set(b.id, {
        ...b,
        bay: { owner: a.id, parent: contract.parent, dependency: contract.dependency },
      });
    }
    // The same directed edge can be justified by several rules. Capacity belongs
    // to the physical owner, so duplicate logical supports consume one slot.
    const capacity = registry.form(b.form)?.serviceCapacity;
    if (capacity !== undefined) {
      const uses = consumers.get(b.id) ?? new Set<string>();
      uses.add(a.id);
      if (uses.size > capacity) return "RejectedAssignment" as const;
      consumers.set(b.id, uses);
    }
  }
  const candidates = edges.flatMap((e) => {
    const a = pending.get(e.from),
      b = pending.get(e.to);
    if (!a || !b) return [];
    const port = registry.ports.find(
      (p) => services(a.form)?.includes(p.source) && services(b.form)?.includes(p.target),
    );
    return port ? [{ a, b, port }] : [];
  });
  const use = new Map<string, number>();
  for (const { a, b } of candidates)
    for (const id of [a.id, b.id]) use.set(id, (use.get(id) ?? 0) + 1);
  for (const { a, b, port } of candidates) {
    if (use.get(a.id) !== 1 || use.get(b.id) !== 1) return "Unsupported" as const;
    if (
      a.pin &&
      b.pin &&
      (step > port.maxSeparation ||
        Math.abs(a.pin[0] - b.pin[0]) + Math.abs(a.pin[1] - b.pin[1]) !== 1)
    )
      return "RejectedAssignment" as const;
    // Coupled parts share one support. Their functional contact cannot cross
    // a wall or silently merge two independently owned interior spaces.
    if (a.bay && b.bay && a.bay.owner !== b.bay.owner) return "RejectedAssignment" as const;
    const bay = a.bay ?? b.bay;
    const gap = step - port.separation;
    const place = (piece: SiteItem, other: SiteItem) => ({
      ...piece,
      ...(bay && { bay }),
      joint: { peer: other.id, inset: piece.pin ? 0 : other.pin ? gap : gap / 2 },
    });
    pending.set(a.id, place(a, b));
    pending.set(b.id, place(b, a));
  }
  for (const item of pending.values()) {
    const bay = item.bay;
    if (!bay && item.socket === undefined) continue;
    const contact =
      bay &&
      registry.policy.contacts.find(
        (c) => c.parent === bay.parent && c.dependency === bay.dependency,
      );
    if (!matchesSocket(item, bay && pending.get(bay.owner), registry, contact?.interior))
      return "RejectedAssignment" as const;
  }
  return [...pending.values()];
}

const facing = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;
/** @param turn - Front or access orientation. @param joint - A directed paired use, if present.
 * @returns The other orientation. In a mated pair the local front points toward
 * its mate and the public approach is behind it. Applying this twice is identity. */
function fromOtherSide(turn: SiteTurn, joint: SiteItem["joint"]): SiteTurn {
  return joint ? (((turn + 2) % 4) as SiteTurn) : turn;
}

/** @param item - Exact role zoning and joint. @returns The fixed access-side turn, if any. */
export function requiredAccessTurn(item: SiteItem): SiteTurn | undefined {
  return item.facing === undefined ? undefined : fromOtherSide(item.facing, item.joint);
}

/** @param p - Placement carrying its actual joint and reserved access orientation.
 * @returns The front of the emitted asset, including a mated part's inversion. */
export function siteFrontTurn(p: SitePlacement): SiteTurn {
  return fromOtherSide(p.turn, p.joint);
}

/** @param p - A reserved envelope with an outward access station.
 * @param step - Cell spacing in metres.
 * @returns The asset pose in survey metres. The approach is behind a paired
 * piece. Its use face points towards the shared interface, independently of
 * grid scale. A loose interior inset never flips the asset or implies an
 * opposing mate. This conversion is shared across the writer and both LODs. */
export function sitePose(p: SitePlacement, step: number) {
  const [dx, dz] = facing[p.turn],
    shift = p.joint?.inset ?? (p.interiorInset ? step * phaseFraction : 0);
  return {
    x: (p.at[0] + 0.5) * step - dx * shift,
    z: (p.at[1] + 0.5) * step - dz * shift,
    turn: siteFrontTurn(p),
  };
}

/** @param p - Concrete pose. @param step - Grid spacing.
 * @returns Actual subcell centre in lattice units, for distances after joint placement. */
export function siteCentre(p: SitePlacement, step: number): Cell {
  if (!p.joint && !p.interiorInset) return p.at;
  const [dx, dz] = facing[p.turn],
    shift = p.joint ? p.joint.inset / step : phaseFraction;
  return [p.at[0] - dx * shift, p.at[1] - dz * shift];
}

/** Bound binary64 roundoff when subtracting centres with a subcell inset.
 * Constructing an absolute coordinate rounds at the scale of its lattice anchor.
 * The inset is less than one cell, so the unit term covers its conversion from metres.
 * Two integral endpoint coordinates subtract exactly throughout the bounded survey.
 * @param a - First physical centre in cells. @param b - Second physical centre in cells.
 * @param axis - Projected axis, or both axes for an L1 distance.
 * @returns Numerical error in cells for this measurement. */
export function centreRoundoff(a: Cell, b: Cell, axis?: 0 | 1): number {
  const projected = (u: number, v: number) =>
    Number.isInteger(u) && Number.isInteger(v)
      ? 0
      : Number.EPSILON * (1 + Math.abs(u) + Math.abs(v));
  if (axis !== undefined) return projected(a[axis], b[axis]);
  const error = projected(a[0], b[0]) + projected(a[1], b[1]);
  // Adding an integral projection to a fractional one can round again at their sum's scale.
  return error === 0 ? 0 : error + Number.EPSILON * (Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]));
}

/** @param link - Admitted directed predicate measured in lattice cells.
 * @param a - Actual common-frame centre of the source.
 * @param b - Actual common-frame centre of the destination.
 * @returns The exact inclusive pose test used by both placement and readback.
 * A connection has no pose-only proof; the verifier checks the actual road.
 */
export function sitePoseRelation(link: SiteLink, a: Cell, b: Cell): boolean {
  const dx = b[0] - a[0],
    dz = b[1] - a[1];
  switch (link.kind) {
    case "near":
      return Math.abs(dx) + Math.abs(dz) - link.distance <= centreRoundoff(a, b);
    case "apart":
      return link.distance - (Math.abs(dx) + Math.abs(dz)) <= centreRoundoff(a, b);
    case "west":
      return Math.max(1, link.distance) - dx <= centreRoundoff(a, b, 0);
    case "north":
      return Math.max(1, link.distance) - dz <= centreRoundoff(a, b, 1);
    case "connect":
      return true;
  }
}

/** @param placed - Actual independently indexed placements. @param step - Metres per station.
 * @param size - Width of the row-major footprint mask.
 * @returns Whether every mated pair is mutual, coplanar, oriented, and in reach.
 * A free endpoint moving into its mate's reservation must still satisfy its own area. */
export function checkStations(
  placed: readonly SitePlacement[],
  step: number,
  size: number,
  registry: SiteStockRegistry = defaultSiteStock,
) {
  const byId = new Map(placed.map((p) => [p.id, p]));
  for (const piece of placed) {
    const joint = piece.joint;
    if (!joint) continue;
    const peer = byId.get(joint.peer);
    if (
      !peer ||
      peer.joint?.peer !== piece.id ||
      // An inclined leg can put the lowest vertex a few millimetres below its
      // nominal origin. Hosted bodies share a measured surface, checked for
      // both contacts by fitsInterior, even when their pivots differ.
      peer.bay?.owner !== piece.bay?.owner ||
      (!piece.bay && Math.abs(peer.y - piece.y) > 1e-8) ||
      piece.width !== 1 ||
      piece.depth !== 1 ||
      piece.support !== "land" ||
      !Number.isFinite(joint.inset) ||
      joint.inset < 0 ||
      joint.inset >= step ||
      (piece.pin && joint.inset !== 0)
    )
      return false;
    const options = registry.form(piece.form)?.services;
    const other = registry.form(peer.form)?.services;
    const port = registry.ports.find(
      (q) =>
        (options?.includes(q.source) && other?.includes(q.target)) ||
        (options?.includes(q.target) && other?.includes(q.source)),
    );
    if (!port) return false;
    const a = sitePose(piece, step),
      b = sitePose(peer, step),
      [dx, dz] = facing[a.turn];
    const distance = (b.x - a.x) * dx + (b.z - a.z) * dz;
    const expected = piece.pin && peer.pin ? step : port.separation;
    if (
      distance > port.maxSeparation + 1e-8 ||
      Math.abs(distance - expected) > 1e-8 ||
      (a.turn + 2) % 4 !== b.turn ||
      piece.at[0] + dx !== peer.at[0] ||
      piece.at[1] + dz !== peer.at[1]
    )
      return false;
    // The shift is parallel to the depth axis. Width stays inside the original
    // column by construction. Test both projected extremes against the mask.
    const reach = options?.includes(port.source) ? port.sourceDepth : port.targetDepth;
    for (const end of [-reach, reach]) {
      const x = Math.floor((a.x + dx * end) / step),
        z = Math.floor((a.z + dz * end) / step);
      if (piece.allowedCells && !piece.allowedCells.includes(z * size + x)) return false;
      if (
        piece.region &&
        (x < piece.region[0] || z < piece.region[1] || x > piece.region[2] || z > piece.region[3])
      )
        return false;
    }
  }
  return true;
}
