import { expect, it } from "vitest";
import { canonicalHash, canonicalJson } from "@scenurgy/contracts";
import { buildSiteGeometry } from "@scenurgy/settlement-pack";
import { planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { installSiteProviders, restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { districtWorldPacks, runDistrictWorld } from "./district-combined-world";

it("reopens a measured storey refusal inside the combined World without changing the signed lot", async () => {
  const active = await runDistrictWorld(88032, [2, 3]);
  expect(active.result, canonicalJson(active.result)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  expect([...new Set(active.trials)]).toEqual([3, 2]);
  const control = await runDistrictWorld(88032, [2, 2]);
  expect(control.result, canonicalJson(control.result)).toMatchObject({ kind: "Committed" });
  const original = await restoreSite(control.journal, undefined, control.kit);
  const snapshot = active.journal.captureRootCheckpoint();
  expect(snapshot.batches).toHaveLength(1);
  expect(snapshot.receipts).toHaveLength(1);
  const cold = WorldJournal.recover(active.genesis, structuredClone(snapshot));
  const independent = await installSiteProviders(districtWorldPacks([]).reverse());
  const published = await restoreSite(cold, undefined, independent);
  expect(independent.metadata.lock).toBe(active.kit.metadata.lock);
  expect(published.request.frontages?.[0]?.floors).toEqual([2, 3]);
  expect(published.plan.districts).toEqual(original.plan.districts);
  expect(published.plan.districts).toMatchObject([
    {
      item: { at: [39, 28], turn: 0, floors: 2, form: "cooperage:workshop" },
      front: [39, 29],
      port: "road:36:29:1:0",
    },
  ]);
  const terrain = published.plan.tiles.map(({ y }) => y);
  expect(Math.max(...terrain) - Math.min(...terrain)).toBeGreaterThan(0.5);
  const field = planSiteFrontier(published.request, published.plan, independent.stock, independent);
  if (field.kind !== "Planned") throw Error(field.detail);
  expect(field.sample(39, 29)).toMatchObject({ road: true, port: "road:36:29:1:0" });
  expect(published.plan.placed.filter((p) => p.bay?.owner === "hall")).toHaveLength(3);
  for (const detail of ["near", "far"] as const) {
    const mesh = buildSiteGeometry(
      published.plan,
      detail,
      0,
      published.plan.size,
      undefined,
      independent.stock,
    );
    const parts = mesh.batches.flatMap(({ parts }) => parts);
    for (const owner of ["hall", "desk", "seat", "case"])
      expect(parts.some((span) => span.owner === owner && span.faceCount > 0)).toBe(true);
  }
  expect(cold.captureRootCheckpoint()).toEqual(snapshot);
}, 20000);

it("keeps the previous successful draw byte-exact after cold replay", async () => {
  const original = await runDistrictWorld(88031, [2, 3]);
  expect(original.result, canonicalJson(original.result)).toMatchObject({ kind: "Committed" });
  expect([...new Set(original.trials)]).toEqual([2]);
  const accepted = await restoreSite(original.journal, undefined, original.kit);
  expect(accepted.plan.districts).toMatchObject([
    { item: { at: [39, 28], turn: 1, floors: 2, form: "cooperage:workshop" }, front: [40, 28] },
  ]);
  const archive = original.journal.captureRootCheckpoint();
  expect(await canonicalHash(archive)).toBe(
    "d088699802d011c1b00a2de21355123afe2c582b4c42d74a40bf0dbdba42270e",
  );
  const reader = WorldJournal.recover(original.genesis, structuredClone(archive));
  expect(reader.captureRootCheckpoint()).toEqual(archive);
  expect((await restoreSite(reader, undefined, original.kit)).plan).toEqual(accepted.plan);
}, 15000);

it("never relaxes an exact tall building pin or publishes a prefix", async () => {
  const pinned = await runDistrictWorld(88032, [3, 3]);
  expect(pinned.result).toMatchObject({ kind: "Unresolved" });
  expect([...new Set(pinned.trials)]).toEqual([3]);
  expect(pinned.journal.head()).toBe(pinned.before.head);
  expect(pinned.journal.read()).toBe(pinned.before.view);
  expect(pinned.journal.batches(undefined, 2)).toEqual([]);
  expect(pinned.journal.commandReceipts(undefined, 2)).toEqual([]);
}, 25000);
