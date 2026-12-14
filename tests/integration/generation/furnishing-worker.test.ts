import { expect, it } from "vitest";
import { rotateVector } from "@scenurgy/asset-sdk";
import { author, canonicalJson } from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import {
  floorContext,
  furnishingCapability,
  installedFurnishing,
  publishedFloorOwners,
  restoreFurnishing,
} from "@scenurgy/interior-pack/specialists";
import type { FloorOperations } from "@scenurgy/interior-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { occupiedAssetBounds, WorldJournal } from "@scenurgy/world";
import { planFloor } from "../../../apps/client/assets/committed/floor-work";
import { bundledAssetPacks } from "../../../apps/client/assets/committed/installed-packs";
import { runStaticAsset } from "../../../apps/client/assets/committed/static-asset-client";
import { installPlayerFloor } from "../../../apps/client/player/capabilities/floor-installation";
import { worker } from "../perception/floor-worker";
import { floorFixture } from "./floor-fixture";
import { settlePack, settleProvider, settleType } from "./reading-settle";

/** @param base - Independent host-issued root with the linked supplier.
 * @param member - A functional requirement, or an exact sibling in the refusal control.
 * @returns An east-side addition. The new ceiling constrains only the fresh group. */
function east(base: GenerationDraft, member: string) {
  const desk = author.ref("copy"),
    user = author.ref("reader");
  return canonicalJson({
    ...base,
    commandId: "layout:lowbay",
    expectedRevision: 1,
    scope: { ...base.scope, min: [0.25, 0, -2.5], max: [3.8, 1, 2.5] },
    entities: [
      { id: "reader", type: member, reuse: "new" },
      { id: "copy", type: p.surface, reuse: "new" },
    ],
    constraints: [
      author.require("direction", p.away, desk, user),
      author.require("assign", p.assigned, desk, user),
      author.require("purpose", p.seatedUse, desk),
    ],
  });
}

