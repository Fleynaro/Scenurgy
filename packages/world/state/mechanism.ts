import { isMechanismFraction, MAX_MECHANISM_DURATION_TICKS, mechanismTravelTicks, sampleMechanismSegment } from "@scenurgy/asset-sdk/mechanisms";
import { canonicalJson, parseDurableId } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import { WorldFault } from "./model";

/** Durable owner, the child occurrence within its original recipe, and a control local to that occurrence. */
export interface WorldMechanismAddress {
  readonly owner: DurableId;
  readonly occurrencePath: readonly string[];
  readonly controlId: string;
}

/** Portable user/director intent. Time and physical parameters are deliberately not client fields. */
export type WorldMechanismAction =
  | { readonly kind: "target"; readonly target: number }
  | { readonly kind: "stop" };

/** A profile read from the exact binding's trusted provider, never from the incoming command. */
export interface WorldMechanismProfile {
  readonly initial: number;
  readonly durationTicks: number;
}

/** Persist the accepted command, not sampled poses. Replay derives the same sparse trajectory. */
export interface WorldMechanismWrite {
  readonly schemaVersion: 1;
  readonly address: WorldMechanismAddress;
  readonly recipe: string;
  readonly acceptedTick: number;
  readonly profile: WorldMechanismProfile;
  readonly action: WorldMechanismAction;
}

/** Latest command segment for one exact occurrence. Earlier segments remain in the journal. */
export interface WorldMechanismTrack {
  readonly recipe: string;
  readonly profile: WorldMechanismProfile;
  readonly startTick: number;
  readonly endTick: number;
  readonly from: number;
  readonly to: number;
}

function fail(message: string): never { throw new WorldFault("InvalidProposal", message); }

/** Decoders are shared by the normalized command and persisted event boundaries. */
function exact(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value) ||
      keys.length !== Object.keys(value).length || !keys.every(key => Object.hasOwn(value, key)))
    fail("Unexpected mechanism fields");
  return value as Record<string, unknown>;
}

/** Reject nonfinite/out-of-range input instead of clipping a command behind the director's back. */
function fraction(value: unknown): number {
  if (!isMechanismFraction(value))
    fail("Invalid mechanism fraction");
  return value as number;
}

/** @returns A safe, nonnegative integral simulation tick. */
export function mechanismTick(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
    fail("Invalid mechanism tick");
  return value;
}

/** @returns A bounded detached address; labels are never usable as IDs. */
export function decodeMechanismAddress(value: unknown): WorldMechanismAddress {
  const raw = exact(value, ["owner", "occurrencePath", "controlId"]);
  const segment = (input: unknown): string => {
    if (typeof input !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/u.test(input))
      fail("Invalid mechanism ID");
    return input;
  };
  if (!Array.isArray(raw.occurrencePath) || raw.occurrencePath.length > 32)
    fail("Invalid mechanism occurrence path");
  return {
    owner: parseDurableId(raw.owner, "/mechanism/address/owner"),
    occurrencePath: Array.from(raw.occurrencePath as readonly unknown[], segment),
    controlId: segment(raw.controlId),
  };
}

/** @returns Strict normalized action. No host-owned values can enter through this interface. */
export function decodeMechanismAction(value: unknown): WorldMechanismAction {
  if (typeof value === "object" && value !== null && "kind" in value) {
    if (value.kind === "stop") {
      exact(value, ["kind"]);
      return { kind: "stop" };
    }
    if (value.kind === "target") return { kind: "target", target: fraction(exact(value, ["kind", "target"]).target) };
  }
  return fail("Invalid mechanism action");
}

/** @returns The exact retained profile as detached data. */
export function decodeMechanismProfile(value: unknown): WorldMechanismProfile {
  const profile = exact(value, ["initial", "durationTicks"]);
  const durationTicks = mechanismTick(profile.durationTicks);
  if (durationTicks < 1 || durationTicks > MAX_MECHANISM_DURATION_TICKS) fail("Invalid mechanism duration");
  return { initial: fraction(profile.initial), durationTicks };
}

/** @returns Complete payload for the versioned World event decoder. */
export function decodeMechanismWrite(value: unknown): WorldMechanismWrite {
  const raw = exact(value, ["schemaVersion", "address", "recipe", "acceptedTick", "profile", "action"]);
  if (raw.schemaVersion !== 1 || typeof raw.recipe !== "string" || !/^[0-9a-f]{64}$/u.test(raw.recipe))
    fail("Invalid mechanism binding");
  return {
    schemaVersion: 1, address: decodeMechanismAddress(raw.address), recipe: raw.recipe,
    acceptedTick: mechanismTick(raw.acceptedTick), profile: decodeMechanismProfile(raw.profile),
    action: decodeMechanismAction(raw.action),
  };
}

/** @returns An unambiguous persistent key without scanning siblings or loading a chunk. */
export function mechanismKey(address: WorldMechanismAddress): string {
  return canonicalJson([address.owner, address.occurrencePath, address.controlId]);
}

/** @returns Mechanism fraction at a caller's integral simulation tick, with no mutation or clock reads. */
export function sampleWorldMechanism(track: WorldMechanismTrack, atTick: number): number {
  return sampleMechanismSegment({ tick: track.startTick, from: track.from, target: track.to },
    track.profile.durationTicks, mechanismTick(atTick)).current;
}

/** Reversals and stops begin at the preceding segment's sample, not its old destination. */
export function advanceWorldMechanism(write: WorldMechanismWrite, previous?: WorldMechanismTrack): WorldMechanismTrack {
  if (previous && (write.recipe !== previous.recipe || write.acceptedTick < previous.startTick ||
      write.profile.initial !== previous.profile.initial || write.profile.durationTicks !== previous.profile.durationTicks))
    fail("Mechanism profile or time disagrees with accepted state");
  const from = previous ? sampleWorldMechanism(previous, write.acceptedTick) : write.profile.initial;
  const to = write.action.kind === "stop" ? from : write.action.target;
  const endTick = mechanismTick(write.acceptedTick + mechanismTravelTicks(from, to, write.profile.durationTicks));
  return Object.freeze({ recipe: write.recipe, profile: Object.freeze({ ...write.profile }),
    startTick: write.acceptedTick, endTick, from, to });
}
