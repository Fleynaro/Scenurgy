import { canonicalJson, freezeData } from "@scenurgy/contracts";
import type { SitePlan, SiteRequest } from "@scenurgy/settlement-pack";
import {
  installedConnector,
  installedTributary,
  needsTributary,
  planSiteFrontier,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";

interface Projection {
  readonly request: SiteRequest;
  readonly plan: SitePlan;
}
interface Receipt {
  readonly request: SiteRequest;
  readonly kit: SiteInstallation;
  readonly catalog: string;
  readonly field: SiteFrontier;
  current(): boolean;
}

// Only a verified detached plan can be a key. Equal JSON from another
// restore is intentionally a different owner, even in this same realm.
// Store no page, body, camera, mutable caller data or per-cell history.
const projected = new WeakMap<SitePlan, Receipt>();

/** @param kit - Exact local installation, not a worker reply.
 * @param catalog - Committed World pin.
 * @param signal - Lifetime of this display, not a single page request.
 * @returns A single-use spring binder. Other deployments have no binder
 * and do not pay the cost of reopening a signed survey here. */
export function openSpringSource(kit: SiteInstallation, catalog: string, signal: AbortSignal) {
  if (!needsTributary(kit.stock)) return;
  signal.throwIfAborted();
  if (!installedTributary(kit, catalog) || installedConnector(kit, catalog))
    throw Error("Unlinked spring source");

  let used = false,
    retired = false,
    owned: SitePlan | undefined;

  function dispose() {
    if (retired) return;
    retired = true;
    signal.removeEventListener("abort", dispose);
    if (owned) projected.delete(owned);
    owned = undefined;
  }
  function current() {
    if (!retired && (signal.aborted || !installedTributary(kit, catalog))) dispose();
    return !retired;
  }
  signal.addEventListener("abort", dispose, { once: true });
  return Object.freeze({
    current,
    dispose,
    /** @returns The local receiver, never passed as payload. */
    get receiver() {
      if (!current()) throw Error("Retired spring source");
      return kit;
    },
    /** @param request - Exact admitted demand.
     * @param plan - Recovered near survey and signed commission.
     * @returns The pair to pass to materialization and native ownership.
     * Bind before either display or local walking starts. Reopening the
     * original plan at exit would copy it again and lose the walker's
     * identity despite a byte-identical mesh and equal configuration. */
    project(request: SiteRequest, plan: SitePlan): Projection {
      if (used || !current()) throw Error("Unavailable spring source");
      used = true;
      try {
        // Bound the additional detached request before copying. The pack
        // separately checks the complete canonical request + plan budget,
        // retained square, grant, original inlet and signed shoulders.
        canonicalJson(request);
        const captured = freezeData(structuredClone(request));
        const field = planSiteFrontier(captured, plan, kit.stock, kit);
        if (field.kind !== "Planned" || field.plan.tributary?.catalog !== catalog || !current())
          throw Error("Invalid signed spring");
        owned = field.plan;
        projected.set(owned, { kit, catalog, request: captured, field, current });
        return Object.freeze({ request: captured, plan: owned });
      } catch (error) {
        dispose();
        throw error;
      }
    },
  });
}

/** @param kit - Exact installation from the same display.
 * @param catalog - Required retained lock, not inferred from a plan.
 * @param request - Projected demand. @param plan - Projected survey.
 * @returns The already-verified field for this issue. Absence is an
 * ordinary, non-spring source only. No fallback on a stale spring.
 * This is an identity check, not authority to skip live World, packet
 * or native lease checks when reading a page or publishing a window. */
export function issuedSpringField(
  kit: SiteInstallation,
  catalog: string,
  request: SiteRequest,
  plan: SitePlan,
): SiteFrontier | undefined {
  if (plan.tributary === undefined && !needsTributary(kit.stock)) return;
  const receipt = projected.get(plan);
  if (
    !receipt ||
    receipt.kit !== kit ||
    receipt.catalog !== catalog ||
    receipt.request !== request ||
    !receipt.current()
  )
    throw Error("Foreign or retired spring projection");
  return receipt.field;
}
