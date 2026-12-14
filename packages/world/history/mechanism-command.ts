import { canonicalHash, canonicalJson, decodeStrictJson, parseDurableId } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import type { AssetBinding } from "./asset-binding";
import type { BeginResult, WorldJournal } from "./journal";
import { WorldFault } from "../state/model";
import type { CommandOutcome, WorldHead } from "../state/model";
import { advanceWorldMechanism, checkMechanismDestination, decodeMechanismAction, decodeMechanismAddress, decodeMechanismProfile, mechanismTick } from "../state/mechanism";
import type { WorldMechanismAction, WorldMechanismAddress, WorldMechanismProfile, WorldMechanismWrite } from "../state/mechanism";
import { digest, freezeWorldData } from "../state/proposal";

/** Versioned data usable by Player and Director adapters. No function, pose, or time from the client. */
export interface WorldInteractionRequest<Action> {
  readonly schemaVersion: 1;
  readonly world: DurableId;
  readonly timeline: DurableId;
  readonly catalog: string;
  readonly commandId: DurableId;
  readonly expectedRevision: number;
  readonly address: WorldMechanismAddress;
  readonly action: Action;
}

export type MechanismCommandRequest = WorldInteractionRequest<WorldMechanismAction>;

/** Host-owned and actor-scoped. Resolve the EXACT retained recipe, not a current gallery model.
 * Return undefined when the actor, path, action, or asset recipe is not authorized/installed. */
export interface MechanismCommandAuthority {
  readonly resolve: (binding: AssetBinding, command: MechanismCommandRequest, head: WorldHead) => WorldMechanismProfile | undefined | Promise<WorldMechanismProfile | undefined>;
  /** Recheck transient actor policy synchronously after preparation and inside the writer barrier. */
  readonly permit?: (binding: AssetBinding, command: MechanismCommandRequest, head: WorldHead) => boolean;
  /** Trusted opt-in for one-shot actors. A failure after claim writes only a cancellation receipt. */
  readonly singleUse?: boolean;
  /** Authoritative simulation clock in 60Hz ticks, including the restored time on cold resume. */
  readonly tick: () => number;
}

/** Distinguish receipt replay from a new publication and concurrent/cancelled delivery. */
export type MechanismCommandResult = Exclude<BeginResult, {readonly kind: "Attempt"}> |
  { readonly kind: "Committed"; readonly outcome: CommandOutcome };

/** @returns Strict canonical command data. Reject authority fields even if their values seem valid. */
export function decodeWorldInteraction<Action>(input:unknown, decode:(value:unknown)=>Action): WorldInteractionRequest<Action> {
  const value = decodeStrictJson(canonicalJson(input));
  const keys = ["schemaVersion", "world", "timeline", "catalog", "commandId", "expectedRevision", "address", "action"];
  if (typeof value !== "object" || value === null || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || !keys.every(key => Object.hasOwn(value, key)))
    throw new WorldFault("InvalidProposal", "Unexpected mechanism command fields");
  const raw = value as Readonly<Record<string, unknown>>;
  if (raw.schemaVersion !== 1 || !digest(raw.catalog))
    throw new WorldFault("InvalidProposal", "Invalid mechanism command version or lock");
  return {
    schemaVersion: 1, world: parseDurableId(raw.world, "/world"), timeline: parseDurableId(raw.timeline, "/timeline"),
    commandId: parseDurableId(raw.commandId, "/commandId"), catalog: raw.catalog,
    expectedRevision: mechanismTick(raw.expectedRevision),
    address: decodeMechanismAddress(raw.address), action: decode(raw.action),
  };
}

/** The rigid-mechanism edition still admits target/stop actions only. */
export function decodeMechanismCommand(input:unknown): MechanismCommandRequest {
  return decodeWorldInteraction(input, decodeMechanismAction);
}

/**
 * Admit one runtime command using the same journal fences, receipt, and replay as other World writes.
 * Never calls a mesh builder, touches a render frame, or waits for scene residency.
 * @param journal - Trusted World writer. @param input - Portable untrusted command.
 * @param authority - Host resolver and clock for this authenticated actor.
 * @param signal - Request lifetime up to the synchronous publication barrier.
 * @returns Terminal result or active duplicate.
 */
export async function executeMechanismCommand(
  journal: WorldJournal, input: unknown, authority: MechanismCommandAuthority, signal?: AbortSignal,
): Promise<MechanismCommandResult> {
  signal?.throwIfAborted();
  const command = freezeWorldData(decodeMechanismCommand(input));
  const hash = await canonicalHash({ operation: "Mechanism.Command", command });
  signal?.throwIfAborted();
  const { head, view } = journal.snapshot();
  if (command.world !== head.world || command.timeline !== head.timeline)
    throw new WorldFault("Unauthorized", "Mechanism World or timeline mismatch");
  const binding = view.asset(command.address.owner);
  if (!binding || view.entity(command.address.owner)?.status !== "live")
    throw new WorldFault("Unauthorized", "Mechanism owner is not a live bound asset");
  const profile = await authority.resolve(binding, command, head);
  signal?.throwIfAborted();
  if (!profile) throw new WorldFault("Unauthorized", "Mechanism unavailable to caller");
  const verifiedProfile = decodeMechanismProfile(profile);
  const { world, timeline, catalog, commandId, expectedRevision } = command;
  const intent = { world, timeline, catalog, commandId, expectedRevision, hash };
  const grant = {
    world: head.world, timeline: head.timeline, continuity: head.world,
    genesisTypes: [], subjectGenesis: [], destroyIds: [], roles: [],
  };
  // Reconcile historical replies before invoking a new clock or imposing a
  // newer provider's named stops. Still check actor and exact command hash.
  if (journal.receipt(commandId)) {
    const replay = journal.begin(intent, grant, head);
    if (replay.kind === "Attempt") throw new WorldFault("InvalidProposal", "Receipt disappeared");
    return replay;
  }
  checkMechanismDestination(verifiedProfile, command.action);
  const write: WorldMechanismWrite = {
    schemaVersion: 1, address: command.address, recipe: binding.recipe.digest,
    acceptedTick: mechanismTick(authority.tick()), profile: verifiedProfile, action: command.action,
  };
  // Refuse a deterministic bad destination, clock or track BEFORE reserving
  // the command identity. Even retired claims fence checkpoint publication.
  if (write.acceptedTick < view.latestMechanismTick)
    throw new WorldFault("InvalidProposal", "Mechanism command predates the World interaction clock");
  const expected = advanceWorldMechanism(write, view.mechanism(command.address));
  signal?.throwIfAborted();
  const begun = journal.begin(intent, { ...grant, mechanismWrite: write }, head);
  if (begun.kind !== "Attempt") return begun;
  const { attempt } = begun;
  try {
    const prepared = await journal.prepare(attempt, { events: [{ kind: "Mechanism.Command", mechanism: write }], bindings: {} },
      ({ after }) => canonicalJson(after.mechanism(command.address)) === canonicalJson(expected));
    signal?.throwIfAborted();
    const outcome = journal.commit(prepared, undefined, () => {
      const allowed = authority.permit === undefined || authority.permit(binding, command, journal.head());
      signal?.throwIfAborted();
      return allowed;
    });
    return { kind: "Committed", outcome };
  } catch (error) {
    if (authority.singleUse)
      journal.settleUnpublished(attempt, { world, timeline, commandId, writerEpoch: head.writerEpoch });
    journal.cancel(attempt);
    throw error;
  }
}
