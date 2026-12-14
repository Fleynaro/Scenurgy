import { assert, expect, it } from "vitest";
import {
  readGenerationPreset,
  exportGenerationPreset,
} from "@scenurgy/world-host/generation-presets";
import { WorldJournal } from "@scenurgy/world";
import { buildSiteGeometry, siteFlights } from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { siteOutputBytes } from "../../../apps/client/compute/site";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import {
  residentRoomsCatalog,
  loadResidentRooms,
} from "../../../apps/client/composition/site/resident-rooms.edition";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { rebindPlayerPreset } from "../../../apps/client/player/preset-files";
import source from "../../../apps/client/player/examples/west-gallery.json?raw";
import { continueSaved } from "../spatial/signed-companion-continue";
import { tourRooms } from "../settlement/room-walk";
import { westGalleryPlan, writeWestGalleryPlan } from "./west-gallery-plan";
import { emitWorldPreview, wantsWorldPreview } from "./world-preview-artifact";

it("reopens both linked graphs and walks the raised loop from the Player's own spawn", async () => {
  const signal = new AbortController().signal;
  const { seed, lock } = readGenerationPreset(source);
  expect(lock).toBe(residentRoomsCatalog);
  const { request: context, capability } = await rebindPlayerPreset(source);
  const suffix = context.identity.world.slice("player:world-".length);
  const { genesis } = await resolvePlayerCatalog(lock, context);
  const { metadata, authority } = await capability.admission(context);
  const reviewed = await capability.review(context, context.command);
  const linked = await capability.editFields?.link?.(reviewed);
  assert(linked);
  const rebound = await linked.author(seed, suffix, linked.fields);
  expect(JSON.parse(await exportGenerationPreset(rebound.command, metadata, authority))).toEqual(
    JSON.parse(source),
  );
  const journal = new WorldJournal(genesis),
    writer = await installedWorldGeneration();
  expect(await writer.handle(journal, reviewed.command, signal)).toMatchObject({
    kind: "Committed",
    outcome: { hash: reviewed.hash },
  });
  const saved = await continueSaved(journal.captureRootCheckpoint());
  expect(saved.capability).toBe(capability);
  const cold = saved.journal,
    before = cold.head(),
    kit = await loadResidentRooms();
  const detail = "near";
  const { request, plan, readback } = await restoreSite(cold, undefined, kit, undefined, {
    signal,
    detail,
    maxBytes: siteOutputBytes,
  });
  const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
  const receipt = readback?.open(request, plan, before.catalog, detail, signal);
  assert(receipt);
  receipt.accept(0, mesh);
  expect(receipt.finish(mesh)).toBeLessThan(siteOutputBytes);
  const main = plan.placed.find((p) => p.id === "hub"),
    start = plan.placed.find((p) => p.id === "annex");
  assert(main && start);
  expect(main.topology?.graph.nodes).toHaveLength(8);
  expect(start.topology?.graph.nodes).toHaveLength(5);
  for (const [id, owner] of [
    ["chair", main.id],
    ["table", main.id],
    ["goods", start.id],
  ])
    expect(plan.placed.find((p) => p.id === id)?.bay?.owner).toBe(owner);
  expect(siteFlights(mesh, plan)?.flights).toMatchObject([
    { count: 31, axis: "x", direction: 1, owner: main.id },
  ]);
  // No manual reset at either building: the Player must choose the signed
  // annex front. Check every furnished terminal and return to that same pose.
  const trip = await tourRooms(plan, mesh, start, main, "player");
  expect(trip).toMatchObject({ first: { blocked: 2 }, second: { blocked: 1 }, stations: 20 });
  expect(cold.head()).toBe(before);
  if (wantsWorldPreview("west-gallery"))
    await emitWorldPreview({
      id: "west-gallery",
      bytes: westGalleryPlan(mesh),
      input: source,
      lock: before.catalog,
      seed: String(before.seed),
    });
  if (process.env.SCENURGY_WRITE_GALLERY_PLAN === "1") await writeWestGalleryPlan(mesh);
  if (process.env.SCENURGY_REPORT_SETTLEMENT === "1") console.info("West gallery", trip);
}, 45000);
