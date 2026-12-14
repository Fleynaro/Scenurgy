import type { RestSession } from "@scenurgy/generation/rest";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import type { GenerationResult, InstalledLayoutCapability } from "@scenurgy/generation";
import { canonicalJson, decodeStrictJson } from "@scenurgy/contracts";
import { executeMechanismCommand, WorldFault } from "@scenurgy/world";
import type {
  AssetBinding,
  MechanismCommandRequest,
  MechanismCommandResult,
  WorldHead,
  WorldJournal,
} from "@scenurgy/world";
import type { InstalledWorldMechanisms } from "./mechanisms";
export { InstalledWorldMechanisms } from "./mechanisms";
export type { InstalledMechanismCapability } from "./mechanisms";

/** An authenticated session's host policy. A discovery/read grant is not an interaction grant. */
export interface WorldInteractionSession {
  /** Actor-scoped posture authority; a rigid motion grant never grants a seat. */
  readonly rest?: RestSession;
  readonly installed: InstalledWorldMechanisms;
  readonly tick: () => number;
  readonly authorize: (
    request: MechanismCommandRequest,
    binding: AssetBinding,
    head: WorldHead,
  ) => boolean;
}

export interface WorldInteractionDraft extends MechanismCommandRequest {
  readonly op: "World.Interact";
}

/** Composition seam above the read/generation admission. A reviewed generation
 * coordinator never calls this dispatcher and cannot accidentally mutate an asset. */
export class WorldAccess<OrdinaryResult> {
  public constructor(
    private readonly journal: WorldJournal,
    private readonly ordinary: (source: unknown, signal: AbortSignal) => Promise<OrdinaryResult>,
    private readonly session?: WorldInteractionSession,
  ) {}

  /** @param input - Public JSON wire or typed draft. @param signal - Lifetime of the authenticated delivery. */
  public async handle(
    input: unknown,
    signal: AbortSignal,
  ): Promise<OrdinaryResult | MechanismCommandResult> {
    signal.throwIfAborted();
    const source = typeof input === "string" ? input : canonicalJson(input);
    const raw = decodeStrictJson(source);
    if (typeof raw !== "object" || raw === null || !("op" in raw))
      throw new WorldFault("InvalidProposal", "Missing public World operation");
    const { op, ...request } = raw;
    if (op !== "World.Interact") return this.ordinary(source, signal);
    const session = this.session;
    if (!session) throw new WorldFault("Unauthorized", "No World interaction grant");
    if (
      "action" in request &&
      request.action &&
      typeof request.action === "object" &&
      "kind" in request.action &&
      (request.action.kind === "occupy" || request.action.kind === "vacate")
    ) {
      if (!session.rest) throw new WorldFault("Unauthorized", "No admitted actor for occupancy");
      return session.rest.execute(this.journal, request, session.tick, signal);
    }
    return executeMechanismCommand(
      this.journal,
      request,
      {
        tick: session.tick,
        // Each UI/transport delivery addresses this exact revision. Retrying
        // a declined command reconciles its receipt rather than moving later.
        singleUse: true,
        permit: (binding, command, head) => session.authorize(command, binding, head),
        resolve: async (binding, command, head) => {
          // Reject before resolving: otherwise an unauthorized caller can probe installed metadata.
          if (!session.authorize(command, binding, head)) return undefined;
          const profile = await session.installed.resolve(binding, command.address);
          // If permission was withdrawn while cold loading, it does not leak into journal admission.
          return session.authorize(command, binding, head) ? profile : undefined;
        },
      },
      signal,
    );
  }
}

/** Compose the standard public generation/query transport with a separately
 * granted interaction session. Requests never choose an installation or grant. */
export function openInstalledWorldAccess(
  journal: WorldJournal,
  layouts: readonly InstalledLayoutCapability[],
  session?: WorldInteractionSession,
  review?: Parameters<InstalledLayoutRegistry["handle"]>[3],
): WorldAccess<GenerationResult> {
  const registry = new InstalledLayoutRegistry(layouts);
  return new WorldAccess(
    journal,
    (source, signal) => registry.handle(journal, source, signal, review),
    session,
  );
}
