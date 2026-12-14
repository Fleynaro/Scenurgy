import { freezeData } from "@scenurgy/contracts";
import type { Catalog, Term } from "@scenurgy/contracts";
import { isSiteFacing, siteCardinalTurns } from "../../site/model";
import type { SiteProviderPack } from "./installation";
import { ensure } from "./survey";

export const siteFacingOperation = "orientation:facing";

/** An optional scalar spatial obligation. It owns no asset ID, rule, location or build logic. */
export const siteOrientationPack = freezeData({
  namespace: "orientation",
  version: "1.0.0",
  symbols: [
    {
      id: siteFacingOperation,
      kind: "operation",
      label: "Require a precise cardinal front",
      signature: { args: [{ kind: "entity" }, { kind: "text" }], result: { kind: "boolean" } },
    },
  ],
  recipes: [],
  usage: {
    [siteFacingOperation]:
      "Require the role's local +Z front to face north, east, south or west in the Site survey. Does not create or reroute a connection.",
  },
} as const satisfies SiteProviderPack);

/** @param catalog - Exact, trusted catalog. @returns Whether it owns this orientation edition. */
export function supportsSiteOrientation(catalog: Catalog): boolean {
  // The installer appends the artifact's physical/usage digest to the authored edition.
  const pin = catalog.packPin(siteOrientationPack.namespace);
  return pin?.version.startsWith(siteOrientationPack.version + "-") ?? false;
}

/** @param term - Hard operand checked against the installed signature.
 * @returns The exact turn in the ordinary Site frame; not a preset or a preference. */
export function facingTurn(term?: Term) {
  ensure(term?.kind === "literal" && isSiteFacing(term.value), "RejectedAssignment");
  return siteCardinalTurns[term.value];
}
