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
export interface MechanismCommandRequest {
  readonly schemaVersion: 1;
  readonly world: DurableId;
  readonly timeline: DurableId;
  readonly catalog: string;
  readonly commandId: DurableId;
  readonly expectedRevision: number;
  readonly address: WorldMechanismAddress;
  readonly action: WorldMechanismAction;
}

/** Host-owned and actor-scoped. Resolve the EXACT retained recipe, not a current gallery model.
 * Return undefined when the actor, path, action, or asset recipe is not authorized/installed. */
export interface MechanismCommandAuthority {
  readonly resolve: (binding: AssetBinding, command: MechanismCommandRequest, head: WorldHead) => WorldMechanismProfile | undefined | Promise<WorldMechanismProfile | undefined>;
  /** Authoritative simulation clock in 60Hz ticks, including the restored time on cold resume. */
  readonly tick: () => number;
}

/** Distinguish receipt replay from a new publication and concurrent/cancelled delivery. */
export type MechanismCommandResult = Exclude<BeginResult, {readonly kind: "Attempt"}> |
  { readonly kind: "Committed"; readonly outcome: CommandOutcome };

/** @returns Strict canonical command data. Reject authority fields even if their values seem valid. */
export function decodeMechanismCommand(input: unknown): MechanismCommandRequest {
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
    address: decodeMechanismAddress(raw.address), action: decodeMechanismAction(raw.action),
  };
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
  // Older hosts could accept continuous targets before this retained provider's
  // destinations were enforced. Only a matched journal receipt reconciles such
  // a retry; preparing any new write still requires an installed destination.
  if (!journal.receipt(command.commandId)) checkMechanismDestination(verifiedProfile, command.action);
  const write: WorldMechanismWrite = {
    schemaVersion: 1, address: command.address, recipe: binding.recipe.digest,
    acceptedTick: mechanismTick(authority.tick()), profile: verifiedProfile, action: command.action,
  };
  const { world, timeline, catalog, commandId, expectedRevision } = command;
  const begun = journal.begin({ world, timeline, catalog, commandId, expectedRevision, hash }, {
    world: head.world, timeline: head.timeline, continuity: head.world,
    genesisTypes: [], subjectGenesis: [], destroyIds: [], roles: [], mechanismWrite: write,
  }, head);
  if (begun.kind !== "Attempt") return begun;
  const { attempt } = begun;
  try {
    const expected = advanceWorldMechanism(write, view.mechanism(command.address));
    const prepared = await journal.prepare(attempt, { events: [{ kind: "Mechanism.Command", mechanism: write }], bindings: {} },
      ({ after }) => canonicalJson(after.mechanism(command.address)) === canonicalJson(expected));
    signal?.throwIfAborted();
    return { kind: "Committed", outcome: journal.commit(prepared) };
  } catch (error) {
    journal.cancel(attempt);
    throw error;
  }
}
