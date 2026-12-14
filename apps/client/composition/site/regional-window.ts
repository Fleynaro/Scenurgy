import { ContractFault } from "@scenurgy/contracts";
import {
  examineRegionalTerrain,
  type RegionalReconnaissance,
} from "../../compute/site/regional-reconnaissance";
import { readPortableRegionalWindow } from "../../compute/site";
import { regionalWindowIntent } from "../../compute/site/regional-window-intent";
import { verifyRegionalWindowReply } from "../../compute/site/regional-window-reply";
import { record, regionalPageSourceLimits } from "../../compute/site/wire";
import type { RegionalSelectionServices } from "./regional-selection";
import { siteRoot } from "@scenurgy/settlement-pack";
import { planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  restoreSite,
  siteFrame,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import { WorldFault, type WorldJournal } from "@scenurgy/world";
import {
  windowRefusal,
  captureRegionalWindows,
  planRegionalWindowField,
  regionalConnectedWindowLimits,
  regionalWindowLimits,
  type CapturedRegionalWindows,
  type RegionalWindow,
  type RegionalWindowBudget,
  type RegionalWindowResult,
} from "../../compute/site/regional-window-plan";

export {
  regionalConnectedWindowLimits,
  regionalWindowLimits,
  type RegionalWindow,
  type RegionalWindowBudget,
} from "../../compute/site/regional-window-plan";

/** Establish current authoritative terrain without giving a compute read a World writer. */
async function openPortableTerrain(
  world: WorldJournal,
  kit: SiteInstallation,
  wanted: CapturedRegionalWindows,
  signal: AbortSignal,
  viewport?: () => boolean,
) {
  const { head, view } = world.snapshot();
  const current = () =>
    !signal.aborted && world.head() === head && world.read() === view && (viewport?.() ?? true);
  if (!current()) return windowRefusal("Stale");
  if (head.catalog !== kit.metadata.lock || head.parent) return windowRefusal("IncompleteContext");
  const [site, second] = view.byType(siteRoot, undefined, 2);
  const carrier = site && view.asset(site.id);
  if (second || !carrier) return windowRefusal("IncompleteContext");
  if (wanted.reconnaissance) {
    // Bound original terrain recovery as well as remote samples. This is
    // a work check, not acceptance; both retained reconstruction and the
    // compact reader still verify the complete source normally.
    const construction = carrier.recipe.construction;
    if (!record(construction)) return windowRefusal("IncompleteContext");
    const { request, plan } = construction;
    if (
      !record(request) ||
      typeof request.size !== "number" ||
      !Number.isSafeInteger(request.size) ||
      request.size < 1 ||
      request.size > regionalPageSourceLimits.size ||
      !Array.isArray(request.samples) ||
      request.samples.length > regionalPageSourceLimits.samples ||
      !Array.isArray(request.items) ||
      request.items.length !== 0 ||
      !Array.isArray(request.links) ||
      request.links.length !== 0 ||
      !record(plan) ||
      !Array.isArray(plan.tiles) ||
      plan.tiles.length !== request.size ** 2
    )
      return windowRefusal("IncompleteContext");
    const birth = world.birthBatch(carrier.owner);
    const admitted = birth && world.admittedBatch(birth);
    // A bare legacy survey body carries no typed World/timeline in its
    // bytes. The host, not this request or camera, binds the exact admitted
    // owner and root before a Worker checks the immutable numeric source.
    if (
      !birth ||
      birth.priorRevision !== 0 ||
      !admitted?.admission ||
      birth.world !== head.world ||
      birth.timeline !== head.timeline ||
      birth.catalog !== head.catalog ||
      birth.outcome.hash !== carrier.recipe.dependencyFingerprint
    )
      return windowRefusal("IncompleteContext");
    // This first portable read supports only a small original ownerless
    // survey. Never relabel an unexplained surrounding occupant as land.
    try {
      const census = view.occupancy(siteFrame, 2);
      if (census.reservations.length || census.assets.length !== 1 || census.assets[0] !== carrier)
        return windowRefusal("IncompleteContext");
    } catch (error) {
      if (error instanceof WorldFault) return windowRefusal("IncompleteContext");
      throw error;
    }
  }
  const recovered = await restoreSite(world, undefined, kit).catch(() => undefined);
  signal.throwIfAborted();
  if (!current()) return windowRefusal("Stale");
  if (!recovered) return windowRefusal("IncompleteContext");
  const typed = recovered.continuationPolicies;
  if (wanted.reconnaissance && (typed || recovered.continuation)) return windowRefusal("Scope");
  if (!wanted.reconnaissance && !typed) return windowRefusal("NeedsInput");
  const origin = { world: head.world, seed: head.seed, frame: siteFrame, catalog: head.catalog };
  if (
    typed &&
    (typed.origin.world !== origin.world ||
      typed.origin.seed !== origin.seed ||
      typed.origin.frame !== origin.frame ||
      typed.origin.catalog !== origin.catalog)
  )
    return windowRefusal("IncompleteContext");
  const field = planSiteFrontier(recovered.request, recovered.plan, kit.stock, kit);
  if (field.kind !== "Planned") return windowRefusal("IncompleteContext");
  return { kind: "Open" as const, wanted, current, carrier, field, typed, origin, head };
}

type PortableTerrain = Extract<Awaited<ReturnType<typeof openPortableTerrain>>, { kind: "Open" }>;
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
  const opened = await openPortableTerrain(world, kit, wanted, signal);
  if (opened.kind !== "Open") return opened;
  return opened.typed ? { ...opened, typed: opened.typed } : windowRefusal("NeedsInput");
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
  const { typed, field, carrier, wanted } = opened;
  const result = await verifiedPortableWindow(opened, services, signal, () =>
    planRegionalWindowField(typed, field, carrier.recipe.digest, wanted, signal),
  );
  return observeWindow(world, kit, opened, result);
}