it("retains a tall occupied pair while worker trials fit a reversed pair under a lower ceiling", async () => {
  const stock = await installedFurnishing();
  const packs = [...bundledAssetPacks, settlePack(stock.pin)];
  const edition = await installPlayerFloor(packs);
  const { genesis, base, journal } = await floorFixture(edition);
  const west = canonicalJson({
    ...base,
    scope: { ...base.scope, min: [-3.8, 0, -2.5], max: [-0.25, 1.8, 2.5] },
    constraints: [author.require("activity", p.seatedWork)],
  });
  const signal = new AbortController().signal;
  const telemetry = new Telemetry("test.floor-transfer", false);
  const parent = telemetry.start("test.amend");
  const trace = telemetry.inject(parent);
  const failures: unknown[] = [];
  const pool = worker(telemetry, signal, packs, (cause) => failures.push(cause));
  const fresh: { provider: string; height: number }[] = [];
  const plans: Parameters<FloorOperations["propose"]>[0][] = [];
  const operations: FloorOperations = {
    propose(plan, stop) {
      plans.push(plan);
      return planFloor(pool, plan, telemetry, trace, stop);
    },
    async measure(job, stop) {
      const result = await runStaticAsset(
        pool,
        { ...job, setting: floorContext.setting, manifests: edition.manifests },
        telemetry,
        stop,
        trace,
      );
      if (!job.retained && job.placement.samples && result.kind === "Witness")
        fresh.push({ provider: job.provider, height: result.placement.bounds.max[1] });
      return result;
    },
  };
  let complete = false;
  try {
    const host = new InstalledLayoutRegistry([furnishingCapability(edition, operations)]);
    const first = await host.handle(journal, west, signal);
    if (first.kind !== "Committed") throw Error(canonicalJson(first));
    const old = publishedFloorOwners(journal, first.outcome);
    expect(old).toHaveLength(2);
    // The display inventory is not authority for a provider: read both exact
    // provider and package pin from the real immutable published bindings.
    const recipes = old.map(({ owner }) => journal.read().asset(owner)?.recipe);
    expect(recipes.map((row) => [row?.provider, row?.packageDigest])).toContainEqual([
      settleProvider,
      edition.metadata.packPin("guild")?.digest,
    ]);
    expect(fresh.find((r) => r.provider === settleProvider)?.height).toBeGreaterThan(1.1);
    const prior = journal.read();
    const saved = journal.captureRootCheckpoint();
    const fixed = old.map(({ owner }) => {
      const binding = prior.asset(owner);
      if (!binding) throw Error("Missing retained stock");
      expect(occupiedAssetBounds(binding).max[0]).toBeLessThanOrEqual(-0.25);
      return binding.pose;
    });
    fresh.length = plans.length = 0;

    // Only the transfer port can round-trip the host's fixed poses and new scope.
    // A direct call to the specialist would not exercise either packet boundary.
    const second = await host.handle(journal, east(base, p.seating), signal).finally(() => {
      expect(failures).toEqual([]);
    });
    if (second.kind !== "Committed") throw Error(canonicalJson(second));
    expect(second.outcome.revision).toBe(2);
    expect(plans).toHaveLength(2);
    for (const plan of plans) {
      expect(plan.floor).toEqual({ min: [-4, -4], max: [4, 4] });
      expect(plan.placement).toEqual({ min: [0.25, -2.5], max: [3.8, 2.5] });
      const held = plan.items.flatMap((item) => (item.fixed ? [item.fixed] : []));
      expect(held).toHaveLength(2);
      expect(held).toEqual(expect.arrayContaining(fixed));
    }
    expect(fresh.find((r) => r.provider === settleProvider)?.height).toBeGreaterThan(1);
    const chair = "interior:joineryChair";
    expect(fresh.find((r) => r.provider === chair)?.height).toBeLessThan(1);
    const { copy, reader } = second.outcome.bindings;
    if (!copy || !reader) throw Error("Missing new pair");
    const current = journal.read();
    const station = current.asset(copy),
      member = current.asset(reader);
    if (!station || !member) throw Error("Missing new stock");
    expect(member.recipe.provider).toBe(chair);
    for (const binding of [station, member]) {
      expect(occupiedAssetBounds(binding).min[0]).toBeGreaterThanOrEqual(0.25);
      expect(occupiedAssetBounds(binding).max[1]).toBeLessThanOrEqual(1);
    }
    const [dx, , dz] = rotateVector([0, 0, 1], member.pose.rotation);
    const [x, , z] = member.pose.position;
    expect(dx * (station.pose.position[0] - x) + dz * (station.pose.position[2] - z)).toBeLessThan(
      0,
    );
    for (const { owner } of old) {
      expect(current.asset(owner)).toBe(prior.asset(owner));
      expect(current.relations(owner, p.assigned, "out", undefined, 8)).toEqual(
        prior.relations(owner, p.assigned, "out", undefined, 8),
      );
    }
    const published = journal.batchAtRevision(2)?.events;
    expect(
      published?.flatMap((e) => (e.kind === "Asset.Bind" ? [e.binding.owner] : [])).sort(),
    ).toEqual([copy, reader].sort());
    expect(journal.commandReceipts(undefined, 3)).toHaveLength(2);

    const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
    const roles = await restoreFurnishing(
      cold,
      {
        ...operations,
        propose() {
          throw Error("Cold continuation must not plan");
        },
      },
      signal,
      edition,
    );
    expect(roles).toHaveLength(4);
    for (const { owner } of roles) expect(cold.read().asset(owner)).toEqual(current.asset(owner));
    const { world, timeline, catalog, revision } = cold.head();
    expect(
      await host.handle(
        cold,
        {
          schemaVersion: 1,
          op: "World.Query",
          world,
          timeline,
          catalog,
          revision,
          selector: { kind: "members", owner: copy, relation: p.assigned, direction: "out" },
        },
        signal,
      ),
    ).toMatchObject({
      kind: "Query",
      entities: [{ id: reader }],
      completeness: { kind: "closed" },
    });

    // Replay the exact prefix with an explicit tall seat. The short sibling is
    // not authorized here. A retry fence is not a published event or receipt.
    const pinned = WorldJournal.recover(genesis, structuredClone(saved));
    const before = pinned.read();
    fresh.length = 0;
    expect(await host.handle(pinned, east(base, settleType), signal)).toEqual({
      kind: "Unresolved",
      reason: "RejectedAssignment",
    });
    expect(fresh.find((r) => r.provider === settleProvider)?.height).toBeGreaterThan(1);
    expect(fresh.some((r) => r.provider === chair)).toBe(false);
    expect(pinned.read()).toBe(before);
    expect(pinned.head()).toEqual(saved.head);
    expect(pinned.batches(undefined, 3)).toEqual(saved.batches);
    expect(pinned.commandReceipts(undefined, 3)).toEqual(saved.receipts);
    complete = true;
  } finally {
    pool.dispose();
    telemetry.finish(parent, complete ? "ok" : "error");
    await telemetry.shutdown();
  }
});
