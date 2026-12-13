import { assert, expect, it } from "vitest";
import { parseDurableId, canonicalJson } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import {
  readGenerationPreset,
  exportGenerationPreset,
} from "@scenurgy/world-host/generation-presets";
import { sitePose, siteFlights, type SiteSketch } from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import {
  loadSampledRooms,
  sampledRoomsCatalog,
} from "../../../apps/client/composition/site/sampled-rooms.edition";
import { walkableRoomsCatalog } from "../../../apps/client/composition/site/walkable-rooms.edition";
import {
  authoringTools,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";
import { site } from "../../../apps/client/player/capabilities/site.player";
import {
  materializeSite,
  siteOutputBytes,
  planSite,
  installedBlockStreets,
} from "../../../apps/client/compute/site";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { transport } from "../assets/site-transport";
import { walkRooms } from "../settlement/room-walk";
import { continueSaved } from "../spatial/signed-companion-continue";
import forest from "../../../apps/client/player/examples/forest-wing.json?raw";
import decks from "../../../apps/client/player/examples/three-decks.json?raw";
import original from "../../../apps/client/player/examples/turning-courts.json?raw";

// Same immutable namespace and loader as the production preset importer.
// The attached packet supplies neither a module nor a preferred writer.
const suffix = "eaf6c2ea-e943-4f69-a207-794c3147534b";
const signal = new AbortController().signal;
it.each([
  { source: forest, graph: false },
  { source: decks, graph: true },
])(
  "imports, edits and cold-continues the same registered rooms lock (graph: $graph)",
  async ({ source, graph }) => {
    const preset = readGenerationPreset(source);
    expect(preset.lock).toBe(sampledRoomsCatalog);
    const context = allocatePlayerDraft(preset.seed, suffix);
    const recipient = await resolvePlayerCatalog(preset.lock, context);
    const { capability, genesis } = recipient;
    const old = readGenerationPreset(original);
    expect(old.lock).toBe(walkableRoomsCatalog);
    const prior = await resolvePlayerCatalog(old.lock, context);
    expect(prior.capability).toBe(
      authoringTools(site)?.find((t) => t.label === "Walkable interiors")?.capability,
    );
    expect(authoringTools(capability)).toBeUndefined();
    const { metadata, authority } = await capability.admission(context);
    expect(metadata.packPin("rooms")?.version).toMatch(/^1\.11\.0-/u);
    expect((await prior.capability.admission(context)).metadata.packPin("rooms")?.version).toMatch(
      /^1\.9\.0-/u,
    );
    const rebound = await preset.rebind(
      metadata,
      authority,
      parseDurableId("player:generate-" + suffix, ""),
    );
    const reviewed = await capability.review(context, rebound.command);
    assert(reviewed.ir);
    await expect(prior.capability.review(context, rebound.command)).rejects.toThrow();
    await expect(site.review(context, rebound.command)).rejects.toThrow();

    // A pure sketch has no detached requirements. The graph's two named
    // directed shapes must be reattached by the original linked compiler.
    const basic = await capability.editFields?.recover(reviewed);
    const link = await capability.editFields?.link?.(reviewed);
    if (graph) expect(link?.descriptors.length).toBeGreaterThanOrEqual(2);
    expect(!!basic).toBe(!graph);
    expect(!!link).toBe(graph);
    const fields = basic ?? link?.fields,
      author = link ?? capability;
    assert(fields);
    const rebuilt = await author.author(preset.seed, suffix, fields);
    // The file importer gives each command a fresh player identity. The
    // sketch author owns its own idempotency key. Compare admitted hashes
    // under one key, and compare portable bytes without either key.
    const restoredKey = canonicalJson({
      ...(JSON.parse(rebuilt.command) as Record<string, unknown>),
      commandId: reviewed.ir.commandId,
    });
    expect((await capability.review(context, restoredKey)).hash).toBe(reviewed.hash);
    const exported = JSON.parse(
      await exportGenerationPreset(rebuilt.command, metadata, authority),
    ) as unknown;
    expect(exported).toEqual(JSON.parse(source));
    const sketch = JSON.parse(fields.get("sketch") ?? "null") as SiteSketch;
    const edited = new Map(fields);
    edited.set(
      "sketch",
      canonicalJson({ ...sketch, style: { ...sketch.style, hue: sketch.style.hue + 3 } }),
    );
    const changed = await author.author(preset.seed, suffix, edited);
    expect(changed.hash).not.toBe(rebuilt.hash);
    const changedPreset = JSON.parse(
      await exportGenerationPreset(changed.command, metadata, authority),
    ) as unknown;
    const expected = JSON.parse(source) as {
      intent: { constraints: { op: string; args: unknown[] }[] };
    };
    const palette = expected.intent.constraints.find((r) => r.op === "site:palette");
    assert(palette);
    palette.args[2] = sketch.style.hue + 3;
    expect(changedPreset).toEqual(expected);
    expect((await author.author(preset.seed, suffix, fields)).hash).toBe(rebuilt.hash);

    const world = new WorldJournal(genesis),
      host = await installedWorldGeneration();
    // The unedited survey exercises Generate from JSON. The room graph
    // exercises Generate world after an edit in the restored sketch.
    const committed = graph ? changed : reviewed;
    const result = await host.handle(world, committed.command, signal);
    expect(result, canonicalJson(result).slice(0, 320)).toMatchObject({
      kind: "Committed",
      outcome: { hash: committed.hash },
    });
    const saved = await continueSaved(world.captureRootCheckpoint());
    expect(saved.capability).toBe(capability);
    const cold = saved.journal;
    expect(cold.head().parent?.revision).toBe(1);
    const kit = await loadSampledRooms();
    expect(kit).not.toBe(await siteForLock(preset.lock));
    expect(kit.metadata.lock).toBe(cold.head().catalog);
    const telemetry = new Telemetry("test.rooms.imported", false),
      span = telemetry.start("rooms.continue"),
      trace = telemetry.inject(span);
    const worker = transport(telemetry);
    try {
      const { plan, request, readback } = await restoreSite(cold, undefined, kit, undefined, {
        signal,
        detail: "near",
        maxBytes: siteOutputBytes,
      });
      // Re-run the app's planning transfer, independently of the aggregate
      // writer. It must admit exactly the cold placement, including any
      // optional phase marker, without borrowing an active/default reader.
      const browserKit = await siteForLock(preset.lock);
      const proposed = await planSite(
        worker.pool,
        request,
        telemetry,
        trace,
        signal,
        undefined,
        preset.lock,
        installedBlockStreets(browserKit, preset.lock) ? browserKit : undefined,
      );
      assert(proposed.kind === "Witness");
      expect(canonicalJson(proposed.plan)).toBe(canonicalJson(plan));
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
      const chair = plan.placed.find((p) => p.id === "seat");
      assert(chair);
      if (graph) {
        const hall = plan.placed.find((p) => p.id === "hall");
        assert(hall?.topology);
        expect(hall.floors).toBe(3);
        expect(plan.style.hue).toBe(sketch.style.hue + 3);
        expect(hall.topology.selection?.edges).toEqual(["path11", "path7"]);
        expect(siteFlights(mesh, plan)?.flights).toMatchObject([
          { owner: hall.id, count: 31 },
          { owner: hall.id, count: 31 },
        ]);
        const ticks = await walkRooms(plan, mesh, hall);
        expect(ticks).toBeGreaterThan(1800);
        return;
      }
      expect(plan.placed).toHaveLength(5);
      expect(plan.cellSize).toBe(5.3);
      expect(plan.placed.find((p) => p.id === "gate")).toMatchObject({ at: [6, 14], turn: 1 });
      const wing = plan.placed.find((p) => p.id === "stop");
      assert(wing);
      expect(chair.bay?.owner).toBe(wing.id);
      expect(chair.interiorInset).toBe(true);
      expect(chair.joint).toBeUndefined();
      const body = sitePose(chair, plan.cellSize);
      const surfaces = await readSiteSurfaces(mesh, plan, signal);
      assert(surfaces);
      const near = surfaces.contacts.find((c) => c.owner === chair.id);
      assert(near);
      let y = Infinity;
      for (let i = 1; i < near.positions.length; i += 3) y = Math.min(y, Number(near.positions[i]));
      const corner = (plan.cellSize * plan.size) / 2;

      const at = (height: number) =>
        surfaces.inspect([body.x - corner, y + height, body.z - corner], [0, -1, 0], height + 0.1);
      expect(at(1.3)).toMatchObject({ owner: chair.id });
      expect(at(0.12)).toMatchObject({ owner: wing.id, part: "cell.core.floor.deck" });
    } finally {
      worker.pool.dispose();
      span.end();
    }
  },
  60000,
);
