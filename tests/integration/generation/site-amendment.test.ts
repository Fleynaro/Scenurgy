import { expect, it, vi } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import {
  restoreSite,
  siteDraft,
  siteLayoutCapability,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal, type CommandPhase } from "@scenurgy/world";
import { siteReply } from "../../../apps/client/compute/site/packet";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { siteAddition } from "../../../apps/client/player/site-editor/addition";
import { signedJob } from "../settlement/tributary-worker";

const signal = new AbortController().signal;
const fields = (x = "14", z = "5", target = "site:parcel") =>
  new Map([
    ["type", "site:House"],
    ["target", target],
    ["x", x],
    ["z", z],
  ]);

/** @param swap - Re-entrant diagnostic or asynchronous opening that rotates the writer on the amendment only.
 * @returns Exact bundled Composer, including a retained owner with the same local name as the requested parcel. */
async function launch(swap?: CommandPhase | "opening") {
  const kit = await bundledSite(),
    catalog = kit.metadata.lock;
  const root = {
    world: parseDurableId("edit:world", ""),
    timeline: parseDurableId("edit:timeline", ""),
    seed: parseWorldSeed(723047),
    catalog,
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const journal: WorldJournal = new WorldJournal(root, {
    instrumentation: {
      start(phase) {
        if (phase === swap && journal.head().revision === 1) journal.acquireWriter();
        return { finish() {} };
      },
    },
  });
  const draft = siteDraft(root, {
    size: 19,
    cellSize: 3,
    style: { period: 0.24, richness: 0.7, hue: 49 },
    samples: [],
    links: [],
    vegetation: 0,
    relief: 0,
    rivers: 0,
    lakes: 0,
    items: [{ id: "parcel", form: "house", pin: [4, 12] }],
  });
  const received: string[] = [];
  let interrupt: AbortController | undefined;
  const link = siteLayoutCapability(kit, async (request, _stop, observation) => {
    if (observation) {
      received.push(canonicalJson(observation));
      interrupt?.abort();
      interrupt = undefined;
    }
    const result = await signedJob(kit, {
      op: "plan",
      catalog,
      request,
      ...(observation && { observation }),
    });
    return siteReply(result, request, undefined, catalog);
  });
  const gateway = new InstalledLayoutRegistry([
    {
      catalog,
      async open(j, tracing) {
        const coordinator = await link.open(j, tracing);
        if (swap === "opening" && j.head().revision === 1) j.acquireWriter();
        return coordinator;
      },
    },
  ]);
  expect((await gateway.handle(journal, canonicalJson(draft), signal)).kind).toBe("Committed");
  const base = await restoreSite(journal, undefined, kit);
  const session = siteAddition(journal, kit, base.request, base.plan, gateway, signal);
  if (!session) throw Error("Missing occupied session");
  return {
    journal,
    root,
    kit,
    gateway,
    session,
    received,
    base,
    stopOnProposal: (stop: AbortController) => {
      interrupt = stop;
    },
  };
}

it("consumes one approval, retires one attempt and can only redisplay the approved commit", async () => {
  const { session, journal, kit, gateway, base, root, received, stopOnProposal } = await launch();
  const before = journal.captureRootCheckpoint();
  const original = parseDurableId("site:parcel", ""),
    old = journal.read().asset(original);
  const delivery = vi.spyOn(gateway, "handle");
  const stale = await session.review(fields("12"));
  const request = await session.review(fields());
  expect(() => session.submit(stale, signal)).toThrow();
  expect(() => session.submit({ ...request }, signal)).toThrow();
  expect(journal.captureRootCheckpoint()).toEqual(before);
  expect(delivery).not.toHaveBeenCalled();
  const stop = new AbortController();
  stopOnProposal(stop);
  const first = session.submit(request, stop.signal);
  expect(() => session.submit(request, signal)).toThrow();
  const held = await first;
  expect(held).toMatchObject({ kind: "Unresolved", reason: "Stopped" });
  if (held.kind !== "Unresolved") throw Error("No retry");
  expect(journal.head()).toEqual(before.head);
  expect(journal.commandReceipts(undefined, 10)).toEqual(before.receipts);
  expect(() => journal.captureRootCheckpoint()).toThrow(/claims/u);
  await expect(session.review(fields("8"))).rejects.toThrow();
  const waiting = held.retry(signal);
  expect(() => held.retry(signal)).toThrow();
  const result = await waiting;
  expect(delivery.mock.calls.map((c) => c[1])).toEqual([request.command, request.command]);
  expect(received).toEqual([
    canonicalJson({ plan: base.plan, blocked: [] }),
    canonicalJson({ plan: base.plan, blocked: [] }),
  ]);
  expect(result.kind).toBe("Committed");
  if (result.kind !== "Committed") throw Error("Expected display-only recovery");
  const receipt = journal.commandReceipts(1, 1)[0];
  expect(receipt).toMatchObject({
    kind: "Committed",
    outcome: {
      hash: request.hash,
      revision: 2,
      bindings: { kept: original, parcel: "site:parcel.new1" },
    },
  });
  const snapshot = journal.captureRootCheckpoint();
  expect(snapshot.batches).toHaveLength(2);
  expect(snapshot.batches[0]).toEqual(before.batches[0]);
  const lost = vi.fn();
  await expect(result.display(() => Promise.reject(Error("Lost canvas")))).rejects.toThrow(
    "Lost canvas",
  );
  await expect(
    result.display(() =>
      Promise.resolve({ journal: WorldJournal.recover(root, snapshot), dispose: lost }),
    ),
  ).rejects.toThrow();
  expect(lost).toHaveBeenCalledOnce();
  const open = vi.fn(async () => {
    await restoreSite(journal, undefined, kit);
    return { journal, dispose() {} };
  });
  const projection = await result.display(open);
  expect(projection.journal).toBe(journal);
  await expect(result.display(open)).rejects.toThrow();
  expect(open).toHaveBeenCalledOnce();
  expect(delivery).toHaveBeenCalledTimes(2);
  expect(journal.captureRootCheckpoint()).toEqual(snapshot);
  const replay = WorldJournal.recover(root, structuredClone(snapshot)).fork(
    parseDurableId("edit:continue", ""),
  );
  const cold = await restoreSite(replay, undefined, kit);
  expect(cold.plan.placed).toHaveLength(2);
  expect(cold.plan.placed).toContainEqual(base.plan.placed[0]);
  expect(cold.request.links).toContainEqual({
    kind: "connect",
    from: "parcel",
    to: "parcel.new1",
    distance: 1,
  });
  expect(cold.plan.tiles.filter((t) => t.road).length).toBeGreaterThan(5);
  expect(replay.read().asset(original)).toEqual(old);
  expect(replay.read().asset(parseDurableId("site:parcel.new1", ""))).toBeDefined();
  expect(siteAddition(replay, kit, cold.request, cold.plan, gateway, signal)).toBeUndefined();
});

it("requires a new reviewed head to join a newly committed entrance and restores both links", async () => {
  const { session, journal, kit, gateway, root } = await launch();
  const first = await session.review(fields());
  expect((await session.submit(first, signal)).kind).toBe("Committed");
  const previous = journal.captureRootCheckpoint();
  const secondOwner = parseDurableId("site:parcel.new1", "");
  const retained = journal.read().asset(secondOwner);
  expect(retained).toBeDefined();

  const visible = await restoreSite(journal, undefined, kit);
  const next = siteAddition(journal, kit, visible.request, visible.plan, gateway, signal);
  if (!next) throw Error("Verified revision needs a new approval port");
  expect(() => next.submit(first, signal)).toThrow();
  await expect(session.review(fields())).rejects.toThrow();
  expect(journal.captureRootCheckpoint()).toEqual(previous);
  const second = await next.review(fields("6", "3", secondOwner));
  expect(second.hash).not.toBe(first.hash);
  expect((await next.submit(second, signal)).kind).toBe("Committed");

  const snapshot = journal.captureRootCheckpoint();
  expect(snapshot.head.revision).toBe(3);
  expect(snapshot.batches.slice(0, 2)).toEqual(previous.batches);
  expect(snapshot.receipts.slice(0, 2)).toEqual(previous.receipts);
  expect(snapshot.receipts[2]).toMatchObject({
    kind: "Committed",
    outcome: { hash: second.hash, bindings: { kept: secondOwner, parcel: "site:parcel.new2" } },
  });
  const cold = WorldJournal.recover(root, structuredClone(snapshot));
  const restored = await restoreSite(cold, undefined, kit);
  expect(cold.read().asset(secondOwner)).toEqual(retained);
  expect(restored.plan.placed).toHaveLength(3);
  expect(restored.plan.placed).toEqual(expect.arrayContaining([...visible.plan.placed]));
  expect(restored.request.links).toEqual(
    expect.arrayContaining([
      { kind: "connect", from: "parcel", to: "parcel.new1", distance: 1 },
      { kind: "connect", from: "parcel.new1", to: "parcel.new2", distance: 1 },
    ]),
  );
});

it.each(["opening", "world.command.claim", "world.command.commit"] as const)(
  "never silently renews a reviewed writer changed during %s",
  async (phase) => {
    const { session, journal, received } = await launch(phase);
    const before = journal.captureRootCheckpoint();
    expect(await session.submit(await session.review(fields()), signal)).toEqual({ kind: "Stale" });
    expect(journal.head()).toEqual({ ...before.head, writerEpoch: 2 });
    expect(journal.commandReceipts(undefined, 10)).toEqual(before.receipts);
    expect(journal.batches(undefined, 10)).toEqual(before.batches);
    if (phase === "world.command.commit") {
      expect(received).toHaveLength(1);
      expect(() => journal.captureRootCheckpoint()).toThrow(/claims/u);
    } else {
      expect(received).toHaveLength(0);
      expect(journal.captureRootCheckpoint().head.revision).toBe(1);
    }
  },
);

it("a real occupied conflict grants no alternative request or partial update", async () => {
  const { session, journal } = await launch();
  const before = journal.snapshot();
  const refused = await session.submit(await session.review(fields("4", "12")), signal);
  expect(refused.kind).toBe("Unresolved");
  expect(journal.head()).toBe(before.head);
  expect(journal.read()).toBe(before.view);
  expect(journal.batchAtRevision(2)).toBeUndefined();
  await expect(session.review(fields())).rejects.toThrow();
});
