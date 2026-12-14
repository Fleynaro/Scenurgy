import { canonicalHash, canonicalJson, parseDurableId } from "@scenurgy/contracts";
import type { DurableId, QualifiedSymbol } from "@scenurgy/contracts";
import { WorldFault } from "@scenurgy/world";
import type { Proposal, WorldHead, WorldInteractionRequest } from "@scenurgy/world";
import { restMotionTicks } from "./lane";
import type { RestPort } from "./port";

/** Public actions never grant permission to declare a successful contact. */
export type RestAction = { readonly kind: "occupy" | "vacate" };
export type RestRequest = WorldInteractionRequest<RestAction>;
export type RestStep = RestAction["kind"] | "contact" | "clear";
export interface RestState {
  readonly phase: "vacant" | "approaching" | "seated" | "departing";
  readonly actor?: DurableId;
  readonly startTick: number;
  readonly endTick: number;
}
export const vacant: RestState = Object.freeze({ phase: "vacant", startTick: 0, endTick: 0 });

/** Exact installed admission language, independent of build parameters. */
export interface RestProof {
  readonly port: RestPort;
  readonly motion: string;
  readonly witness: QualifiedSymbol;
  readonly relation: QualifiedSymbol;
  readonly actors: readonly DurableId[];
}

export function validTick(tick: unknown): tick is number {
  return typeof tick === "number" && Number.isSafeInteger(tick) && tick >= 0;
}

export function decodeRestAction(raw: unknown): RestAction {
  if (
    !raw ||
    typeof raw !== "object" ||
    Object.keys(raw).length !== 1 ||
    !("kind" in raw) ||
    (raw.kind !== "occupy" && raw.kind !== "vacate")
  )
    throw new WorldFault("InvalidProposal", "Expected only an occupancy action");
  return { kind: raw.kind };
}

export function restStep(raw: unknown): raw is RestStep {
  return raw === "occupy" || raw === "vacate" || raw === "contact" || raw === "clear";
}

/** A slot remains leased while entering and leaving. The durable 'seated'
 * relation is narrower: it exists only after verified arrival, not when the
 * user merely accepts the action. Completed egress is a separate outcome. */
export function transition(
  state: RestState,
  actor: DurableId,
  step: RestStep,
  tick: number,
): RestState | undefined {
  if (!validTick(tick) || tick < state.endTick) return;
  const endTick = tick + restMotionTicks;
  if (step === "occupy" && state.phase === "vacant" && validTick(endTick))
    return { actor, phase: "approaching", startTick: tick, endTick };
  if (actor !== state.actor) return;
  switch (step) {
    case "contact":
      if (state.phase === "approaching")
        return { actor, phase: "seated", startTick: tick, endTick: tick };
      break;
    case "vacate":
      if (state.phase === "seated" && validTick(endTick))
        return { actor, phase: "departing", startTick: tick, endTick };
      break;
    case "clear":
      if (state.phase === "departing") return { phase: "vacant", startTick: tick, endTick: tick };
      break;
  }
  return;
}

// A denied writer may consume a receipt without advancing the revision.
// Derive another host-only identity after that cancellation, or a valid
// retry would always see the old cancellation and hold the chair forever.
export const completionId = (revision: number, cursor: number) =>
  parseDurableId("resthost:finish." + String(revision) + "." + String(cursor), "");
export function validIdentity(
  step: RestStep,
  commandId: DurableId,
  revision: number,
  cursor: number,
) {
  return step === "occupy" || step === "vacate"
    ? !commandId.startsWith("resthost:")
    : commandId === completionId(revision, cursor);
}

type Source = Pick<WorldHead, "world" | "timeline" | "catalog">;
export function restIntent(
  proof: RestProof,
  basis: Source,
  revision: number,
  actor: DurableId,
  commandId: DurableId,
  step: RestStep,
) {
  const command = {
    schemaVersion: 1,
    world: basis.world,
    timeline: basis.timeline,
    catalog: basis.catalog,
    commandId,
    expectedRevision: revision,
    address: proof.port.address,
    action: { kind: step },
  };
  // The authenticated identity and measured choreography are part of the
  // intent. A second actor cannot replay the first actor's command receipt.
  return canonicalHash({ operation: "World.Rest.v1", actor, motion: proof.motion, command });
}

/** The journal already knows how to atomically append a checked witness and
 * change a relation. Reuse that authority and its checkpoint/cancellation
 * machinery instead of adding another pose database or per-frame events. */
export async function restProposal(
  proof: RestProof,
  catalog: string,
  revision: number,
  hash: string,
  actor: DurableId,
  step: RestStep,
  tick: number,
): Promise<Proposal> {
  const owner = proof.port.address.owner;
  const data = {
    actor,
    step,
    tick,
    motion: proof.motion,
    recipe: proof.port.recipe,
    address: proof.port.address,
  };
  const constraint = {
    schemaVersion: 1 as const,
    owner,
    type: proof.witness,
    catalog,
    revision: revision + 1,
    intent: hash,
    digest: await canonicalHash(data),
    data,
  };
  const edge = { from: actor, relation: proof.relation, to: owner };
  const entries =
    step === "contact"
      ? [{ kind: "Relation.Add" as const, edge }]
      : step === "vacate"
        ? [{ kind: "Relation.Remove" as const, edge }]
        : [];
  return { events: [{ kind: "Constraint.Append", constraint }, ...entries], bindings: {} };
}

export function same(a: unknown, b: unknown) {
  return canonicalJson(a) === canonicalJson(b);
}