/** Explicit terrain screening on one retained root with no authored
 * continuation. The different result is never registered as an authored
 * window; it cannot be fed to native lane publication or an authoring control. */
export async function scoutPortableRegionalWindows(
  world: WorldJournal,
  kit: SiteInstallation,
  windows: readonly RegionalWindow[],
  budget: RegionalWindowBudget,
  policy: RegionalReconnaissance,
  services: RegionalSelectionServices,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const wanted = captureRegionalWindows(windows, budget, policy);
  if (wanted.kind !== "Captured") return wanted;
  if (!wanted.reconnaissance) return windowRefusal("Scope");
  const opened = await openPortableTerrain(world, kit, wanted, signal);
  return opened.kind === "Open" ? scoutWindow(opened, services, signal) : opened;
}

/** @param policy - Explicit endpoints within the same finite captured union.
 * @returns Sampled corridor suggestions in requested travel order. The original
 * Scout report, exact archive, and portable worker credit remain unchanged. */
export async function suggestPortableRegionalCorridors(
  world: WorldJournal,
  kit: SiteInstallation,
  windows: readonly RegionalWindow[],
  budget: RegionalWindowBudget,
  policy: RegionalReconnaissance,
  services: RegionalSelectionServices,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const wanted = captureRegionalWindows(windows, budget, policy);
  if (wanted.kind !== "Captured") return wanted;
  const explicit = policy.connection;
  const canonical = wanted.reconnaissance?.connection;
  if (!explicit || !canonical) return windowRefusal("NeedsInput");
  const reverse =
    explicit.ends[0][0] !== canonical.ends[0][0] || explicit.ends[0][1] !== canonical.ends[0][1];
  const opened = await openPortableTerrain(world, kit, wanted, signal);
  if (opened.kind !== "Open") return opened;
  const report = await scoutWindow(opened, services, signal);
  if (report.kind !== "TerrainReconnaissance") return report;
  const { projectRegionalCorridors } = await import("./regional-corridor-suggestions");
  if (!opened.current()) return windowRefusal("Stale");
  const suggestion = await projectRegionalCorridors(report, wanted, reverse);
  signal.throwIfAborted();
  return opened.current() ? suggestion : windowRefusal("Stale");
}

const scoutWindow = (
  opened: PortableTerrain,
  services: RegionalSelectionServices,
  signal: AbortSignal,
) => {
  const { origin, field, carrier, wanted } = opened;
  return verifiedPortableWindow(opened, services, signal, () =>
    examineRegionalTerrain(origin, field, carrier.recipe.digest, wanted, signal),
  );
};

/** A scoped Scout uses a separate read fence from the selected Continue.
 * @param reopen - Lazy authenticated parent recovery by the owning Player.
 * A raw fork remains invalid, even when returned by this callback.
 * @param kit - Receiver resolved by the ordinary installation.
 * @param request - Detached coarse windows and explicit Scout policy.
 * @param signal - Combined selection and viewport lifetime.
 * @param current - Exact outer Continue world, view and selected request.
 * @param services - Lazy borrow of the existing scoped compute port.
 * @returns Only verified reconnaissance, with no new page, actor or grant. */
export async function scoutRetainedPlayerWindows(
  reopen: () => WorldJournal | undefined,
  kit: SiteInstallation,
  request: unknown,
  signal: AbortSignal,
  current: () => boolean,
  services: () => RegionalSelectionServices,
) {
  if (!current()) return windowRefusal("Stale");
  if (!record(request) || Object.keys(request).length !== 2 || !Array.isArray(request.windows))
    return windowRefusal("Scope");
  const connected = record(request.policy) && request.policy.connection !== undefined;
  const wanted = captureRegionalWindows(
    request.windows,
    connected ? regionalConnectedWindowLimits : regionalWindowLimits,
    request.policy,
  );
  if (wanted.kind !== "Captured") return wanted;
  if (!wanted.reconnaissance) return windowRefusal("Scope");
  let root: WorldJournal | undefined;
  try {
    root = reopen();
  } catch (error) {
    if (error instanceof WorldFault) return windowRefusal("IncompleteContext");
    throw error;
  }
  if (!root) return windowRefusal("IncompleteContext");
  const opened = await openPortableTerrain(root, kit, wanted, signal, current);
  if (opened.kind !== "Open") return opened;
  if (!opened.current()) return windowRefusal("Stale");
  return scoutWindow(opened, services(), signal);
}

/** The host verifies the compact measurements, not borrowed worker identity.
 * Same pool, credit, reader fence and cancellation for both modes. */
async function verifiedPortableWindow<T>(
  { wanted, head, origin, carrier, current }: PortableTerrain,
  services: RegionalSelectionServices,
  signal: AbortSignal,
  measure: () => Promise<T>,
) {
  try {
    const intent = regionalWindowIntent(origin, head, wanted);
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
    const expected = await measure();
    signal.throwIfAborted();
    return current()
      ? verifyRegionalWindowReply(received, expected, wanted)
      : windowRefusal("Stale");
  } catch (error) {
    signal.throwIfAborted();
    if (!current()) return windowRefusal("Stale");
    if (error instanceof ContractFault && error.code === "BudgetExceeded")
      return windowRefusal("BudgetExceeded");
    return windowRefusal("IncompleteContext");
  }
}
