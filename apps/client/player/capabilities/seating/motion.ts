import type { DurableId } from "@scenurgy/contracts";
import { restMotionTicks, type RestRuntime } from "@scenurgy/generation/rest";
import { PlayerRefusal, type PlayerSource, type SimulationBookmark } from "@scenurgy/player-sdk";
import type { MechanismCommandResult, WorldJournal } from "@scenurgy/world";
import { InstalledWorldMechanisms, WorldAccess } from "@scenurgy/world-host/world-access";

/** @param journal - Independently verified history from the installed recipient.
 * @returns Most recent accepted phase's exact tick. A missing bookmark
 * restarts this phase, not the whole scene or the completed destination. */
function acceptedTick(journal: WorldJournal) {
  const revision = journal.head().revision;
  if (revision === 1) return 0;
  const last = journal.batchAtRevision(revision)?.events[0];
  const tick = last?.kind === "Constraint.Append" && last.constraint.data.tick;
  if (typeof tick !== "number" || !Number.isSafeInteger(tick) || tick < 0 || tick > 2 ** 31)
    throw new PlayerRefusal("Unknown occupancy clock.");
  return tick;
}

/** @param journal - The exact version of the occupied World.
 * @param runtime - Verified body identities, occupancy slot and geometric pose source.
 * @param source - Host-granted continuation; a clock bookmark cannot grant a writer.
 * @param live - Session lifetime renewed at commit, not just when the button is pressed.
 * @param signal - Retire in-flight commands with the owning Player.
 * @returns One retained readout and scoped actions. Never accepts a pose,
 * tick, completion flag or a new actor id from the caller. */
export function seatingMotion(
  journal: WorldJournal,
  runtime: RestRuntime,
  source: PlayerSource,
  live: () => boolean,
  signal: AbortSignal,
) {
  const witness = runtime.port.recipe;
  const writable = () =>
    (source.kind === "fresh" || source.checkpointWritable === true) && live() && !signal.aborted;
  const saved = source.kind === "restored" ? source.simulation : undefined;
  let tick = acceptedTick(journal);
  let sample = runtime.sample(tick);
  if (
    saved?.schemaVersion === 1 &&
    saved.witness === witness &&
    saved.revision === journal.head().revision &&
    Number.isSafeInteger(saved.tick) &&
    saved.tick >= tick &&
    saved.tick <= sample.endTick &&
    saved.tick <= 2 ** 31
  ) {
    tick = saved.tick;
    sample = runtime.sample(tick);
  }
  // No rigid controls or generation fallback on an actor-only command.
  const installed = new InstalledWorldMechanisms([]);
  const clients = new Map(
    runtime.actors.map((actor) => {
      const rest = runtime.session(actor, writable);
      const access = new WorldAccess(journal, () => Promise.reject(Error("No generation grant")), {
        installed,
        authorize: () => false,
        tick: () => tick,
        rest,
      });
      return [actor, { access, rest }] as const;
    }),
  );
  let pending = false,
    failed = false;
  const moving = () => sample.phase === "approaching" || sample.phase === "departing";
  const due = () => moving() && tick === sample.endTick;

  /** Only committed World observations can change the current phase.
   * If completion is refused, hold on the last sample with a visible retry.
   * A permanently denied writer must never spin a retry loop per frame. */
  async function publish(deliver: () => Promise<MechanismCommandResult>) {
    if (!writable() || pending) return false;
    pending = true;
    failed = false;
    try {
      const result = await deliver();
      if (result.kind !== "Committed" && result.kind !== "Duplicate")
        throw Error("Declined rest action");
      if (!live() || signal.aborted) return false;
      sample = runtime.sample(tick);
      return true;
    } catch {
      failed = true;
      return false;
    } finally {
      pending = false;
    }
  }

  /** End-of-stroke transition is host-only. Owning actor and physical
   * contact are verified by the installed session again at this tick. */
  async function finish() {
    const client = sample.actor && clients.get(sample.actor);
    if (!due() || !client) return false;
    return publish(() => client.rest.settle(tick, signal));
  }
  function canAct(actor: DurableId) {
    return (
      writable() &&
      !pending &&
      clients.has(actor) &&
      !moving() &&
      (sample.phase === "vacant" || sample.actor === actor) &&
      tick <= 2 ** 31 - restMotionTicks
    );
  }
  async function act(actor: DurableId) {
    const client = clients.get(actor);
    if (!client || !canAct(actor)) return false;
    const { world, timeline, catalog, revision } = journal.head();
    const kind = sample.phase === "vacant" ? "occupy" : "vacate";
    return publish(() =>
      client.access.handle(
        {
          op: "World.Interact",
          schemaVersion: 1,
          world,
          timeline,
          catalog,
          expectedRevision: revision,
          commandId: "player:interact-" + crypto.randomUUID(),
          address: runtime.port.address,
          action: { kind },
        },
        signal,
      ),
    );
  }
  return {
    writable,
    canAct,
    act,
    read: () => sample,
    tick: () => tick,
    pending: () => pending,
    failed: () => failed,
    canRetry: () => failed && due() && writable() && !pending,
    retry: () => (failed && due() ? finish() : Promise.resolve(false)),
    advance() {
      if (!moving() || pending || !live() || signal.aborted) return sample;
      // Pausing the logical clock when parked keeps an idle World from
      // allocating or uploading actor frames. The last tick remains stable
      // while the host asynchronously proves contact/release.
      if (tick < sample.endTick) sample = runtime.sample(++tick);
      if (due() && writable() && !failed) void finish();
      return sample;
    },
    snapshot: (): SimulationBookmark => ({
      schemaVersion: 1,
      witness,
      revision: journal.head().revision,
      tick,
    }),
  };
}
export type SeatingMotion = ReturnType<typeof seatingMotion>;
