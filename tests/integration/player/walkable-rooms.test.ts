import { expect, it } from "vitest";
import { parseDurableId } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import {
  exportGenerationPreset,
  readGenerationPreset,
} from "@scenurgy/world-host/generation-presets";
import { restoreSite, siteLayoutCapability } from "@scenurgy/settlement-pack/specialists";
import { siteFlights } from "@scenurgy/settlement-pack";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import {
  loadWalkableRooms,
  walkableRoomsCatalog,
} from "../../../apps/client/composition/site/walkable-rooms.edition";
import {
  authoringTools,
  playerCapabilities,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { examples } from "../../../apps/client/player/examples/catalog";
import {
  materializeSite,
  planSite,
  siteOutputBytes,
  installedBlockStreets,
} from "../../../apps/client/compute/site";
import { transport } from "../assets/site-transport";
import { walkRooms } from "../settlement/room-walk";

it("opens an editable graph from the ordinary tools and keeps the same resident stair receipt through a cold Worker", async () => {
  const example = examples.find((e) => e.id === "turning-courts");
  if (!example) throw Error("Missing portable example");
  const preset = readGenerationPreset(example.source);
  expect(preset.lock).toBe(walkableRoomsCatalog);
  const suffix = "cbeb4b31-2236-4281-900e-c56ea4107916";
  const context = allocatePlayerDraft(preset.seed, suffix);
  const tools = authoringTools(site);
  expect(tools?.[0]).toEqual({ label: "Standard", capability: site });
  const tool = tools?.find((t) => t.label === "Walkable interiors");
  if (!tool) throw Error("No walkable interior author");
  expect(playerCapabilities.filter((c) => c.id === "site")).toEqual([site]);
  const { capability, genesis } = await resolvePlayerCatalog(preset.lock, context);
  expect(capability === tool.capability).toBe(true);
  const { metadata, authority } = await capability.admission(context);
  expect(metadata.packPin("rooms")?.version).toMatch(/^1\.9\.0-/u);
  expect((await site.genesis(context)).catalog).not.toBe(preset.lock);
  const rebound = await preset.rebind(metadata, authority, parseDurableId("site:generate", ""));
  const review = await capability.review(context, rebound.command);
  await expect(site.review(context, rebound.command)).rejects.toThrow();
  const linked = await capability.editFields?.link?.(review);
  if (!linked) throw Error("Graph detached from the spatial sketch");
  const rebuilt = await linked.author(preset.seed, suffix, linked.fields);
  expect(rebuilt.hash).toBe(review.hash);
  expect(JSON.parse(await exportGenerationPreset(rebuilt.command, metadata, authority))).toEqual(
    JSON.parse(example.source),
  );
  const kit = await siteForLock(walkableRoomsCatalog);
  const world = new WorldJournal(genesis),
    telemetry = new Telemetry("test.rooms", false),
    span = telemetry.start("rooms.tool"),
    trace = telemetry.inject(span),
    signal = new AbortController().signal;
  const initial = transport(telemetry);
  try {
    const layout = new InstalledLayoutRegistry([
      siteLayoutCapability(kit, (request, stop, options) =>
        planSite(
          initial.pool,
          request,
          telemetry,
          trace,
          stop,
          options,
          genesis.catalog,
          installedBlockStreets(kit, kit.metadata.lock) ? kit : undefined,
        ),
      ),
    ]);
    const result = await layout.handle(world, rebuilt.command, signal);
    expect(result, JSON.stringify(result).slice(0, 320)).toMatchObject({
      kind: "Committed",
      outcome: { hash: review.hash },
    });
  } finally {
    initial.pool.dispose();
  }
  const saved = structuredClone(world.captureRootCheckpoint());
  const reopened = await resolvePlayerCatalog(world.head().catalog, context);
  expect(reopened.capability === capability).toBe(true);
  const cold = WorldJournal.recover(reopened.genesis, saved).fork(
    parseDurableId("test:continuation", ""),
  );
  const independent = await loadWalkableRooms();
  expect(independent).not.toBe(kit);
  expect(independent.metadata.lock).toBe(cold.head().catalog);
  const worker = transport(telemetry);
  try {
    const { plan, request, readback } = await restoreSite(cold, undefined, independent, undefined, {
      signal,
      detail: "near",
      maxBytes: siteOutputBytes,
    });
    const host = plan.placed.find((p) => p.id === "courts");
    if (!host?.topology) throw Error("No retained graph");
    expect(host.topology.selection?.edges).toEqual(["cj", "fk"]);
    expect(plan.placed.find((p) => p.id === "books")?.bay?.owner).toBe(host.id);
    const mesh = await materializeSite(
      worker.pool,
      request,
      plan,
      telemetry,
      trace,
      signal,
      "near",
      cold.head().catalog,
      undefined,
      readback,
    );
    expect(worker.detached()).toBe(true);
    expect(siteFlights(mesh, plan)?.flights).toMatchObject([{ owner: host.id, count: 31 }]);
    expect(await walkRooms(plan, mesh, host)).toBeGreaterThan(2200);
  } finally {
    worker.pool.dispose();
    span.end();
  }
}, 60000);
