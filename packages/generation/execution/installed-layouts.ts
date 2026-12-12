import { canonicalJson, ContractFault } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import { WorldFault } from "@scenurgy/world";
import type { WorldJournal } from "@scenurgy/world";
import type {
  GenerationCoordinator,
  GenerationCoordinatorOptions,
  GenerationResult,
  GenerationReview,
} from "./coordinator";

/** Execution wiring for one immutable edition, supplied by the trusted application host.
 * The ordinary public command never supplies this function or chooses which grant to open. */
export interface InstalledLayoutCapability {
  /** Exact catalog lock already verified at installation, not a preset, name, or type selector. */
  readonly catalog: string;
  /**
   * Open the existing public coordinator for this journal. Opening may resolve local metadata;
   * it must not start a request, open a World attempt, publish, or eagerly build geometry.
   * @param journal - The actual recipient; do not reuse a coordinator bound to another World.
   * @param tracing - Optional parented execution observation, orthogonal to authority and verification.
   * @returns A host-owned coordinator with its edition-specific authority, solver, and verifier.
   */
  readonly open: (
    journal: WorldJournal,
    tracing: Pick<GenerationCoordinatorOptions, "observe" | "trace">,
  ) => GenerationCoordinator | Promise<GenerationCoordinator>;
}

/** Optional host instrumentation; registry selection is never conditional on trace availability. */
export interface InstalledLayoutRegistryOptions {
  readonly trace?: GenerationCoordinatorOptions["trace"];
  /** @param phase - Stable operation name. @returns A parented OpenTelemetry observation. */
  readonly observe?: (phase: "generation.layout.dispatch") => OperationObservation;
}

/**
 * Route a delivery to the layout capability installed for the receiving World's exact lock.
 * This is host composition, not a second director API, a solver, or a general provider search.
 * One host can serve independent Worlds without a switch over scenes or their contents.
 */
export class InstalledLayoutRegistry {
  /** Private copy of lock-to-factory entries; later mutation of the input table cannot relink an edition. */
  readonly #openers: ReadonlyMap<string, InstalledLayoutCapability["open"]>;
  /** Copy the function rather than retaining a caller-owned mutable options object. */
  readonly #trace: GenerationCoordinatorOptions["trace"];
  readonly #observe: InstalledLayoutRegistryOptions["observe"];

  /**
   * @param capabilities - Trusted factory links. A duplicate lock is ambiguous even when entries are identical.
   * @param options - Optional diagnostic parent for dispatch and the chosen coordinator.
   * @throws ContractFault when the host links an invalid, duplicate, or over-budget table.
   */
  public constructor(
    capabilities: readonly InstalledLayoutCapability[],
    options: InstalledLayoutRegistryOptions = {},
  ) {
    // The table is host-owned, but installation must still be bounded like the asset runtime registry.
    if (capabilities.length > 4096)
      throw new ContractFault("BudgetExceeded", "/layouts", "Layout registry capacity exceeded");
    const openers = new Map<string, InstalledLayoutCapability["open"]>();
    for (const { catalog, open } of capabilities) {
      // Validate the World digest's representation only. No family, shape, or priority is encoded in it.
      if (catalog.length !== 64 || !/^[0-9a-f]{64}$/u.test(catalog) || openers.has(catalog))
        throw new ContractFault(
          "InvalidAsset",
          "/layouts/catalog",
          "Invalid or duplicate layout lock",
        );
      openers.set(catalog, open);
    }
    this.#openers = openers;
    this.#observe = options.observe;
    this.#trace = options.trace;
  }

  /**
   * @param journal - Live host endpoint. Only its current lock can select an executable capability.
   * @param input - Typed command or original wire JSON; neither contributes execution authority.
   * @param signal - Lifetime of this delivery, including asynchronous opening and subsequent execution.
   * @param review - Optional host-only restriction to the exact approved request and issuing snapshot.
   * @returns The ordinary coordinator result, Unsupported if the host has no executable link, or Stale
   * if the lock moved during opening. Malformed commands and verification failures are not downgraded.
   */
  public async handle(
    journal: WorldJournal,
    input: unknown,
    signal: AbortSignal,
    review?: GenerationReview,
  ): Promise<GenerationResult> {
    const pin =
      review && Object.freeze({ head: review.head, view: review.view, hash: review.hash });
    const head = journal.head();
    let span: OperationObservation | undefined;
    try {
      span = this.#observe?.("generation.layout.dispatch");
    } catch {
      /* No diagnostic sink is required to submit an authorized request. */
    }
    let outcome: "ok" | "error" = "error",
      reason = "DispatchFailed";
    try {
      const result = await this.dispatch(journal, head.catalog, input, signal, span, pin);
      outcome = "ok";
      reason = result.kind === "Unresolved" ? result.reason : result.kind;
      return result;
    } catch (error) {
      if (error instanceof WorldFault || error instanceof ContractFault) reason = error.code;
      throw error;
    } finally {
      try {
        span?.finish(
          signal.aborted ? "cancelled" : outcome,
          signal.aborted ? "Cancelled" : reason,
          {
            "scenurgy.world.revision": head.revision,
          },
        );
      } catch {
        /* A failed exporter must not discard a committed outcome or change a refusal. */
      }
    }
  }

  /**
   * @param journal - Authoritative host endpoint to which the delivery is addressed.
   * @param catalog - Exact lock at dispatch entry, not a value read from the submitted command.
   * @param input - Mutable authoring data or original, lossless wire text.
   * @param signal - Cancellation of this particular delivery.
   * @param span - Optional dispatch observation forwarded to the existing coordinator.
   * @param review - The host restriction must survive asynchronous opening and admission.
   * @returns Ordinary coordinator result, or the bounded dispatch refusal before opening a World attempt.
   */
  private async dispatch(
    journal: WorldJournal,
    catalog: string,
    input: unknown,
    signal: AbortSignal,
    span?: OperationObservation,
    review?: GenerationReview,
  ): Promise<GenerationResult> {
    signal.throwIfAborted();
    const open = this.#openers.get(catalog);
    // A missing host capability is not impossibility or permission to try a different edition.
    if (open === undefined) return { kind: "Unresolved", reason: "Unsupported" };
    // Opening may yield. Capture a mutable typed draft now, but do NOT parse/re-serialize raw JSON:
    // hard scope bounds in the gateway must be compared before rounding the original decimal lexemes.
    const source = typeof input === "string" ? input : canonicalJson(input);
    let coordinator: GenerationCoordinator;
    try {
      coordinator = await open(journal, {
        ...(span && { observe: (phase) => span.child(phase) }),
        ...(this.#trace && { trace: this.#trace }),
      });
    } catch (error) {
      signal.throwIfAborted();
      // A factory may itself notice that its pinned edition is gone while reading metadata.
      if (journal.head().catalog !== catalog) return { kind: "Unresolved", reason: "Stale" };
      throw error;
    }
    signal.throwIfAborted();
    // Never redispatch this delivery if the lock moved while the factory was preparing its ports.
    if (journal.head().catalog !== catalog) return { kind: "Unresolved", reason: "Stale" };
    // Authority, receipt reconciliation, bounded retries, independent checks and F11 still belong
    // to the selected public coordinator. In particular, this registry never invokes the solver directly.
    return coordinator.handle(source, signal, review);
  }
}
