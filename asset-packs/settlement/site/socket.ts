import type { SiteItem } from "./model";
import type { SiteStockRegistry } from "../builders/site/stock";
import type { ServiceContact } from "../semantics/services";

/** A host-local, planar reserve. Its centre line leads straight through
 * the interior opening. A grant is a request to measure these supports,
 * never a supplied mesh, an asserted physical reservation or a pose. */
export interface SiteFloorSocket {
  /** Installed nominal contact family. */
  readonly family: string;
  /** Concrete donor slot, not a collection of all storeys. */
  readonly surface: string;
  /** Exact supporting plane in the host's metre frame, +Y up. */
  readonly elevation: number;
  /** Ascending [left, back, right, front] limits of the private cell. */
  readonly region: readonly [number, number, number, number];
  /** The clear centre line runs parallel to this host-local horizontal axis. */
  readonly along: "x" | "z";
  /** Physical aperture proof: horizontal centre of the named transom
   * coincides with the entry edge of the region, at this clear rise. */
  readonly gate: { readonly slot: string; readonly edge: "min" | "max"; readonly rise: number };
}

/** @param name - Command-local address, interpreted only by the host.
 * @returns True for small ASCII keys without paths, whitespace or authority. */
export function validSocketName(name: unknown): name is string {
  return (
    typeof name === "string" &&
    name.length <= 48 &&
    /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/u.test(name)
  );
}

/** @param a - Authoritative contact. @param b - Candidate readback.
 * @returns Exact scope identity, including absence for historical stock. */
export function sameSocket(a: SiteItem["socket"], b: SiteItem["socket"]) {
  return a === undefined
    ? b === undefined
    : !!b &&
        Object.keys(b).length === 3 &&
        a.owner === b.owner &&
        a.operation === b.operation &&
        a.name === b.name;
}

/** @param item - Recipient after service derivation.
 * @param owner - Explicit host; no inference by plan overlap.
 * @param stock - Installed operation and physical interfaces.
 * @param contract - Authenticated service edge, if already known.
 * @returns True iff every socket has a directed contact of the selected
 * host and vice versa. Paired fittings need joint slot authority and are
 * not yet among the supported scoped contacts. */
export function matchesSocket(
  item: SiteItem,
  owner: SiteItem | undefined,
  stock: SiteStockRegistry,
  contract?: ServiceContact["interior"],
) {
  const { socket, bay } = item;
  if (contract?.scope !== "socket/v1") return socket === undefined;
  return (
    !!socket &&
    Object.keys(socket).length === 3 &&
    validSocketName(socket.name) &&
    !!owner &&
    socket.owner === owner.id &&
    bay?.owner === owner.id &&
    !item.joint &&
    typeof socket.operation === "string" &&
    stock.form(owner.form)?.socketOperation === socket.operation
  );
}
