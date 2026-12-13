import { canonicalJson, ContractFault } from "@scenurgy/contracts";
import type { PlayerView } from "@scenurgy/player-sdk";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import type { RegionalReconnaissance } from "../compute/site/regional-reconnaissance";
import type {
  RegionalWindow,
  scoutRetainedPlayerWindows,
} from "../composition/site/regional-window";
import type { RegionalSelectionServices } from "../composition/site/regional-selection";
import { currentPlayerContinue } from "./continue-source";

export interface RetainedScoutRequest {
  readonly windows: readonly RegionalWindow[];
  readonly policy: RegionalReconnaissance;
}

export interface RetainedScoutControl {
  /** @param request - Explicit bounded coarse region query, not a camera position.
   * @param signal - Owning caller's selection/session lifetime.
   * @returns Detached terrain evidence or a refusal, never a write or placement ticket. */
  read(
    request: RetainedScoutRequest,
    signal: AbortSignal,
  ): ReturnType<typeof scoutRetainedPlayerWindows>;
  /** Retire the selected read even when the caller has not chosen another region yet. */
  cancel(): void;
}

const receivers = new WeakMap<PlayerView, RetainedScoutControl>();
const stale = () => ({ kind: "Refused", reason: "Stale" }) as const;
// Capture the tiny explicit request before lazy loading any Scout code.
// Canonical serialization is bounded even for a malformed caller object.
const input = { maxBytes: 2048, maxDepth: 8, maxNodes: 128, maxArrayItems: 8, maxObjectFields: 8 };

/** @param view - Exact installed ordinary Continue view.
 * @param kit - Independently retained Site receiver.
 * @param owner - Local display lifetime, not an authority to mutate the World.
 * @param services - Lazy access to the existing view-owned ComputePool loan. */
export function publishRetainedScout(
  view: PlayerView,
  kit: SiteInstallation,
  owner: AbortSignal,
  services: () => RegionalSelectionServices,
) {
  const { journal } = view;
  const live = () =>
    !owner.aborted &&
    journal.head().catalog === kit.metadata.lock &&
    currentPlayerContinue(journal);
  if (!live() || receivers.has(view)) return;
  let selected: AbortController | undefined;
  const cancel = () => {
    const prior = selected;
    selected = undefined;
    prior?.abort();
  };
  const ready: RetainedScoutControl = {
    async read(request, attempt) {
      if (!live() || attempt.aborted) return stale();
      cancel();
      const ticket = new AbortController();
      selected = ticket;
      const signal = AbortSignal.any([owner, attempt, ticket.signal]);
      const current = () => selected === ticket && !signal.aborted && live();
      try {
        const payload = canonicalJson(request, input);
        const [{ scoutRetainedPlayerWindows }, { reopenCompanionRoot }] = await Promise.all([
          import("../composition/site/regional-window"),
          import("../composition/site/companion-read"),
        ]);
        if (!current()) return stale();
        const detached: unknown = JSON.parse(payload);
        const result = await scoutRetainedPlayerWindows(
          () => (current() ? reopenCompanionRoot(journal) : undefined),
          kit,
          detached,
          signal,
          current,
          services,
        );
        return current() ? result : stale();
      } catch (error) {
        if (!current()) return stale();
        if (error instanceof ContractFault)
          return {
            kind: "Refused",
            reason: error.code === "BudgetExceeded" ? "BudgetExceeded" : "Scope",
          };
        throw error;
      } finally {
        if (selected === ticket) selected = undefined;
      }
    },
    cancel,
  };
  owner.addEventListener(
    "abort",
    () => {
      receivers.delete(view);
      cancel();
    },
    { once: true },
  );
  receivers.set(view, ready);
}

/** @param view - Exact current Player view, not a copied camera or draft.
 * @returns An explicit optional inspection port. Merely looking it up starts no work. */
export function retainedScoutControl(view: PlayerView | undefined) {
  return view && currentPlayerContinue(view.journal) ? receivers.get(view) : undefined;
}
