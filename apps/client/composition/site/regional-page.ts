import { ContractFault } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import type { WorldJournal } from "@scenurgy/world";
import { readPortableRegionalPage } from "../../compute/site";
import { regionalPageIntent } from "../../compute/site/regional-page-intent";
import type { RegionalPageResult } from "../../compute/site/regional-page-output";
import { fingerprint } from "../../rendering/site/display-hash";
import { readRegionalSettlementSource } from "../settlement-hold";
import {
  readCurrentRegionalSelection,
  type QualifiedRegionalSettlement,
  type RegionalSelectionServices,
} from "./regional-selection";

type Unresolved = { readonly kind: "Unresolved"; readonly reason: string };
const stale = { kind: "Unresolved", reason: "Stale" } as const;
const unsupported = { kind: "Unresolved", reason: "UnsupportedPage" } as const;
const incomplete = { kind: "Unresolved", reason: "IncompleteContext" } as const;

/** Explicit read-only receiver for one terrain page already measured by the
 * ordinary policy. This fast-width experiment supplies no new scope or World
 * writer ticket, and does not replace default regional planning or G.
 * @param journal - Exact approved live World. @param selected - Original measured choice, not copied JSON.
 * @param address - One page address present in that choice. @param services - Existing bounded compute.
 * @param signal - Attempt lifetime. @returns The same owned terrain bytes or a classified refusal. */
export async function readQualifiedRegionalPage(
  journal: WorldJournal,
  selected: QualifiedRegionalSettlement,
  address: Cell,
  services: RegionalSelectionServices,
  signal: AbortSignal,
): Promise<RegionalPageResult | Unresolved> {
  signal.throwIfAborted();
  const choice = readCurrentRegionalSelection(journal, selected);
  if (!choice) return stale;
  const named = selected.pages.find(({ cell }) => cell[0] === address[0] && cell[1] === address[1]);
  if (!named) return unsupported;
  const before = journal.snapshot();
  const { head, view } = before;
  const intent = regionalPageIntent(choice.scope, head, named.cell);
  if (!intent) return unsupported;
  const current = () =>
    !signal.aborted && choice.current() && journal.head() === head && journal.read() === view;
  const retained = await readRegionalSettlementSource(journal, choice.kit, before, signal);
  signal.throwIfAborted();
  if (!current()) return stale;
  if (retained.kind !== "Source") return retained;
  if (!retained.continuation || retained.carrier.recipe.digest !== selected.source)
    return unsupported;
  try {
    const result = await readPortableRegionalPage(
      services.pool,
      retained.carrier.recipe,
      retained.source,
      intent,
      services.telemetry,
      services.trace,
      signal,
      current,
    );
    if (result.kind === "Page" && (await fingerprint(result.block.geometry)) !== named.hash)
      return current() ? incomplete : stale;
    signal.throwIfAborted();
    return current() ? result : stale;
  } catch (error) {
    signal.throwIfAborted();
    if (!current()) return stale;
    if (error instanceof ContractFault && error.code === "BudgetExceeded")
      return { kind: "BudgetExceeded" };
    return incomplete;
  }
}
