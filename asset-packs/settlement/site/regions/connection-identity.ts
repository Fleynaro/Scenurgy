import type { RegionKit } from "./contracts";

// Private to this JavaScript realm. The weak reference cannot retain an
// installation after its World, tab or Worker is retired. A matching lock
// identifies the sender's bytes, never a receiver's right to interpret them.
// Catalog.lock is read-only in TypeScript. Remember its admission value
// as well: equality against a subsequently edited property is not a pin.
const linked = new WeakMap<RegionKit, string>();

/** @param kit - Just-frozen result of the local installer, *after* verifying
 * all four providers by implementation identity. Not a public pack export. */
export function noteConnector(kit: RegionKit): void {
  if (!Object.isFrozen(kit)) throw Error("Connector installation is not sealed");
  linked.set(kit, kit.metadata.lock);
}

/** @param kit - Realm-local installed implementation, not part of the DTO.
 * @param catalog - Explicit sender lock from the correlated command.
 * @returns Whether this receiver can read a paired approach and avenue.
 * Even a shallow spread of a real installation is not that installation.
 * This does not attest to any survey, contact or generated geometry. */
export function installedConnector(kit: RegionKit | undefined, catalog: unknown): boolean {
  return (
    !!kit &&
    typeof catalog === "string" &&
    linked.get(kit) === catalog &&
    kit.metadata.lock === catalog
  );
}
