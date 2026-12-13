import { freezeData } from "@scenurgy/contracts";
import type { Catalog, Term } from "@scenurgy/contracts";
import type { SiteProviderPack } from "./installation";
import type { SiteLink } from "../../site/model";
import { ensure } from "./survey";

/** A link with explicit ground-joint terminals is a distinct operation.
 * The direction of a historical connect must never silently select a
 * different end of a parcel, not even with a newer stock provider. */
export const portalOperation = "portals:connect";
export const portalSitePack = freezeData({
  namespace: "portals",
  version: "1.0.0",
  symbols: [
    {
      id: portalOperation,
      kind: "operation",
      label: "Connect named surface approaches",
      signature: {
        args: [{ kind: "entity" }, { kind: "entity" }, { kind: "text" }, { kind: "text" }],
        result: { kind: "boolean" },
      },
    },
  ],
  recipes: [],
  usage: {
    [portalOperation]:
      "Connect two distinct roles by surface road. The third and fourth operands independently select front (+Z) or rear (-Z) in each role's local frame. A rear terminal requires an installed two-ended graded joint. No crossing or course implied.",
  },
} as const satisfies SiteProviderPack);

/** @param catalog - Trusted admission catalog.
 * @returns Whether this exact operation edition is installed. */
export function supportsPortalLinks(catalog: Catalog) {
  return (
    catalog.packPin(portalSitePack.namespace)?.version.startsWith(portalSitePack.version + "-") ??
    false
  );
}

/** @param args - Typed operands from admission or a re-expanded cold population.
 * @returns A complete route obligation. No direction, proximity, case folding
 * or pair sorting is allowed to change which side belongs to which endpoint. */
export function portalLink(args: readonly Term[]): SiteLink {
  const [from, to, a, b] = args;
  ensure(
    args.length === 4 &&
      from?.kind === "role" &&
      !from.path.length &&
      to?.kind === "role" &&
      !to.path.length &&
      from.ref !== to.ref &&
      a?.kind === "literal" &&
      (a.value === "front" || a.value === "rear") &&
      b?.kind === "literal" &&
      (b.value === "front" || b.value === "rear"),
    "RejectedAssignment",
  );
  return {
    kind: "connect",
    distance: 1,
    from: from.ref,
    to: to.ref,
    terminals: [a.value, b.value],
  };
}
