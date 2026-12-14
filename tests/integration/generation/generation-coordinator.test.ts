import { expect, it, vi } from "vitest";
import { Catalog, canonicalHash, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import { GenerationCoordinator } from "@scenurgy/generation";
import { resolveAlternatives } from "@scenurgy/generation/planning";
import type {
  GenerationAttemptContext,
  GenerationDecision,
  GenerationExecution,
} from "@scenurgy/generation";
import { WorldJournal, WorldProtocol } from "@scenurgy/world";
import type { MutationGrant, Proposal, ProtocolAuthority } from "@scenurgy/world";

/** @param value - Fixture-scoped identity. @returns Valid durable ID. */
const id = (value: string) => parseDurableId(value, "");

/** @returns A fresh public gateway and trusted command authority for each schedule. */
async function fixture() {
  const pin = { namespace: "fixture", version: "1.0.0", digest: "a".repeat(64) };
  const catalog = await Catalog.open(
    [pin],
    [
      {
        ...pin,
        symbols: [
          { kind: "setting", id: "fixture:setting", label: "Reference setting" },
          { kind: "type", id: "fixture:Object", label: "Reference object" },
        ],
      },
    ],
  );
  const world = id("fixture:world"),
    timeline = id("fixture:main"),
    continuity = id("fixture:continuity");
  const scope = { frame: id("fixture:floor"), min: [-1, 0, -1], max: [1, 2, 1] } as const;
  const context = { setting: "fixture:setting", continuity };
  const seed = parseWorldSeed("1729");
  const journal = new WorldJournal({
    world,
    timeline,
    seed,
    catalog: catalog.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  });
  const authority: ProtocolAuthority = {
    canGenerate: true,
    read: { world, timeline, ...context, entities: [], subjects: [], relations: [] },
    generation: {
      world,
      timeline,
      seed,
      catalogId: catalog.lock,
      context,
      scope,
      allowPartial: false,
    },
  };
  const protocol = new WorldProtocol(journal, catalog, authority);
  const grant: MutationGrant = {
    world,
    timeline,
    continuity,
    genesisTypes: ["fixture:Object"],
    subjectGenesis: [],
    destroyIds: [],
    roles: ["target"],
  };
  const draft: GenerationDraft = {
    schemaVersion: 1,
    op: "World.Generate",
    world,
    timeline,
    catalog: catalog.lock,
    commandId: "fixture:cmd",
    context,
    scope: { ...scope, unit: "m" },
    entities: [{ id: "target", type: "fixture:Object", reuse: "new" }],
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    constraints: [],
  };
  return { journal, protocol, grant, draft };
}

/** @returns A promise barrier released explicitly by the test schedule. */
function barrier() {
  let release: () => void = () => {
    throw new Error("Uninitialized schedule barrier");
  };
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { wait, release };
}

/**
 * @param context - Captured attempt, including its immutable revision.
 * @returns Planned identities from that revision for the scheduling fixture.
 */
function delta(context: GenerationAttemptContext): Proposal {
  const owner = id("fixture:revision-" + String(context.snapshot.head.revision));
  return {
    bindings: { target: owner },
    events: [{ kind: "Entity.Genesis", entity: { id: owner, types: ["fixture:Object"] } }],
  };
}

it.each([
  "suppliers",
  "closures",
  "pinned",
  "budget",
  "rotated",
  "unknown",
  "unknown-pinned",
  "unknown-rotated",
  "unknown-and-rejection",
] as const)(
  "uses only a writer-verified winner after rejecting an exact trial (%s)",
  async (scenario) => {
    const { protocol, grant, journal, draft } = await fixture();
    const near = id("fixture:first-candidate"),
      far = id("fixture:second-candidate");
    const candidates = [near, far].map((owner, cost) => ({
      role: "target",
      provider: owner,
      type: "fixture:Object",
      cost,
    }));
    const exact = scenario === "pinned" || scenario === "unknown-pinned";
    const rotates = scenario === "rotated" || scenario === "unknown-rotated";
    const domains =
      scenario === "closures"
        ? candidates.map((row) => ({ domains: [[row]] }))
        : [{ domains: [exact ? candidates.slice(0, 1) : candidates] }];
    const tested: [string, number][] = [];
    const selected: string[] = [];
    const execution = resolveAlternatives({
      specialist: "fixture:geometry",
      maxTrials: scenario === "budget" ? 1 : 3,
      grant: () => grant,
      expand: () => ({ branches: domains }),
      begin: () => Promise.resolve({ kind: "Witness", value: undefined }),
      evaluate(_context, _branch, rows) {
        const row = rows[0];
        if (!row) throw Error("Expected an authorized target");
        const owner = id(row.provider);
        const proposal: Proposal = {
          bindings: { target: owner },
          events: [{ kind: "Entity.Genesis", entity: { id: owner, types: [row.type] } }],
        };
        return Promise.resolve({ kind: "Witness", value: { proposal, owner } });
      },
      async verify({ before, after, head }, { snapshot }, { owner }) {
        expect(before).toBe(snapshot.view);
        expect(journal.read()).toBe(before);
        expect(before.entity(owner)).toBeUndefined();
        expect(after.entity(owner)?.types).toContain("fixture:Object");
        tested.push([owner, head.writerEpoch]);
        if (rotates && tested.length === 1) {
          await Promise.resolve();
          journal.acquireWriter();
        }
        if (scenario.startsWith("unknown") && owner === near)
          return { kind: "Unresolved", reason: "IncompleteContext" };
        return owner === far && scenario !== "unknown-and-rejection";
      },
      committed(_outcome, _context, proof) {
        selected.push(proof.owner);
      },
    });
    const result = await new GenerationCoordinator(protocol, journal, execution).handle(
      draft,
      new AbortController().signal,
    );
    expect(journal.read().entity(near)).toBeUndefined();
    if (exact || scenario === "budget" || scenario === "unknown-and-rejection") {
      expect(result).toEqual({
        kind: "Unresolved",
        reason:
          scenario === "pinned"
            ? "RejectedAssignment"
            : scenario === "budget"
              ? "BudgetExceeded"
              : "IncompleteContext",
      });
      expect(tested).toEqual(
        scenario === "unknown-and-rejection"
          ? [
              [near, 1],
              [far, 1],
            ]
          : [[near, 1]],
      );
      expect(selected).toEqual([]);
      expect(journal.head().revision).toBe(0);
      expect(journal.batches(undefined, 4)).toEqual([]);
      expect(journal.commandReceipts(undefined, 4)).toEqual([]);
      return;
    }
    expect(tested).toEqual(
      rotates
        ? [
            [near, 1],
            [near, 2],
            [far, 2],
          ]
        : [
            [near, 1],
            [far, 1],
          ],
    );
    expect(selected).toEqual([far]);
    expect(result).toMatchObject({ kind: "Committed", outcome: { bindings: { target: far } } });
    expect(journal.batches(undefined, 4)).toHaveLength(1);
    expect(journal.commandReceipts(undefined, 4)).toHaveLength(1);
    expect(journal.read().entity(far)?.types).toContain("fixture:Object");
  },
);

it("reports an explicit direct-verifier gap without issuing a writer certificate", async () => {
  const { protocol, grant, journal, draft } = await fixture();
  const before = journal.snapshot();
  const runtime = new GenerationCoordinator(protocol, journal, {
    authorize: () => grant,
    solve: (context) => Promise.resolve({ kind: "Candidate", proposal: delta(context) }),
    verify: () => ({ kind: "Unresolved", reason: "IncompleteContext" }),
  });
  const result = await runtime.handle(draft, new AbortController().signal);
  expect(result).toEqual({ kind: "Unresolved", reason: "IncompleteContext" });
  expect(journal.head()).toBe(before.head);
  expect(journal.read()).toBe(before.view);
  expect(journal.batches(undefined, 2)).toEqual([]);
  expect(journal.commandReceipts(undefined, 2)).toEqual([]);
});

it.each([false, true])(
  "revalidates an implicit attempt and preserves an explicit revision (%s)",
  async (exact) => {
    const { journal, protocol, grant, draft } = await fixture();
    const arrived = barrier(),
      resume = barrier();
    const order: number[] = [];
    const hashes: string[] = [];
    const authorizations = new Set<object>();
    const active = new Set<object | undefined>();
    const finish = vi.fn();
    const trace: GenerationDecision[] = [];
    const execution: GenerationExecution = {
      authorize: (_ticket, _snapshot, delivery) => {
        authorizations.add(delivery);
        return grant;
      },
      solve: (context) => {
        expect(context.delivery).toBeDefined();
        if (context.delivery) expect(authorizations.has(context.delivery)).toBe(true);
        active.add(context.delivery);
        // Saturate the public observer before losing the writer race. A stale
        // verification must not consume the space reserved for the final proof.
        for (let branch = 1; branch <= 180; branch++)
          context.trace?.({
            phase: "providers",
            outcome: "considered",
            specialist: "fixture",
            branch,
          });
        order.push(context.snapshot.head.revision);
        hashes.push(context.ticket.intent.hash);
        return Promise.resolve({ kind: "Candidate", proposal: delta(context) });
      },
      verify: async ({ after, before, head }) => {
        if (head.revision === 0) {
          arrived.release();
          await resume.wait;
        }
        const owner = id("fixture:revision-" + String(head.revision));
        return before.entity(owner) === undefined && after.entity(owner)?.status === "live";
      },
    };
    const coordinator = new GenerationCoordinator(protocol, journal, execution, {
      trace: (event) => trace.push(event),
      observe: () => ({
        child: () => {
          throw new Error("Optional diagnostics unavailable");
        },
        finish,
      }),
    });
    const signal = new AbortController().signal;
    const request = exact ? { ...draft, expectedRevision: 0 } : draft;
    // Attach the expected failure immediately. Both explicit admission and
    // worker verification are asynchronous and must settle without timing sleeps.
    const result = coordinator.handle(request, signal).then(
      (value) => ({ value }),
      (error: unknown) => ({ error }),
    );
    await arrived.wait;
    await expect(coordinator.handle(request, signal)).resolves.toMatchObject({
      kind: "Active",
      revision: 0,
    });
    const write = journal.begin(
      {
        ...journal.head(),
        commandId: id("fixture:concurrent"),
        hash: await canonicalHash("different work"),
      },
      { ...grant, roles: [] },
    );
    if (write.kind !== "Attempt") throw new Error("Expected unrelated work during verification");
    journal.commit(
      await journal.prepare(
        write.attempt,
        {
          events: [
            {
              kind: "Entity.Genesis",
              entity: { id: id("fixture:concurrent-owner"), types: ["fixture:Object"] },
            },
          ],
          bindings: {},
        },
        () => true,
      ),
    );
    resume.release();
    if (exact) {
      expect(await result).toMatchObject({ error: { code: "StaleRevision" } });
      expect(order).toEqual([0]);
      expect(journal.head().revision).toBe(1);
    } else {
      expect(await result).toMatchObject({
        value: {
          kind: "Committed",
          outcome: { revision: 2, bindings: { target: "fixture:revision-1" } },
        },
      });
      expect(order).toEqual([0, 1]);
      expect(new Set(hashes).size).toBe(1);
      await expect(coordinator.handle(request, signal)).resolves.toMatchObject({
        kind: "GenerationFinalized",
        receipt: { outcome: { revision: 2 } },
      });
      expect(order).toEqual([0, 1]);
    }
    expect(trace).toHaveLength(128);
    expect(trace.slice(-3)).toMatchObject([
      { phase: "limit", outcome: "truncated" },
      { phase: "verification", outcome: "verified" },
      exact
        ? { phase: "resolution", outcome: "rejected", reason: "StaleRevision" }
        : { phase: "resolution", outcome: "accepted" },
    ]);
    expect(active.size).toBe(1);
    expect(journal.read().entity(id("fixture:revision-0"))).toBeUndefined();
    expect(finish).toHaveBeenCalledWith(
      exact ? "error" : "ok",
      exact ? "StaleRevision" : "Committed",
      {
        "scenurgy.generation.attempts": exact ? 1 : 2,
      },
    );
  },
);

it("retires a cancelled verification and accepts a fresh delivery of the same command", async () => {
  const { journal, protocol, grant, draft } = await fixture();
  const arrived = barrier(),
    resume = barrier();
  const controller = new AbortController();
  const coordinator = new GenerationCoordinator(protocol, journal, {
    authorize: () => grant,
    solve: (context) => Promise.resolve({ kind: "Candidate", proposal: delta(context) }),
    verify: async (_, context) => {
      if (context.signal === controller.signal) {
        arrived.release();
        await resume.wait;
      }
      return true;
    },
  });
  const cancelled = coordinator.handle(draft, controller.signal).then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  );
  await arrived.wait;
  controller.abort();
  expect(journal.head().commandCursor).toBe(0);
  // A replacement obtains the retired claim while the original verifier
  // intentionally ignores its abort signal. Only the new handle may win.
  await expect(coordinator.handle(draft, new AbortController().signal)).resolves.toMatchObject({
    kind: "Committed",
  });
  resume.release();
  expect(await cancelled).toMatchObject({ error: { code: "Cancelled" } });
  expect(journal.head()).toMatchObject({ revision: 1, commandCursor: 1 });
});
