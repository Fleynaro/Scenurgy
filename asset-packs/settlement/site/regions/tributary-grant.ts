import type { SiteStockRegistry } from "../../builders/site/stock";
import type { Cell } from "../model";
import type { RegionKit, StationBox } from "./contracts";

/** Immutable authorisation for a fresh signed tributary. This is an
 * installation capability, never coordinates from a transient camera. */
export interface TributaryGrant {
  /** Existing named stream in the admitted request. */ readonly river: string;
  /** Handedness looking downstream, toward the retained survey. */ readonly bank:
    | "either"
    | "left"
    | "right";
  /** Furthest axial or transverse distance from the named inlet, metres. */ readonly extentM: number;
  /** Required lateral penetration from the confluence, metres. */ readonly reachM: number;
  /** Absolute upstream stage in millimetres, not an increment. */ readonly springMm: number;
  /** Maximum local increase walking upstream in mm per metre. */ readonly gradePermille: number;
  /** Independent host reservations. The empty set is explicit. */ readonly excluded: readonly StationBox[];
}

/** Durable output: a catalog, port name and a bounded ordered path.
 * Heights, shore supports and per-block meshes are never journalled. */
export interface TributaryRun {
  /** The exact grant is external; this is only its required edition. */ readonly catalog: string;
  /** ID of the unchanged uphill parent, not the new spring. */ readonly port: string;
  /** Confluence first, spring last. Every neighbour is four-connected. */ readonly cells: readonly Cell[];
}

/** Only an installation editor can associate a specification with its
 * sealed registry. The registry dies with its realm; no plan, camera,
 * author callback or mutable terrain sample is cached here. A cold
 * worker must compile the same package to obtain its own association. */
const issued = new WeakMap<
  SiteStockRegistry,
  { readonly kit: RegionKit; readonly grant: TributaryGrant; readonly lock: string }
>();

/** @param kit - Freshly assembled local registry.
 * @param grant - Exact implementation-owned descriptor hashed into its pin. */
export function bindTributary(kit: RegionKit, grant: TributaryGrant) {
  if (!Object.isFrozen(kit) || issued.has(kit.stock)) throw Error("Reused tributary authority");
  issued.set(kit.stock, { kit, grant, lock: kit.metadata.lock });
}

/** @param stock - Actual stock where this field will be read or built.
 * @returns Whether an independently issued permit must be supplied. */
export const needsTributary = (stock?: SiteStockRegistry) => !!stock && issued.has(stock);

/** @param kit - Independent authoring/worker installation.
 * @returns Its exact immutable coverage contract, never a lookalike. */
export function permittedTributary(kit: RegionKit) {
  const grant = issued.get(kit.stock);
  return grant?.kit === kit && grant.lock === kit.metadata.lock ? grant.grant : undefined;
}

/** @param kit - Local cold recipient, never a serialized worker field.
 * @param catalog - Exact correlated sender lock. @returns Whether this
 * local authority supplied the implementation and immutable policy.
 * This is not a certificate of route geometry or of native admission. */
export function installedTributary(kit: RegionKit | undefined, catalog: unknown) {
  return (
    !!kit &&
    typeof catalog === "string" &&
    kit.metadata.lock === catalog &&
    !!permittedTributary(kit)
  );
}
