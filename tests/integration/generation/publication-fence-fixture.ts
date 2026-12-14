import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import type { GenerationCoordinator } from "@scenurgy/generation";
import { WorldJournal } from "@scenurgy/world";
import type { Proposal, WorldGenesis, WorldHead, WorldReplayCheckpoint } from "@scenurgy/world";
import { expect, it, vi } from "vitest";

/** Public production entry points for a bounded edition with one fresh offer per requested role. */
export interface StaticEditionFixture {
  /** Resolve the edition's real installed catalog; do not construct a test-only manifest. */
  readonly catalog: () => Promise<string>;
  /** Build the same request that callers submit, scoped to this World head. */
  readonly draft: (head: WorldHead) => GenerationDraft;
  /** Open the real execution and independent verifier against a fresh or recovered writer. */
  readonly open: (journal: WorldJournal) => Promise<GenerationCoordinator>;
  /** Seed with an independently established positive witness; no preexisting entities are injected. */
  readonly seed: number;
  /** Expected distinct role count. A future fixture that silently drops a role must fail. */
  readonly roles: number;
}

/** @param edition - Data-only installed edition plus its normal public dispatcher.
 * @returns A real revision-zero writer with its matching request. Tests never simulate acceptance. */
export async function openPublicationFixture(edition: StaticEditionFixture) {
  const genesis: WorldGenesis = {
    world: parseDurableId("review:world", ""),
    timeline: parseDurableId("review:main", ""),
    seed: parseWorldSeed(edition.seed),
    catalog: await edition.catalog(),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(genesis);
  const draft = edition.draft(journal.head());
  expect(draft.entities).toHaveLength(edition.roles);
  return { genesis, journal, draft, run: await edition.open(journal) };
}

/** @returns A deterministic signal, so a test can interleave two deliveries without sleeps. */
function latch(): { wait: Promise<void>; release: () => void } {
  let release: () => void = () => {
    throw new Error("Schedule latch was not initialized");
  };
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { wait, release };
}

/** @param journal - The production writer under test.
 * @returns A one-shot barrier *after* its real verifier issued an opaque certificate but *before*
 * the coordinator can publish it. Other candidates still take the ordinary path. The test never
 * calls commit or returns a fabricated verification decision. */
function holdFirstCertificate(journal: WorldJournal) {
  const arrived = latch(),
    resume = latch(),
    prepare = journal.prepare.bind(journal);
  const hook = vi.spyOn(journal, "prepare").mockImplementationOnce(async (...args) => {
    const approved = await prepare(...args);
    arrived.release();
    await resume.wait;
    return approved;
  });
  return {
    /** @param delivery - The exact command expected to reach the barrier. A premature result must
     * fail immediately instead of timing out on a latch that can no longer open. */
    reached: (delivery: Promise<unknown>): Promise<void> =>
      Promise.race([
        arrived.wait,
        delivery.then((result) => {
          throw new Error(`Request ended before verification: ${canonicalJson(result)}`);
        }),
      ]),
    release: () => {
      resume.release();
      hook.mockRestore();
    },
  };
}

/** @param journal - The real writer; all tests below are bounded to at most one committed batch.
 * @returns Detached head and both prefixes, equivalent to a small in-memory storage boundary.
 * A limit of two intentionally also exposes any accidental extra publication in this fixture. */
export function publishedPrefix(journal: WorldJournal): WorldReplayCheckpoint {
  return structuredClone({
    head: journal.head(),
    batches: journal.batches(undefined, 2),
    receipts: journal.commandReceipts(undefined, 2),
  });
}

/** @param journal - The original or independently recovered World.
 * @param draft - The winning request with unique fresh roles.
 * @returns Its single complete, durable receipt, only after checking logical owners independently. */
function verifyOnlyPublication(journal: WorldJournal, draft: GenerationDraft) {
  const { head, batches, receipts } = publishedPrefix(journal);
  expect(head).toMatchObject({ revision: 1, commandCursor: 1, catalog: draft.catalog });
  expect(batches).toHaveLength(1);
  expect(receipts).toHaveLength(1);
  const [batch] = batches,
    [receipt] = receipts;
  if (!batch || receipt?.kind !== "Committed") throw new Error("Missing paired journal prefix");
  expect(receipt).toMatchObject({ cursor: 1, firstSequence: 1, catalog: draft.catalog });
  expect(batch).toMatchObject({
    priorRevision: 0,
    revision: 1,
    firstSequence: 1,
    nextSequence: head.nextSequence,
  });
  expect(batch.events).toHaveLength(head.nextSequence - batch.firstSequence);
  expect(batch.outcome).toEqual(receipt.outcome);
  expect(receipt.outcome.commandId).toBe(draft.commandId);
  const bindings = receipt.outcome.bindings;
  expect(Object.keys(bindings).sort()).toEqual(draft.entities.map(({ id }) => id).sort());
  // A batch containing four Genesis events could still swap two roles, collapse IDs, or record
  // the wrong design. Read the actual reduced state, not a specialist's list of verified roles.
  expect(new Set(Object.values(bindings)).size).toBe(draft.entities.length);
  for (const role of draft.entities) {
    const owner = bindings[role.id];
    if (!owner) throw new Error(`Missing outcome for role ${role.id}`);
    const entity = journal.read().entity(owner);
    expect(entity?.status).toBe("live");
    expect(entity?.types).toContain(role.type);
    if (role.design !== undefined) expect(entity?.design).toBe(role.design);
  }
  return receipt;
}

/** @param journal - Writer whose real candidate and verifier must be preserved.
 * @param rewrite - One deliberate, well-typed mutation of a *real* proposal before World.prepare.
 * @returns Verify-call count and teardown; a generic schema rejection does not exercise the
 * independent edition/geometry check, so callers can distinguish those cases. */
export function mutateFirstProposal(
  journal: WorldJournal,
  rewrite: (proposal: Proposal) => Proposal,
) {
  const prepare = journal.prepare.bind(journal);
  let checked = 0;
  const hook = vi.spyOn(journal, "prepare").mockImplementationOnce((attempt, proposal, verify) =>
    prepare(attempt, rewrite(proposal), (candidate) => {
      checked++;
      return verify(candidate);
    }),
  );
  return {
    checked: () => checked,
    restore: () => {
      hook.mockRestore();
    },
  };
}

/** @param edition - Real bounded generator. The same acceptance cases run for one and several
 * roles so adding an area of generation cannot quietly bypass common F11/recovery guarantees. */
export function staticPublicationCases(edition: StaticEditionFixture): void {
  it.each([false, true])(
    "cannot publish a stale verified offer (explicit revision: %s)",
    async (exact) => {
      const { journal, draft, run } = await openPublicationFixture(edition);
      const signal = new AbortController().signal,
        before = publishedPrefix(journal);
      const gate = holdFirstCertificate(journal);
      const original = exact ? { ...draft, expectedRevision: 0 } : draft;
      const first = run.handle(original, signal);
      const winning = { ...draft, commandId: "review:competitor" };
      try {
        await gate.reached(first);
        expect(publishedPrefix(journal)).toEqual(before);
        expect(await run.handle(original, signal)).toMatchObject({ kind: "Active", revision: 0 });
        // A *second public* command deliberately asks for the same finite offers. No helper injects
        // genesis, writes an unrelated World event, or issues a verifier that always returns true.
        expect(await run.handle(winning, signal)).toMatchObject({ kind: "Committed" });
      } finally {
        gate.release();
      }
      if (exact) await expect(first).rejects.toMatchObject({ code: "StaleRevision" });
      else expect(await first).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
      verifyOnlyPublication(journal, winning);
      expect(journal.receipt(parseDurableId(original.commandId, ""))).toBeUndefined();
    },
  );

  it("retires a checked delivery; its replacement alone survives a cold reopen", async () => {
    const { genesis, journal, draft, run } = await openPublicationFixture(edition);
    const before = publishedPrefix(journal),
      controller = new AbortController();
    const gate = holdFirstCertificate(journal),
      delivery = run.handle(draft, controller.signal);
    const signal = new AbortController().signal;
    try {
      await gate.reached(delivery);
      controller.abort();
      // This lease abandonment is *not* a terminal cancellation. While its verified handle is
      // still withheld, the original hash may be admitted again and earn a fresh certificate.
      expect(publishedPrefix(journal)).toEqual(before);
      expect(await run.handle(canonicalJson(draft), signal)).toMatchObject({ kind: "Committed" });
    } finally {
      gate.release();
    }
    await expect(delivery).rejects.toMatchObject({ name: "AbortError" });
    const receipt = verifyOnlyPublication(journal, draft),
      saved = publishedPrefix(journal);
    expect(() => WorldJournal.recover(genesis, { ...saved, receipts: [] })).toThrow();
    expect(() => WorldJournal.recover(genesis, { ...saved, batches: [] })).toThrow();
    const restored = WorldJournal.recover(genesis, saved);
    expect(verifyOnlyPublication(restored, draft)).toEqual(receipt);
    const cold = await edition.open(restored),
      begin = vi.spyOn(restored, "begin");
    try {
      expect(await cold.handle(draft, signal)).toEqual({ kind: "GenerationFinalized", receipt });
      expect(begin).not.toHaveBeenCalled();
      expect(publishedPrefix(restored)).toEqual(saved);
    } finally {
      begin.mockRestore();
    }
  });

  it("rejects a different design under otherwise valid IDs, then permits the honest retry", async () => {
    const { journal, run, draft } = await openPublicationFixture(edition);
    const before = publishedPrefix(journal),
      signal = new AbortController().signal;
    const hook = mutateFirstProposal(journal, (p) => ({
      ...p,
      events: p.events.map((event) =>
        event.kind === "Entity.Genesis"
          ? { ...event, entity: { ...event.entity, design: "review:other-edition" } }
          : event,
      ),
    }));
    try {
      await expect(run.handle(draft, signal)).rejects.toMatchObject({ code: "InvalidProposal" });
      expect(hook.checked()).toBe(1);
      expect(publishedPrefix(journal)).toEqual(before);
    } finally {
      hook.restore();
    }
    expect(await run.handle(draft, signal)).toMatchObject({ kind: "Committed" });
    verifyOnlyPublication(journal, draft);
  });
}
