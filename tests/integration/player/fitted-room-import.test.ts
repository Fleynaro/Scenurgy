import { assert, expect, it } from "vitest";
import { canonicalJson, type GenerationDraft } from "@scenurgy/contracts";
import { siteFlights, siteRangeBehavior, type SiteGeometry } from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { exportGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { openRequirementEditor } from "@scenurgy/world-host/requirement-editor";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { fittedContactCatalog } from "../../../apps/client/composition/site/fitted-contact.edition";
import { materializeSite, siteOutputBytes } from "../../../apps/client/compute/site";
import {
  authoringTools,
  playerCapabilities,
} from "../../../apps/client/player/capabilities/registry";
import { site } from "../../../apps/client/player/capabilities/site.player";
import input from "../../../apps/client/player/examples/fitted-room-contacts.json?raw";
import { rebindPlayerPreset } from "../../../apps/client/player/preset-files";
import { transport } from "../assets/site-transport";
import { front, route } from "../settlement/site-footpath";
import { continueSaved } from "../spatial/signed-companion-continue";

const standardLock = "2a0a9be7a65192904d6b8eaeeb7a7ccf7be2ca7c10e219dba84d69182d9b1110";
const rooms = [
  { id: "ground", form: "furnish:LinenChest", socket: "1.left.1", surface: "w0.f0.slab.stone" },
  { id: "upper", form: "props:Hamper", socket: "2.left.1", surface: "w0.f1.slab.floor" },
] as const;
const stop = new AbortController().signal;

/** @param mesh - Independently verified worker delivery, after Continue.
 * @param owner - The placed role whose real faces are being measured.
 * @param name - If present, match only the named supporting slab.
 * @returns The minimum and maximum of actual opaque solid vertices. */
function heights(mesh: SiteGeometry, owner: string, name?: string) {
  let low = Infinity,
    high = -Infinity;
  for (const batch of mesh.batches)
    for (const part of batch.parts) {
      if (part.owner !== owner || (name !== undefined && part.part !== name)) continue;
      const { solid, opaque } = siteRangeBehavior(batch, part);
      if (!solid || !opaque) continue;
      for (let i = part.firstFace * 3; i < (part.firstFace + part.faceCount) * 3; i++) {
        const y = Number(batch.positions[3 * Number(batch.indices[i]) + 1]);
        low = Math.min(low, y);
        high = Math.max(high, y);
      }
    }
  assert(Number.isFinite(low) && Number.isFinite(high), owner + "/" + (name ?? "body"));
  return { low, high };
}

it("imports the fitted rooms, keeps both hard sockets while editing, and cold-reads actual furnishings at both heights", async () => {
  const standard = await bundledSite();
  expect(standard.metadata.lock).toBe(standardLock);
  expect(await siteForLock(standardLock)).toBe(standard);

  const { capability, request } = await rebindPlayerPreset(input);
  expect(playerCapabilities).not.toContain(capability);
  expect(authoringTools(capability)).toBeUndefined();
  await expect(site.review(request, request.command)).rejects.toThrow();

  const reviewed = await capability.review(request, request.command);
  const linked = await capability.editFields?.link?.(reviewed);
  assert(linked);
  expect(await capability.editFields?.recover(reviewed)).toBeUndefined();
  expect(linked.descriptors.map((d) => d.name)).toEqual([
    "room.ground · built:inUnit",
    "room.upper · built:inUnit",
  ]);
  const edited = await linked.author(
    reviewed.seed,
    "ae4cc8c9-d8c3-4d2a-9c08-17a8d16f35d1",
    linked.fields,
  );
  const { metadata, authority } = await capability.admission(edited);
  expect(metadata.lock).toBe(fittedContactCatalog);
  const exported: unknown = JSON.parse(
    await exportGenerationPreset(edited.command, metadata, authority),
  );
  expect(exported).toEqual(JSON.parse(input));
  const wire = exported as {
    readonly intent: Pick<GenerationDraft, "constraints" | "expectedRevision">;
  };
  expect(wire.intent.expectedRevision).toBe(0);
  expect(wire.intent.constraints.filter((c) => c.op === "built:inUnit")).toEqual(
    rooms.map(({ id, socket }) => ({
      id: "room." + id,
      op: "built:inUnit",
      args: [{ ref: "host" }, { ref: id }, socket],
      strength: "hard",
    })),
  );

  const root = await capability.genesis(edited);
  const world = new WorldJournal(root);
  const result = await (await installedWorldGeneration()).handle(world, edited.command, stop);
  assert(result.kind === "Committed", canonicalJson(result));
  expect(result.outcome.hash).toBe(edited.hash);
  const saved = world.captureRootCheckpoint();
  expect(saved.batches).toHaveLength(1);
  expect(saved.receipts).toHaveLength(1);

  // Only the browser's bookmark storage boundary is substituted. Continue
  // resolves the exact shipped Player capability and replays the real batch.
  const { journal: cold, capability: reader } = await continueSaved(saved);
  expect(reader).toBe(capability);
  expect(cold.head()).toMatchObject({ catalog: fittedContactCatalog, parent: { revision: 1 } });
  const kit = await siteForLock(fittedContactCatalog);
  expect(kit.metadata.packPin("relational-source")?.version).toMatch(/^1\.2\.0-/u);
  const { host, "visitor-clock": clockId, ground, upper } = result.outcome.bindings;
  assert(host && clockId && ground && upper);
  for (const owner of [host, clockId, ground, upper]) {
    assert(world.read().asset(owner), owner);
    expect(cold.read().asset(owner)).toEqual(world.read().asset(owner));
  }
  const coldBefore = cold.snapshot();
  const telemetry = new Telemetry("test.fitted-room-import", false);
  const span = telemetry.start("fitted-rooms.continue");
  const worker = transport(telemetry);
  try {
    for (const detail of ["near", "far"] as const) {
      const {
        plan,
        request: admitted,
        readback,
        edges,
      } = await restoreSite(cold, undefined, kit, undefined, {
        detail,
        maxBytes: siteOutputBytes,
        signal: stop,
      });
      assert(readback);
      expect(edges).toEqual(
        [ground, upper].map((to) => ({ from: host, to, relation: "site:servedBy" })),
      );
      const building = plan.placed.find((p) => p.id === "host");
      const clock = plan.placed.find((p) => p.id === "visitor-clock");
      assert(building && clock);
      expect(building).toMatchObject({
        at: [21, 17],
        turn: 0,
        floors: 2,
        form: "built:CommonApartments",
      });
      expect(clock).toMatchObject({ at: [17, 36], turn: 2, form: "civic-fixtures:Clock" });
      const path = route(plan, front(clock), front(building));
      expect(path.length).toBeGreaterThan(6);
      expect(
        path.every(([x, z]) => {
          const tile = plan.tiles[x + z * plan.size];
          return tile?.road && !tile.water && !tile.bridge;
        }),
      ).toBe(true);

      const mesh = await materializeSite(
        worker.pool,
        admitted,
        plan,
        telemetry,
        telemetry.inject(span),
        stop,
        detail,
        fittedContactCatalog,
        undefined,
        readback,
      );
      const flight = siteFlights(mesh, plan)?.flights[0];
      assert(flight);
      expect(flight).toMatchObject({ owner: building.id, count: 18 });
      const soles: number[] = [];
      for (const { id, form, socket, surface } of rooms) {
        const piece = plan.placed.find((p) => p.id === id);
        expect(piece).toMatchObject({
          at: [16, 13],
          form,
          socket: { owner: building.id, name: socket },
        });
        const body = heights(mesh, id);
        const slab = heights(mesh, building.id, surface);
        expect(body.low).toBeCloseTo(slab.high, 5);
        expect(body.high - body.low).toBeGreaterThan(0.2);
        soles.push(body.low);
      }
      expect(Number(soles[1]) - Number(soles[0])).toBeCloseTo(flight.rise * flight.count, 5);
      expect(heights(mesh, clock.id).high).toBeGreaterThan(clock.y + 1);
    }
    expect(worker.packets.length).toBeGreaterThanOrEqual(2);
    expect(worker.detached()).toBe(true);
    expect(cold.snapshot()).toEqual(coldBefore);
    expect(world.captureRootCheckpoint()).toEqual(saved);
    expect((await bundledSite()).metadata.lock).toBe(standardLock);
  } finally {
    worker.pool.dispose();
    span.end();
    await telemetry.shutdown();
  }
}, 30_000);

it("refuses the same import with an explicit five-cell near pin and does not accept a foreign catalog", async () => {
  await expect(
    rebindPlayerPreset(input.replace(fittedContactCatalog, "f".repeat(64))),
  ).rejects.toThrow("Saved World catalog unavailable or ambiguous");
  const { capability, request } = await rebindPlayerPreset(input);
  const { metadata, authority } = await capability.admission(request);
  const editor = await openRequirementEditor(request.command, metadata, authority);
  const exactNear = await editor.apply({
    id: "hard-near",
    op: "site:near",
    args: ['{"ref":"host"}', '{"ref":"upper"}', "5"],
    priority: { strength: "hard" },
  });
  const rejected = await rebindPlayerPreset(
    await exportGenerationPreset(exactNear.command, metadata, authority),
  );
  const reviewed = await rejected.capability.review(rejected.request, rejected.request.command);
  const world = new WorldJournal(await rejected.capability.genesis(reviewed));
  const before = world.snapshot();
  const result = await (await installedWorldGeneration()).handle(world, reviewed.command, stop);
  expect(result, canonicalJson(result)).toEqual({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  expect(world.head()).toBe(before.head);
  expect(world.read()).toBe(before.view);
  expect(world.batches(undefined, 1)).toEqual([]);
  expect(world.commandReceipts(undefined, 1)).toEqual([]);
}, 18_000);
