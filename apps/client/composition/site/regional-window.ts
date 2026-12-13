import { ContractFault } from "@scenurgy/contracts";
import { readPortableRegionalWindow } from "../../compute/site";
import { regionalWindowIntent } from "../../compute/site/regional-window-intent";
import { verifyRegionalWindowReply } from "../../compute/site/regional-window-reply";
import type { RegionalSelectionServices } from "./regional-selection";
import { siteRoot } from "@scenurgy/settlement-pack";
import { planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  restoreSite,
  siteFrame,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import type { WorldJournal } from "@scenurgy/world";
import {
  windowRefusal,
  captureRegionalWindows,
  planRegionalWindowField,
  type RegionalWindow,
  type RegionalWindowBudget,
  type RegionalWindowResult,
} from "../../compute/site/regional-window-plan";

export {
  regionalWindowLimits,
  type RegionalWindow,
  type RegionalWindowBudget,
} from "../../compute/site/regional-window-plan";

/** Establish current authoritative terrain without giving a compute read a World writer. */
async function openRegionalWindow(
  world: WorldJournal,
  kit: SiteInstallation,
  windows: readonly RegionalWindow[],
  budget: RegionalWindowBudget,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const wanted = captureRegionalWindows(windows, budget);
  if (wanted.kind !== "Captured") return wanted;
  const { head, view } = world.snapshot();
  const current = () => !signal.aborted && world.head() === head && world.read() === view;
  if (head.catalog !== kit.metadata.lock || head.parent) return windowRefusal("IncompleteContext");
  const opened = await restoreSite(world, undefined, kit).catch(() => undefined);
  signal.throwIfAborted();
  if (!current()) return windowRefusal("Stale");
  if (!opened) return windowRefusal("IncompleteContext");
  const typed = opened.continuationPolicies;
  if (!typed) return windowRefusal("NeedsInput");
  const { origin } = typed;
  if (
    origin.world !== head.world ||
    origin.seed !== head.seed ||
    origin.frame !== siteFrame ||
    origin.catalog !== head.catalog
  )
    return windowRefusal("IncompleteContext");
  const [site, second] = view.byType(siteRoot, undefined, 2);
  const carrier = site && view.asset(site.id);
  const field = planSiteFrontier(opened.request, opened.plan, kit.stock, kit);
  if (second || !carrier || field.kind !== "Planned") return windowRefusal("IncompleteContext");
  return { kind: "Open" as const, wanted, current, carrier, field, typed, head };
}

export type SignedRegionalWindowPlan = Extract<RegionalWindowResult, { kind: "PlanningOnly" }>;
type AuthoredTerrain = Extract<Awaited<ReturnType<typeof openRegionalWindow>>, { kind: "Open" }>;
const authoredWindows = new WeakMap<
  SignedRegionalWindowPlan,
  Pick<AuthoredTerrain, "typed" | "current"> & {
    readonly world: WorldJournal;
    readonly kit: SiteInstallation;
    readonly style: AuthoredTerrain["field"]["plan"]["style"];
  }
>();

function observeWindow(
  world: WorldJournal,
  kit: SiteInstallation,
  opened: AuthoredTerrain,
  plan: RegionalWindowResult,
) {
  if (!opened.current()) return windowRefusal("Stale");
  if (plan.kind === "PlanningOnly")
    authoredWindows.set(plan, {
      world,
      kit,
      current: opened.current,
      typed: opened.typed,
      style: opened.field.plan.style,
    });
  return plan;
}

/** A measurement recipe can be borrowed only from the original window read
 * in its original World/edition/lifetime. Not a Plan-to-World promotion. */
export function readRegionalWindowSource(
  world: WorldJournal,
  kit: SiteInstallation,
  plan: SignedRegionalWindowPlan,
) {
  const proof = authoredWindows.get(plan);
  return proof?.world === world && proof.kit === kit && proof.current() ? proof : undefined;
}

/** Evaluate one explicitly demanded read-only union on an independently authenticated Site.
 * A dry observation never proves available space, continuous grade, a port or a built connector. */
export async function planSignedRegionalWindows(
  world: WorldJournal,
  kit: SiteInstallation,
  windows: readonly RegionalWindow[],
  budget: RegionalWindowBudget,
  signal: AbortSignal,
) {
  const opened = await openRegionalWindow(world, kit, windows, budget, signal);
  if (opened.kind !== "Open") return opened;
  const plan = await planRegionalWindowField(
    opened.typed,
    opened.field,
    opened.carrier.recipe.digest,
    opened.wanted,
    signal,
  );
  return observeWindow(world, kit, opened, plan);
}

/** Opt-in actual portable worker version of the same bounded authored read.
 * Each disconnected realm authenticates and plans from the original terrain recipe.
 * No main-thread-only fallback, worker pin, mutation or stream activation is implied. */
export async function planPortableRegionalWindows(
  world: WorldJournal,
  kit: SiteInstallation,
  windows: readonly RegionalWindow[],
  budget: RegionalWindowBudget,
  services: RegionalSelectionServices,
  signal: AbortSignal,
) {
  const opened = await openRegionalWindow(world, kit, windows, budget, signal);
  if (opened.kind !== "Open") return opened;
  const { wanted, head, typed, carrier, field, current } = opened;
  try {
    const intent = regionalWindowIntent(typed.origin, head, wanted);
    const received = await readPortableRegionalWindow(
      services.pool,
      carrier.recipe,
      intent,
      wanted,
      services.telemetry,
      services.trace,
      signal,
      current,
    );
    if (!current()) return windowRefusal("Stale");
    const expected = await planRegionalWindowField(
      typed,
      field,
      carrier.recipe.digest,
      wanted,
      signal,
    );
    signal.throwIfAborted();
    return current()
      ? observeWindow(world, kit, opened, verifyRegionalWindowReply(received, expected, wanted))
      : windowRefusal("Stale");
  } catch (error) {
    signal.throwIfAborted();
    if (!current()) return windowRefusal("Stale");
    if (error instanceof ContractFault && error.code === "BudgetExceeded")
      return windowRefusal("BudgetExceeded");
    return windowRefusal("IncompleteContext");
  }
}
