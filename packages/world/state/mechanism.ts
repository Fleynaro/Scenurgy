import { isMechanismFraction, isMechanismTarget, MAX_MECHANISM_DURATION_TICKS, MAX_MECHANISM_STOPS, mechanismTravelTicks, sampleMechanismSegment } from "@scenurgy/asset-sdk/mechanisms";
import type { MechanismStop } from "@scenurgy/asset-sdk/mechanisms";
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
  /** Omitted in continuous controls and legacy event streams. */
  readonly stops?: readonly MechanismStop[];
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
function exact(value: unknown, keys: readonly string[], optional: readonly string[] = []): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value) ||
      !keys.every(key => Object.hasOwn(value, key)) || Object.keys(value).some(key => !keys.includes(key) && !optional.includes(key)))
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

/** Use the same bounded private identifiers as the provider manifest. */
function segment(input: unknown): string {
  if (typeof input !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/u.test(input))
    fail("Invalid mechanism ID");
  return input;
}

/** @returns A bounded detached address; labels are never usable as IDs. */
export function decodeMechanismAddress(value: unknown): WorldMechanismAddress {
  const raw = exact(value, ["owner", "occurrencePath", "controlId"]);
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
  const profile = exact(value, ["initial", "durationTicks"], ["stops"]);
  const durationTicks = mechanismTick(profile.durationTicks);
  const initial = fraction(profile.initial);
  if (durationTicks < 1 || durationTicks > MAX_MECHANISM_DURATION_TICKS) fail("Invalid mechanism duration");
  if (!Object.hasOwn(profile, "stops")) return { initial, durationTicks };
  if (!Array.isArray(profile.stops) || profile.stops.length < 1 || profile.stops.length > MAX_MECHANISM_STOPS)
    fail("Invalid mechanism destination count");
  const ids = new Set<string>();
  let previous = -1;
  const stops = Object.freeze(Array.from(profile.stops as readonly unknown[], input => {
    const stop = exact(input, ["id", "label", "value"]);
    const id = segment(stop.id), value = fraction(stop.value), { label } = stop;
    if (typeof label !== "string" || !label.trim() || label.length > 256 || ids.has(id) || value <= previous)
      fail("Invalid mechanism destination");
    ids.add(id);
    previous = value;
    return Object.freeze({ id, label, value });
  }));
  if (!isMechanismTarget({ stops }, initial)) fail("Mechanism initial pose must be a destination");
  return { initial, durationTicks, stops };
}

/** Stop holds the current sample, even between destinations; only target is constrained. */
export function checkMechanismDestination(profile: WorldMechanismProfile, action: WorldMechanismAction): void {
  if (action.kind === "target" && !isMechanismTarget(profile, action.target))
    fail("Target is not an installed mechanism destination");
}

/** @returns Complete payload for the versioned World event decoder. */
export function decodeMechanismWrite(value: unknown): WorldMechanismWrite {
  const raw = exact(value, ["schemaVersion", "address", "recipe", "acceptedTick", "profile", "action"]);
  if (raw.schemaVersion !== 1 || typeof raw.recipe !== "string" || !/^[0-9a-f]{64}$/u.test(raw.recipe))
    fail("Invalid mechanism binding");
  const profile = decodeMechanismProfile(raw.profile), action = decodeMechanismAction(raw.action);
  checkMechanismDestination(profile, action);
  return {
    schemaVersion: 1, address: decodeMechanismAddress(raw.address), recipe: raw.recipe,
    acceptedTick: mechanismTick(raw.acceptedTick), profile, action,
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

function sameStops(left: readonly MechanismStop[], right: readonly MechanismStop[] | undefined): boolean {
  return right !== undefined && left.length === right.length && left.every(({ id, label, value }, index) => {
    const other = right[index];
    return other?.id === id && other.label === label && other.value === value;
  });
}

/** Reversals and stops begin at the preceding segment's sample, not its old destination. */
export function advanceWorldMechanism(write: WorldMechanismWrite, previous?: WorldMechanismTrack): WorldMechanismTrack {
  if (previous && (write.recipe !== previous.recipe || write.acceptedTick < previous.startTick ||
      write.profile.initial !== previous.profile.initial || write.profile.durationTicks !== previous.profile.durationTicks ||
      // Allow a legacy profile to acquire its retained provider's destinations on the next
      // verified write, but never allow an established set to disappear or be rewritten.
      (previous.profile.stops !== undefined && !sameStops(previous.profile.stops, write.profile.stops))))
    fail("Mechanism profile or time disagrees with accepted state");
  checkMechanismDestination(write.profile, write.action);
  const from = previous ? sampleWorldMechanism(previous, write.acceptedTick) : write.profile.initial;
  const to = write.action.kind === "stop" ? from : write.action.target;
  const endTick = mechanismTick(write.acceptedTick + mechanismTravelTicks(from, to, write.profile.durationTicks));
  return Object.freeze({ recipe: write.recipe, profile: Object.freeze({ ...write.profile }),
    startTick: write.acceptedTick, endTick, from, to });
}
