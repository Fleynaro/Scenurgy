import { applyPose, type AssetBounds } from "@scenurgy/asset-sdk";
import { canonicalHash, freezeData } from "@scenurgy/contracts";
import type { DurableId, QualifiedSymbol } from "@scenurgy/contracts";
import { decodeWorldInteraction, WorldFault } from "@scenurgy/world";
import type {
  AssetBinding,
  MechanismCommandResult,
  WorldHead,
  WorldJournal,
  WorldView,
} from "@scenurgy/world";
import { clearRestLanes, restMotionTicks, restPose, restTravelBounds } from "./lane";
import type { RestActor, RestPose } from "./lane";
import { resolveRestPort } from "./port";
import type { RestContract, RestPort, RestReference } from "./port";
import {
  completionId,
  decodeRestAction,
  restIntent,
  restProposal,
  restStep,
  same,
  transition,
  vacant,
  validIdentity,
  validTick,
} from "./transition";
import type { RestProof, RestRequest, RestState, RestStep } from "./transition";

export interface RestAdmission {
  readonly binding: AssetBinding;
  readonly reference: RestReference;
  readonly address: RestPort["address"];
  readonly contract: RestContract;
  readonly crew: readonly RestActor[];
  readonly relation: QualifiedSymbol;
  readonly witness: QualifiedSymbol;
}

export interface RestSession {
  /** Called through the one public World.Interact dispatcher. */
  execute(
    journal: WorldJournal,
    request: unknown,
    tick: () => number,
    signal: AbortSignal,
  ): Promise<MechanismCommandResult>;
  /** Host simulation step only, never decoded from a public action. */
  settle(tick: number, signal: AbortSignal): Promise<MechanismCommandResult>;
}
export interface RestRuntime {
  readonly port: RestPort;
  readonly actors: readonly DurableId[];
  /** For presentation only, not a clearance grant or checkpoint field. */
  readonly travelBounds: AssetBounds;
  session(actor: DurableId, authorize: () => boolean): RestSession;
  sample(tick: number): RestState & { readonly actors: readonly RestPose[] };
}

function unauthorized(): never {
  throw new WorldFault("Unauthorized", "No active actor or rest port grant");
}

/** Replay exactly this edition's immutable scene. Any unrecognised edit,
 * origin, post-birth event or outcome invalidates the evidence. A receipt
 * alone is not evidence of an admissible transition or physical contact. */
async function replay(
  journal: WorldJournal,
  head: WorldHead,
  proof: RestProof,
  signal: AbortSignal,
) {
  let state = vacant;
  for (let i = 2; i <= head.revision; i++) {
    signal.throwIfAborted();
    const batch = journal.batchAtRevision(i),
      event = batch?.events[0],
      receipt = batch && journal.admittedBatch(batch);
    if (
      !batch ||
      event?.kind !== "Constraint.Append" ||
      !receipt ||
      batch.world !== head.world ||
      batch.catalog !== head.catalog ||
      batch.priorRevision !== i - 1 ||
      Object.keys(batch.outcome.bindings).length
    )
      return;
    const { step, tick } = event.constraint.data;
    const actor = proof.actors.find((id) => id === event.constraint.data.actor);
    const commandId = batch.outcome.commandId;
    if (
      !actor ||
      !restStep(step) ||
      !validTick(tick) ||
      !validIdentity(step, commandId, i - 1, receipt.cursor - 1)
    )
      return;
    const next = transition(state, actor, step, tick);
    if (!next) return;
    // Parent timeline bytes stay unchanged in every inheriting branch.
    const hash = await restIntent(proof, batch, i - 1, actor, commandId, step);
    if (hash !== batch.outcome.hash) return;
    const proposal = await restProposal(proof, batch.catalog, i - 1, hash, actor, step, tick);
    if (!same(proposal.events, batch.events)) return;
    state = next;
  }
  return state;
}

function matches(view: WorldView, proof: RestProof, state: RestState, revision: number) {
  const owner = proof.port.address.owner;
  const witness = view.lastConstraint(owner, proof.witness);
  const members = view.relations(owner, proof.relation, "in", undefined, 2);
  return (
    (revision === 1 ? !witness : witness?.revision === revision) &&
    (state.phase === "seated"
      ? members.length === 1 && members[0]?.from === state.actor
      : !members.length)
  );
}

