import { expect, it, vi } from "vitest";
import { canonicalHash, parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import { verifyExclusiveLayout } from "@scenurgy/generation";
import { placeForeignBody } from "../generation/occupied-fixture";
import type { AreaPlacement, ExclusiveLayoutScope } from "@scenurgy/generation";
import { columnConflict, occupiedAssetBounds, surveyColumns, WorldJournal } from "@scenurgy/world";
import type {
  CheckedProposal,
  MutationGrant,
  PlanarReservation,
  Proposal,
  WorldGenesis,
} from "@scenurgy/world";

/** @param value - Fixture ID spelling. @returns Valid durable identity. */
const id = (value: string) => parseDurableId(value, "");

it("publishes a checked layout with its owner and protects the reserved footprint after restore", async () => {
  const genesis: WorldGenesis = {
    world: id("world:one"),
    timeline: id("timeline:one"),
    catalog: "a".repeat(64),
    seed: parseWorldSeed(3),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const events = vi.fn();
  const journal = new WorldJournal(genesis, {
    instrumentation: {
      start: (phase) => ({
        finish: (status, reason, counters) => { events(phase, status, reason, counters); },
      }),
    },
  });
  const owner = id("house:facade"),
    obligation = id("promise:rooms"),
    frame = id("house:floor");
  const names = [
    parseLocalId("east", ""),
    parseLocalId("north", ""),
    parseLocalId("south", ""),
  ] as const;
  const scope: ExclusiveLayoutScope = {
    frame,
    usable: { min: [-5, 0], max: [2, 6] },
    requires: [
      { id: names[0], minSquareMillimetres: 20_000_000 },
      { id: names[1], minSquareMillimetres: 12_000_000 },
      { id: names[2], minSquareMillimetres: 10_000_000 },
    ],
  };
  const offered: readonly AreaPlacement[] = [
    { id: names[0], bounds: { min: [-3, 0], max: [2, 4] } },
    { id: names[1], bounds: { min: [-5, 0], max: [-3, 6] } },
    { id: names[2], bounds: { min: [-3, 4], max: [2, 6] } },
  ];
  const checked = verifyExclusiveLayout(scope, { frame, placements: offered });
  if (checked.kind !== "Witnessed") throw new Error("Expected a feasible floor partition");
  const witness = await canonicalHash({ scope, layout: checked.layout });
  const reservations: readonly PlanarReservation[] = checked.layout.placements.map((placement) => ({
    id: id(`reservation:${placement.id}`),
    obligation,
    owner,
    frame,
    catalog: genesis.catalog,
    verifiedRevision: 1,
    bounds: placement.bounds,
    witness,
  }));
  const base = { world: genesis.world, timeline: genesis.timeline, catalog: genesis.catalog };
  const grant: MutationGrant = {
    ...base,
    continuity: id("story:one"),
    genesisTypes: ["fixture:Facade"],
    subjectGenesis: [],
    destroyIds: [],
    roles: [],
  };
  const allowed = { ...grant, planarClaims: [{ owner, obligation, frame, bounds: scope.usable }] };
  const intent = { ...base, commandId: id("command:rooms"), hash: witness };
  const proposal: Proposal = {
    events: [
      // Order the reservation first to verify ownership and overlap against
      // the joined batch, including the facade created in the same write.
      ...reservations.map((reservation) => ({ kind: "Reservation.Claim" as const, reservation })),
      { kind: "Entity.Genesis", entity: { id: owner, types: ["fixture:Facade"] } },
    ],
    bindings: {},
  };
  const inadmissible = journal.begin({ ...intent, commandId: id("command:no-authority") }, grant);
  if (inadmissible.kind !== "Attempt") throw new Error("Expected unprivileged fixture attempt");
  await expect(journal.prepare(inadmissible.attempt, proposal, () => true)).rejects.toMatchObject({
    code: "Unauthorized",
  });
  const attempt = journal.begin(intent, allowed);
  if (attempt.kind !== "Attempt") throw new Error("Expected reservation attempt");
  const previous = journal.read();
  const verifier = vi.fn(async (candidate: CheckedProposal) => {
    // Measure the actual proposed post-state again. A worker-supplied digest
    // alone would permit the saved rectangles to differ from the witness.
    const applied = names.flatMap((name) => {
      const record = candidate.after.reservation(id(`reservation:${name}`));
      return record === undefined ? [] : [{ id: name, bounds: record.bounds }];
    });
    const independent = verifyExclusiveLayout(scope, { frame, placements: applied });
    return (
      independent.kind === "Witnessed" &&
      candidate.after.entity(owner)?.status === "live" &&
      (await canonicalHash({ scope, layout: independent.layout })) === witness
    );
  });
  // A future revision stamp cannot describe the proposed R0 -> R1 state.
  // The same claim can still be prepared with the correct pinned evidence.
  const wrongStamp: Proposal = {
    ...proposal,
    events: proposal.events.map((event) =>
      event.kind === "Reservation.Claim"
        ? { ...event, reservation: { ...event.reservation, verifiedRevision: 2 } }
        : event,
    ),
  };
  await expect(journal.prepare(attempt.attempt, wrongStamp, verifier)).rejects.toMatchObject({
    code: "InvalidProposal",
  });
  expect(verifier).not.toHaveBeenCalled();
  const prepared = await journal.prepare(attempt.attempt, proposal, verifier);
  expect(previous.reservation(id("reservation:east"))).toBeUndefined();
  expect(journal.head().revision).toBe(0);
  journal.commit(prepared);
  expect(verifier).toHaveBeenCalledOnce();
  expect(journal.head().revision).toBe(1);
  expect(previous.occupancy(frame, 1)).toEqual({ assets: [], reservations: [] });
  expect(journal.read().occupancy(frame, 3).reservations.map((claim) => claim.id).sort())
    .toEqual(reservations.map((claim) => claim.id).sort());
  expect(() => journal.read().occupancy(frame, 2)).toThrow("Reservation survey exceeds budget");
  expect(journal.read().occupancy(id("other:plane"), 1).reservations).toEqual([]);
  expect(journal.batchAtRevision(0)).toBeUndefined();
  expect(journal.batchAtRevision(1)).toBe(journal.batches(undefined, 1)[0]);
  expect(journal.read().reservation(id("reservation:east"))).toMatchObject({
    owner,
    obligation,
    frame,
    witness,
    verifiedRevision: 1,
  });

  /** @param current - Writer with the protected layout already committed. @returns The rejected preparation. */
  async function overlap(current: WorldJournal): Promise<void> {
    const competing = { ...intent, commandId: id("command:steal-space"), hash: "b".repeat(64) };
    const next = current.begin(competing, allowed);
    if (next.kind !== "Attempt") throw new Error("Expected candidate for competing allocation");
    const reservation: PlanarReservation = {
      id: id("reservation:intruder"),
      obligation,
      owner,
      frame,
      catalog: genesis.catalog,
      witness: "c".repeat(64),
      verifiedRevision: current.head().revision + 1,
      bounds: { min: [-4, 1], max: [-2, 2] },
    };
    await expect(
      current.prepare(
        next.attempt,
        { events: [{ kind: "Reservation.Claim", reservation }], bindings: {} },
        () => true,
      ),
    ).rejects.toMatchObject({ code: "ReservationConflict" });
    expect(current.read().reservation(reservation.id)).toBeUndefined();
  }

  await overlap(journal);
  expect(events).toHaveBeenCalledWith("world.reservation.check", "ok", "Checked", {
    "scenurgy.world.reservation_claims": 3,
    "scenurgy.world.revision": 0,
  });
  expect(events).toHaveBeenCalledWith(
    "world.reservation.check",
    "error",
    "ReservationConflict",
    expect.anything(),
  );
  // Reopening rebuilds only authoritative indexes. It neither calls the
  // original physical verifier nor releases the promise for cold geometry.
  const head = journal.head();
  const batches = journal.batches(undefined, 10),
    receipts = journal.commandReceipts(undefined, 10);
  const reopened = WorldJournal.recover(genesis, { head, batches, receipts });
  for (const reservation of reservations)
    expect(reopened.read().reservation(reservation.id)).toEqual(reservation);
  await overlap(reopened);
  expect(verifier).toHaveBeenCalledOnce();
  expect(reopened.head()).toEqual(head);
});

it("keeps overflowing finite rigid transforms obstructive after journal replay", async () => {
  const catalog = "f".repeat(64),
    genesis = {
      world: id("overflow:world"),
      timeline: id("overflow:root"),
      catalog,
      seed: parseWorldSeed(3),
      revision: 0,
      nextSequence: 1,
      writerEpoch: 1,
    };
  const journal = new WorldJournal(genesis),
    frame = id("overflow:floor"),
    context = id("overflow:context");
  const huge = Number.MAX_VALUE,
    quarter = Math.SQRT1_2;
  const tilted = id("overflow:quarter"),
    translated = id("overflow:translated");
  // Both descriptors and all authored poses are finite. The first rotation overflows products
  // of the largest coordinate, while the second body's X translation alone exceeds binary64.
  await placeForeignBody(journal, context, tilted, frame, [0, 0, 0], [huge, 1, huge], undefined, [
    0,
    quarter,
    0,
    quarter,
  ]);
  await placeForeignBody(journal, context, translated, frame, [huge, 2, 4], [huge, 3, 5]);
  const view = WorldJournal.recover(genesis, journal.captureRootCheckpoint()).read();
  const survey = surveyColumns(view, frame, 2);
  if (survey.kind !== "Surveyed") throw Error("Expected complete frame inventory");
  const rotated = survey.columns.find((column) => column.owner === tilted),
    offset = view.asset(translated);
  if (!rotated || !offset) throw Error("Missing retained foreign construction");
  // The quarter-turned local positive quadrant certainly contains this ordinary XZ square.
  expect(columnConflict(rotated.bounds, { min: [1, -2], max: [2, -1] })).toBe(true);
  expect([...rotated.bounds.min, ...rotated.bounds.max].every(Number.isFinite)).toBe(true);
  // Preserve the two exactly measurable axes when only the translated X interval overflows.
  expect(occupiedAssetBounds(offset)).toEqual({ min: [-huge, 2, 4], max: [huge, 5, 9] });
});
