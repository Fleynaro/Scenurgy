import type { RuleGuide } from "@scenurgy/generation/planning";
import { discoverTerms } from "./discovery";
import {
  canonicalJson,
  ContractFault,
  exportDirectorSchema,
  freezeData,
  GenerationGateway,
} from "@scenurgy/contracts";
import type {
  Catalog,
  Constraint,
  FaultCode,
  GenerationAuthority,
  GenerationIR,
} from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import { boundedPayload, editableIntent, readProposal, readWire } from "./proposal";
import type { Explanation, SourceBinding } from "./proposal";

/** Single explicit user action. Input contains prompt, editable requirements and scoped catalog
 * metadata only; a transport returns untrusted text, never a generated World. */
export interface TranslationTransport {
  /** @param input - Bounded request assembled by this host. @param signal - Common deadline/cancellation.
   * @returns Raw, untrusted model JSON; strings and offsets are not normalized by the transport. */
  translate(input: string, signal: AbortSignal): Promise<string>;
}
/** Detached candidate; showing or holding this value does not authorize publication. */
export interface IntentReview {
  readonly kind: "review";
  /** Exact generated wire bytes combined with the original host draft. */
  readonly command: string;
  /** Hash of the actual gateway-admitted IR, never an external model identifier. */
  readonly hash: string;
  /** Concrete metadata digest, not a model-selected catalog handle. */
  readonly lock: string;
  /** Provenance in appended command order, independent of IR sorting. */
  readonly sources: readonly SourceBinding[];
  /** Plain, untrusted display text for explicit author review. */
  readonly assumptions: readonly string[];
}
export type UnavailableReason = "disabled" | "unavailable" | "cancelled" | "stale" | "timeout";
export type TranslationResult =
  | IntentReview
  | Explanation
  | { readonly kind: UnavailableReason }
  | { readonly kind: "rejected"; readonly code: FaultCode; readonly path: string };
export interface ReviewOptions {
  /** Trusted pack readbacks for the active installation, scoped again by discovery. */
  readonly ruleGuide?: RuleGuide;
  /** Optional pack-owned operand and unit notes. Only already discovered
   * symbols can acquire a note. Descriptions grant no executable capability. */
  readonly usage?: Readonly<Record<string, string>>;
  /** Host-owned elapsed wall time, including discovery, HTTP, decoding and re-admission. */
  readonly timeoutMs?: number;
  /** Best-effort operation spans, e.g. (name) => telemetry.observe(name); no user data. */
  readonly observe?: (name: string) => OperationObservation;
}
type Active = { readonly stop: (reason: "stale" | "cancelled" | "timeout") => void };

/** @param item - One admitted inherited predicate.
 * @returns Its origin and typed meaning independently of the generated ordinal. */
const scopeKey = (item: Constraint) =>
  canonicalJson({
    expression: item.expression,
    strength: item.strength,
    inherited: item.inherited,
  });

/** @param before - Exact admitted original, not a model-selected draft.
 * @param after - Re-admitted appended request. Preserve old effective defaults
 * even if another edit in the reply tries to shadow them. A commitment can name
 * a generated context ordinal; never let new roles redirect that older binding. */
function protectAddedContexts(before: GenerationIR, after: GenerationIR): void {
  const next = new Map(
    after.constraints.filter((c) => c.inherited).map((c) => [scopeKey(c), c.id]),
  );
  const addressed = new Set(before.commit.groups?.flatMap(({ constraints }) => constraints));
  for (const c of before.constraints) {
    if (!c.inherited) continue;
    const id = next.get(scopeKey(c));
    if (id === undefined)
      throw new ContractFault(
        "InvalidRequirement",
        "/contexts",
        "Cannot replace an existing scoped default",
      );
    if (addressed.has(c.id) && id !== c.id)
      throw new ContractFault(
        "InvalidRequirement",
        "/commit/groups",
        "An existing commitment would change its context binding",
      );
  }
}

/** One editor owns one session, installation and authority. It has no writer, grant or coordinator;
 * accepted output still needs explicit human review and the ordinary generation path. */
export class TranslationSession {
  private readonly gateway: GenerationGateway;
  private readonly coordinates: { readonly catalog: string; readonly setting: string };
  private readonly deadline: number;
  private active: Active | undefined;
  private offered: IntentReview | undefined;

  /** @param catalog - Immutable trusted installation, not a lock named by the model.
   * @param authority - Same metadata admission envelope as the other player input modes.
   * @param transport - Omit when unconfigured: no network, pretend interpretation or mutation.
   * @param options - Bounded host diagnostics and latency policy. */
  public constructor(
    private readonly catalog: Catalog,
    authority: GenerationAuthority,
    private readonly transport?: TranslationTransport,
    private readonly options: ReviewOptions = {},
  ) {
    this.gateway = new GenerationGateway(catalog, authority);
    this.coordinates = { catalog: authority.catalogId, setting: authority.context.setting };
    this.deadline = options.timeoutMs ?? 15_000;
    if (!Number.isInteger(this.deadline) || this.deadline < 1 || this.deadline > 60_000)
      throw new RangeError("Invalid translation deadline");
  }

