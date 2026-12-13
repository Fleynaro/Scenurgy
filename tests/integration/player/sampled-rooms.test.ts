import { assert, expect, it } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import { rebindPlayerPreset } from "../../../apps/client/player/preset-files";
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
import {
  loadResidentRooms,
  residentRoomsCatalog,
} from "../../../apps/client/composition/site/resident-rooms.edition";
import {
  rockLedgeCatalog,
  loadRockLedge,
} from "../../../apps/client/composition/site/rock-ledge.edition";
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
import { walkRooms, tourRooms } from "../settlement/room-walk";
import { continueSaved } from "../spatial/signed-companion-continue";
import forest from "../../../apps/client/player/examples/forest-wing.json?raw";
import decks from "../../../apps/client/player/examples/three-decks.json?raw";
import ridge from "../../../apps/client/player/examples/ridge-courts.json?raw";
import ledge from "../../../apps/client/player/examples/rock-ledge.json?raw";
import original from "../../../apps/client/player/examples/turning-courts.json?raw";

// Same immutable namespace and loader as the production preset importer.
// The attached packet supplies neither a module nor a preferred writer.
const signal = new AbortController().signal;
it.each([
  { source: forest, graph: false, pair: false, rock: false },
  { source: decks, graph: true, pair: false, rock: false },
  { source: ridge, graph: true, pair: true, rock: false },
  { source: ledge, graph: true, pair: true, rock: true },
])(
  "imports, edits and cold-continues rooms (graph: $graph, paired: $pair, rock: $rock)",
  async ({ source, graph, pair, rock }) => {
    const preset = readGenerationPreset(source);
    expect(preset.lock).toBe(
      rock ? rockLedgeCatalog : pair ? residentRoomsCatalog : sampledRoomsCatalog,
    );
    const { request: context, capability } = await rebindPlayerPreset(source);
    const suffix = context.identity.world.slice("player:world-".length);
    const recipient = await resolvePlayerCatalog(preset.lock, context);
    expect(recipient.capability).toBe(capability);
    const { genesis } = recipient;
    const old = readGenerationPreset(original);
    expect(old.lock).toBe(walkableRoomsCatalog);
    const prior = await resolvePlayerCatalog(old.lock, context);
    expect(prior.capability).toBe(
      authoringTools(site)?.find((t) => t.label === "Walkable interiors")?.capability,
    );
    expect(authoringTools(capability)).toBeUndefined();
    const { metadata, authority } = await capability.admission(context);
    expect(metadata.packPin("rooms")?.version).toMatch(
      rock ? /^1\.16\.0-/u : pair ? /^1\.12\.0-/u : /^1\.11\.0-/u,
    );
    expect((await prior.capability.admission(context)).metadata.packPin("rooms")?.version).toMatch(
      /^1\.9\.0-/u,
    );
    if (rock) {
      expect(metadata.packPin("hollow")?.version).toMatch(/^1\.2\.0-8-[a-f0-9]{64}$/u);
      const former = await resolvePlayerCatalog(residentRoomsCatalog, context);
      await expect(former.capability.review(context, context.command)).rejects.toThrow();
    }
    if (pair) {
      expect(metadata.packPin("habitat")?.version).toMatch(/^1\.14\.0-/u);
      const sampled = await resolvePlayerCatalog(sampledRoomsCatalog, context);
      await expect(sampled.capability.review(context, context.command)).rejects.toThrow();
    }
    const reviewed = await capability.review(context, context.command);
    assert(reviewed.ir);
    await expect(prior.capability.review(context, context.command)).rejects.toThrow();
    await expect(site.review(context, context.command)).rejects.toThrow();

    // A pure sketch has no detached requirements. All additional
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
    // Import directly except for Three decks, whose modified palette is
    // committed. Every file was independently edited and re-exported above.
    const committed = graph && !pair ? changed : reviewed;
    const result = await host.handle(world, committed.command, signal);
    expect(result, canonicalJson(result).slice(0, 320)).toMatchObject({
      kind: "Committed",
      outcome: { hash: committed.hash },
    });
    const saved = await continueSaved(world.captureRootCheckpoint());
    expect(saved.capability).toBe(capability);
    const cold = saved.journal;
    expect(cold.head().parent?.revision).toBe(1);
    const kit = rock
      ? await loadRockLedge()
      : pair
        ? await loadResidentRooms()
        : await loadSampledRooms();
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
      if (rock) {
        const tower = plan.placed.find((p) => p.id === "tower"),
          shelf = plan.placed.find((p) => p.id === "annex");
        assert(tower && shelf);
        expect(tower).toMatchObject({
          at: [15, 16],
          form: "rooms:Relay",
          topology: { selection: { operation: "rooms:upperExit", edges: ["cd"] } },
        });
        expect(shelf).toMatchObject({ at: [17, 4], form: "hollow:RockLedge" });
        const moves = await walkRooms(plan, mesh, tower, [50 / 512, 46 / 512], {
          owner: shelf.id,
          part: "rock.walk.end",
          passage: "rock.walk.lip",
          tileCentre: true,
        });
        expect(moves).toBeGreaterThan(1200);
        if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
          console.info("Rock ledge walked", moves);
        return;
      }
      const chair = plan.placed.find((p) => p.id === "seat");
      assert(chair);
      if (pair) {
        const hub = plan.placed.find((p) => p.id === "hub"),
          annex = plan.placed.find((p) => p.id === "annex");
        assert(hub && annex);
        expect(hub).toMatchObject({
          at: [11, 12],
          turn: 1,
          floors: 2,
          form: "rooms:Swept",
          style: { period: 0.79 },
        });
        expect(annex).toMatchObject({
          at: [33, 27],
          turn: 2,
          floors: 2,
          form: "rooms:Circulation",
          style: { period: 0.16 },
        });
        expect(hub.topology?.selection?.edges).toEqual(["edge5", "edge6"]);
        expect(annex.topology?.selection).toBeUndefined();
        expect(chair.bay?.owner).toBe(hub.id);
        expect(plan.placed.find((p) => p.id === "desk")?.bay?.owner).toBe(hub.id);
        expect(plan.placed.find((p) => p.id === "goods")?.bay?.owner).toBe(annex.id);
        expect(plan.style.hue).toBe(sketch.style.hue);
        const flights = siteFlights(mesh, plan)?.flights;
        assert(flights);
        expect(flights).toHaveLength(2);
        expect(flights.find((f) => f.owner === hub.id)).toMatchObject({
          count: 31,
          axis: "x",
          direction: -1,
        });
        expect(flights.find((f) => f.owner === annex.id)).toMatchObject({
          count: 31,
          axis: "z",
          direction: 1,
        });

        // A hard paint mark is not a visible outcrop by itself. Cast a
        // vertical ray from open sky at an actual rock face centroid.
        const at = plan.tiles[20 * plan.size + 24];
        expect(at).toMatchObject({ rock: 0.96, water: false, road: false });
        expect(at?.y).toBeCloseTo(1.7 * 0.95, 5);
        const surfaces = await readSiteSurfaces(mesh, plan, signal);
        assert(surfaces);
        const rock = "outcrop:24:20:boulder";
        const exposed = mesh.batches.some((batch) =>
          batch.parts.some((p) => {
            if (p.part !== rock) return false;
            for (let f = p.firstFace; f < p.firstFace + p.faceCount; f++) {
              const centre = (axis: number) => {
                let s = 0;
                for (let j = 0; j < 3; j++)
                  s += Number(batch.positions[3 * Number(batch.indices[f * 3 + j]) + axis]);
                return s / 3;
              };
              if (surfaces.inspect([centre(0), 12, centre(2)], [0, -1, 0], 15)?.part === rock)
                return true;
            }
            return false;
          }),
        );
        expect(exposed).toBe(true);
        const trip = await tourRooms(plan, mesh, hub, annex);
        expect(trip.first.blocked).toBe(2);
        expect(trip.second.blocked).toBe(0);
        expect(trip.stations).toBeGreaterThan(10);
        if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
          console.info("Ridge courts", JSON.stringify({ trip, exposed }));
        return;
      }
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