/** A trusted edition first rechecks the complete ordinary World.Generate birth.
 * This adapter admits exactly one fixed physical host plus the declared
 * kinematic occupants, with no external activity in the frame. Do not install
 * it on a multi-room World without additional route and ownership evidence. */
export async function restoreRestRuntime(
  journal: WorldJournal,
  { binding, reference, address, contract, crew, relation, witness }: RestAdmission,
  signal: AbortSignal,
): Promise<RestRuntime | undefined> {
  const { head: origin, view } = journal.snapshot();
  const inventory = view.occupancy(binding.frame, 1);
  const birth = journal.birthBatch(binding.owner);
  if (
    binding !== view.asset(binding.owner) ||
    origin.catalog !== binding.recipe.catalog ||
    inventory.assets[0] !== binding ||
    inventory.reservations.length ||
    !birth ||
    birth.revision !== 1 ||
    !journal.admittedBatch(birth) ||
    view.entity(binding.owner)?.status !== "live" ||
    crew.some(
      (a) =>
        view.entity(a.id)?.status !== "live" ||
        journal.birthBatch(a.id) !== birth ||
        view.asset(a.id),
    )
  )
    return;
  const port = resolveRestPort(binding, address, contract, reference, signal);
  if (!port || !clearRestLanes(port, reference, crew)) return;
  const actors = freezeData(structuredClone(crew)),
    floor = reference.floor.height;
  const motion = await canonicalHash([
    "kinematic-rest.v1",
    port,
    actors,
    reference.scope,
    reference.floor,
    restMotionTicks,
  ]);
  const proof = freezeData({ port, actors: actors.map((a) => a.id), relation, witness, motion });
  const recovered = await replay(journal, origin, proof, signal);
  signal.throwIfAborted();
  if (!recovered || !matches(view, proof, recovered, origin.revision) || journal.head() !== origin)
    return;
  let state: RestState = recovered,
    revision = origin.revision;

  function current() {
    const head = journal.head();
    if (
      head.world !== origin.world ||
      head.timeline !== origin.timeline ||
      head.catalog !== origin.catalog ||
      head.writerEpoch !== origin.writerEpoch ||
      head.revision !== revision ||
      journal.read().asset(binding.owner) !== binding
    )
      throw new WorldFault("StaleRevision", "Rest session needs renewed evidence");
    return head;
  }

  function sample(tick: number) {
    current();
    if (!validTick(tick) || tick < state.startTick)
      throw new WorldFault("InvalidProposal", "Invalid actor clock");
    const elapsed = Math.min(restMotionTicks, tick - state.startTick);
    const step =
      state.phase === "seated"
        ? restMotionTicks
        : state.phase === "departing"
          ? restMotionTicks - elapsed
          : elapsed;
    return {
      ...state,
      actors: actors.map((a) => restPose(proof.port, floor, a, a.id === state.actor ? step : 0)),
    };
  }

  // The installed body, not a frame callback or a user-supplied "done" flag,
  // must place both hips over the verified patch before contact. Verify both
  // feet at the authenticated waiting position before relinquishing the slot.
  function reached(actor: DurableId, step: RestStep, tick: number) {
    if (step !== "contact" && step !== "clear") return true;
    const model = actors.find((a) => a.id === actor),
      pose = sample(tick).actors.find((a) => a.id === actor);
    if (!model || !pose) return false;
    if (step === "contact") {
      const hip = pose.capsules.find((c) => c.id === "pelvis");
      if (!hip) return false;
      const centre = proof.port.placed.position;
      const radius = Math.min(...proof.port.patch) / 2;
      return [hip.from, hip.to].every(
        (point) =>
          Math.abs(point[1] - hip.radius - centre[1]) <= 1e-7 &&
          Math.hypot(point[0] - centre[0], point[2] - centre[2]) <= radius,
      );
    }
    const feet = pose.capsules.filter((c) => c.id.startsWith("shin"));
    const waiting = applyPose(
      [model.waiting[0], floor - proof.port.placed.position[1], model.waiting[1]],
      proof.port.placed,
    );
    return (
      feet.length === 2 &&
      feet.every(
        (c) =>
          Math.abs(c.from[1] - c.radius - waiting[1]) <= 1e-7 &&
          Math.hypot(c.from[0] - waiting[0], c.from[2] - waiting[2]) <= 0.14,
      )
    );
  }

  function session(actor: DurableId, authorize: () => boolean): RestSession {
    if (!proof.actors.includes(actor)) unauthorized();

    async function publish(
      step: RestStep,
      tick: () => number,
      signal: AbortSignal,
      requested?: RestRequest,
    ): Promise<MechanismCommandResult> {
      signal.throwIfAborted();
      const head = current(),
        before = journal.read();
      if (!authorize()) unauthorized();
      const commandId = requested?.commandId ?? completionId(head.revision, head.commandCursor);
      const expectedRevision = requested?.expectedRevision ?? head.revision;
      if (
        !validIdentity(step, commandId, expectedRevision, head.commandCursor) ||
        (requested &&
          (requested.world !== head.world ||
            requested.timeline !== head.timeline ||
            requested.catalog !== head.catalog ||
            !same(requested.address, proof.port.address)))
      )
        unauthorized();
      const { world, timeline, catalog } = head;
      const hash = await restIntent(proof, head, expectedRevision, actor, commandId, step);
      signal.throwIfAborted();
      if (!authorize()) unauthorized();
      const intent = { world, timeline, catalog, hash, commandId, expectedRevision };
      const grant = {
        world,
        timeline,
        continuity: world,
        roles: [],
        genesisTypes: [],
        subjectGenesis: [],
        destroyIds: [],
        constraintWrites: [{ owner: binding.owner, type: witness }],
        relationWrites: [{ from: actor, relation, to: binding.owner }],
      };
      if (journal.receipt(commandId)) {
        const result = journal.begin(intent, grant, head);
        if (result.kind === "Attempt")
          throw new WorldFault("InvalidProposal", "Receipt disappeared");
        return result;
      }
      if (expectedRevision !== head.revision || head !== journal.head())
        throw new WorldFault("StaleRevision", "Seat request no longer current");
      const accepted = tick();
      if (!validTick(accepted) || accepted < state.startTick)
        throw new WorldFault("InvalidProposal", "Invalid actor clock");
      if (step !== "occupy" && actor !== state.actor) unauthorized();
      const next = transition(state, actor, step, accepted);
      if (!next || !reached(actor, step, accepted))
        throw new WorldFault("ReservationConflict", "Slot occupied or transition incomplete");
      const proposal = await restProposal(
        proof,
        catalog,
        expectedRevision,
        hash,
        actor,
        step,
        accepted,
      );
      signal.throwIfAborted();
      if (!authorize()) unauthorized();
      const begun = journal.begin(intent, grant, head);
      if (begun.kind !== "Attempt") return begun;
      try {
        const prepared = await journal.prepare(
          begun.attempt,
          proposal,
          (check) =>
            check.before === before &&
            matches(before, proof, state, head.revision) &&
            matches(check.after, proof, next, head.revision + 1) &&
            same(check.proposal, proposal),
        );
        signal.throwIfAborted();
        const outcome = journal.commit(prepared, head, () => {
          const allowed = authorize();
          signal.throwIfAborted();
          return allowed;
        });
        state = next;
        revision = outcome.revision;
        return { kind: "Committed", outcome };
      } catch (error) {
        journal.settleUnpublished(begun.attempt, {
          world,
          timeline,
          commandId,
          writerEpoch: head.writerEpoch,
        });
        journal.cancel(begun.attempt);
        throw error;
      }
    }
    return {
      execute(owner, input, clock, signal) {
        if (owner !== journal) unauthorized();
        const request = decodeWorldInteraction(input, decodeRestAction);
        return publish(request.action.kind, clock, signal, request);
      },
      settle(tick, signal) {
        return publish(state.phase === "departing" ? "clear" : "contact", () => tick, signal);
      },
    };
  }
  const travelBounds = freezeData(restTravelBounds(port, floor, actors));
  return Object.freeze({ port, actors: proof.actors, travelBounds, session, sample });
}