  /** Call synchronously on any draft, prompt, seed, setting or lock change, or view teardown.
   * Replies already queued in the microtask queue no longer own the review slot. */
  public invalidate(): void {
    this.offered = undefined;
    this.active?.stop("stale");
    this.active = undefined;
  }

  /** @param candidate - Previously offered result. @returns True only while this editor still owns it. */
  public isCurrent(candidate: IntentReview): boolean {
    return this.offered === candidate;
  }

  /** @param prompt - Exact user-visible text. @param command - Current raw, host-bound form/director draft.
   * @param signal - Optional explicit cancellation. @returns A review, clarification or classified refusal,
   * never a submitted command. A second request or invalidation wins over even an abort-ignoring transport. */
  public async review(
    prompt: string,
    command: string,
    signal?: AbortSignal,
  ): Promise<TranslationResult> {
    this.invalidate();
    if (!this.transport) return { kind: "disabled" };
    if (signal?.aborted) return { kind: "cancelled" };
    const controller = new AbortController();
    const cancelled = (): void => {
      stop("cancelled");
    };
    let stopReason: "timeout" | "cancelled" | "stale" | undefined;
    let resolveStop: ((value: TranslationResult) => void) | undefined;
    const stopped = new Promise<TranslationResult>((resolve) => {
      resolveStop = resolve;
    });
    const stop: Active["stop"] = (reason) => {
      if (!stopReason) {
        stopReason = reason;
        controller.abort();
        resolveStop?.({ kind: reason });
      }
    };
    const token = { stop };
    this.active = token;
    const expires = performance.now() + this.deadline;
    const timer = setTimeout(() => {
      stop("timeout");
    }, this.deadline);
    signal?.addEventListener("abort", cancelled, { once: true });
    let span: OperationObservation | undefined,
      result: TranslationResult = { kind: "unavailable" };
    try {
      try {
        span = this.options.observe?.("director.translate-review");
      } catch {
        /* Observer cannot acquire editor ownership. */
      }
      result = await Promise.race([
        stopped,
        this.interpret(this.transport, prompt, command, controller.signal),
      ]);
      // Synchronous JSON validation can delay timer delivery. Wall-time expiry still wins.
      if (!stopReason && performance.now() >= expires) stop("timeout");
      if (stopReason) result = { kind: stopReason };
      // The identity check compares the edit token immediately before publication, not just at HTTP receipt.
      if (this.active === token && result.kind === "review") this.offered = result;
      return result;
    } catch (error) {
      result = stopReason
        ? { kind: stopReason }
        : error instanceof ContractFault
          ? {
              kind: "rejected",
              code: error.code,
              path: error.path.slice(0, 256),
            }
          : { kind: "unavailable" };
      return result;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancelled);
      if (this.active === token) this.active = undefined;
      try {
        span?.finish(
          result.kind === "review"
            ? "ok"
            : result.kind === "stale" || result.kind === "cancelled"
              ? "cancelled"
              : "error",
          result.kind === "rejected" ? result.code : result.kind,
        );
      } catch {
        /* Failed diagnostics must neither publish an old draft nor hide a valid one. */
      }
    }
  }

  /** @param transport - Explicit selected backend. @param prompt - Bounded author text.
   * @param command - Original exact authority envelope. @param signal - Shared lifetime.
   * @returns A detached, not-yet-offered result. No global/editor state is mutated here. */
  private async interpret(
    transport: TranslationTransport,
    prompt: string,
    command: string,
    signal: AbortSignal,
  ): Promise<TranslationResult> {
    if (prompt.length > 4_096 || new TextEncoder().encode(prompt).length > 4_096)
      throw new ContractFault("BudgetExceeded", "/prompt", "Prompt exceeds UTF-8 budget");
    if (!prompt.trim()) throw new ContractFault("InvalidRequirement", "/prompt", "Empty text");
    const local = readWire(command);
    const before = await this.gateway.admit(command);
    if (before.kind !== "Admitted")
      throw new ContractFault("InvalidRequirement", "/op", "Review requires a generation draft");
    const symbols = await discoverTerms(
      this.gateway,
      this.catalog,
      this.coordinates,
      signal,
      this.options.usage,
      this.options.ruleGuide,
    );
    const input = boundedPayload({
      prompt,
      setting: this.coordinates.setting,
      lock: this.catalog.lock,
      draft: editableIntent(local),
      symbols,
      schema: exportDirectorSchema(),
    });
    signal.throwIfAborted();
    const response = await transport.translate(input, signal);
    signal.throwIfAborted();
    const proposed = readProposal(local, response, prompt);
    if (proposed.kind !== "proposal") return freezeData(proposed);
    const admitted = await this.gateway.admit(proposed.command);
    signal.throwIfAborted();
    if (admitted.kind !== "Admitted")
      throw new ContractFault("InvalidRequirement", "/op", "Expected generation only");
    if (proposed.sources.some(({ path }) => path.startsWith("/contexts/")))
      protectAddedContexts(before.ir, admitted.ir);
    return freezeData({
      kind: "review",
      command: proposed.command,
      hash: admitted.hash,
      lock: this.catalog.lock,
      assumptions: proposed.assumptions,
      sources: proposed.sources,
    });
  }
}

export { parseWorldAnswer, directorRequest, formRequest, readableIntent } from "./creation";
export { discoverForms } from "./form-discovery";
