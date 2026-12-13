import { surveyPigment } from "../settlement/survey-pigment";
import { assert, expect, it, vi } from "vitest";
import { Scene } from "@babylonjs/core/scene";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { canonicalJson, parseDurableId } from "@scenurgy/contracts";
import { allocatePlayerDraft, type GroundViewpoint } from "@scenurgy/player-sdk";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import {
  readGenerationPreset,
  exportGenerationPreset,
} from "@scenurgy/world-host/generation-presets";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { beddedSitePack, restoreSite } from "@scenurgy/settlement-pack/specialists";
import { planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { rootedHabitatCatalog } from "../../../apps/client/composition/site/rooted-habitat.edition";
import { densePageCatalog } from "../../../apps/client/composition/site/dense-page.edition";
import { sampledRoomsCatalog } from "../../../apps/client/composition/site/sampled-rooms.edition";
import {
  authoringTools,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { planSite } from "../../../apps/client/compute/site";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { readGroundViewpoint } from "../../../apps/client/world/checkpoint-slot";
import { continueSaved } from "../spatial/signed-companion-continue";
import { companionWorkerTransport } from "../settlement/companion-worker-transport";
import { blades, environment } from "../settlement/blade-read";
import { projection as surfaceIndex } from "../settlement/slope-evidence";
import { survey } from "../settlement/forest-work";
import { census } from "./nature-census";
import { flightEnvironment, projection, waitForFlight, windowState } from "./site-flight-observer";
import input from "../../../apps/client/player/examples/highland-brook.json?raw";

const nonce = "11ac6477-bd77-4d6c-a16e-c539e3068237";
const signal = new AbortController().signal;
const oldLock = "cd372fcd15f3507fa003e00941a9182e8e181c2a332bdb1129c95734311001fe";

/** An imported field is a request, not a saved world or a list of providers.
 * Its exact recipient must be available without adding another menu tool. */
async function publish() {
  const preset = readGenerationPreset(input);
  expect(preset.lock).toBe(rootedHabitatCatalog);
  const context = allocatePlayerDraft(preset.seed, nonce);
  const { capability, genesis } = await resolvePlayerCatalog(preset.lock, context);
  const { metadata, authority } = await capability.admission(context);
  expect(authoringTools(capability)).toBeUndefined();
  expect(metadata.packPin("habitat")?.version).toMatch(/^1\.14\.0-/u);
  expect((await bundledSite()).metadata.lock).not.toBe(preset.lock);
  const rebound = await preset.rebind(
    metadata,
    authority,
    parseDurableId("player:generate-" + nonce, ""),
  );
  const accepted = await capability.review(context, rebound.command);
  await expect(site.review(context, rebound.command)).rejects.toThrow();
  const fields = await capability.editFields?.recover(accepted);
  assert(fields);
  const sketch = JSON.parse(fields.get("sketch") ?? "null") as SiteSketch;
  const edit = await capability.author(preset.seed, nonce, fields);
  expect(JSON.parse(await exportGenerationPreset(edit.command, metadata, authority))).toEqual(
    JSON.parse(input),
  );
  const host = await installedWorldGeneration();
  const journal = new WorldJournal(genesis);
  const result = await host.handle(journal, accepted.command, signal);
  expect(result).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1, hash: accepted.hash },
  });
  return { sketch, journal, capability };
}

type Prior = Awaited<ReturnType<typeof survey>>;
type Visible = Awaited<ReturnType<typeof projection>>;

/** Compare actual ordered contact inputs, not just metadata, height samples
 * or an operator's claim that a grass material is non-solid. */
async function compare(current: Visible, old: Prior) {
  const { plan, original } = current;
  expect(plan).toEqual(old.plan);
  expect(plan.lakes).toHaveLength(1);
  expect(plan.rivers).toHaveLength(1);
  expect(plan.tiles[4 + 4 * plan.size]?.y).toBe(0.94 * 31.75);
  expect(plan.patches?.find((p) => p.id === "wood")?.cells).toHaveLength(61);
  expect(plan.patches?.find((p) => p.id === "scree")?.cells).toHaveLength(32);
  const plants = census(original, plan).stations;
  expect(plants.size).toBe(584);
  const surfaces = await readSiteSurfaces(original, plan, signal);
  assert(surfaces);
  expect(surfaces.contacts).toHaveLength(old.surfaces.contacts.length);
  const bytes = (v: Uint32Array | Float32Array | Uint16Array) =>
    Buffer.from(v.buffer, v.byteOffset, v.byteLength);
  for (const [index, source] of surfaces.contacts.entries()) {
    const prev = old.surfaces.contacts[index];
    assert(prev && prev.owner === source.owner);
    expect(bytes(source.positions).equals(bytes(prev.positions))).toBe(true);
    expect(bytes(source.indices).equals(bytes(prev.indices))).toBe(true);
  }
  const page = { mesh: original, offset: [0, 0] as const };
  const seated = blades(old.near.mesh, page, surfaceIndex([page], plan.cellSize)).filter(
    (r) => environment(plan, r.id) === "dry" && r.oldLow > 0.005,
  );
  expect(seated).toHaveLength(250);
  expect(seated.every((r) => r.changed && r.foot < 0 && r.after < 0)).toBe(true);
  return seated;
}

/** Activate only the real river border's resident window. Cold recovery
 * must rebuild it from an independent Worker, not the survey or old draws. */
async function fly(journal: WorldJournal, old: Prior, saved?: GroundViewpoint) {
  const t = new Telemetry("test.alpine", false);
  const stream = companionWorkerTransport(1, () => {});
  const physics = vi.spyOn(Scene.prototype, "enablePhysics");
  let current: Visible | undefined;
  try {
    current = await projection(journal, t, stream, saved);
    const { plan, kit, request, trace, extension, status, batches } = current;
    if (!saved) {
      const proposal = await planSite(
        { prepareAfterAdmission: stream.pool },
        request,
        t,
        trace,
        signal,
        undefined,
        rootedHabitatCatalog,
      );
      assert(proposal.kind === "Witness");
      expect(canonicalJson(proposal.plan)).toBe(canonicalJson(plan));
    }
    const seated = await compare(current, old);
    const field = planSiteFrontier(request, plan, kit.stock, kit);
    assert(field.kind === "Planned");
    const streamHead = field.ports.find((p) => p.kind === "river" && p.out[1] === -1);
    assert(streamHead);
    const metres = (v: number) => (v + 0.5 - plan.size / 2) * plan.cellSize;
    const entry = {
      position: [metres(streamHead.at[0]), 40, metres(1)] as const,
      yaw: Math.PI,
      pitch: -0.38,
    };
    const range = extension.expand(saved ? { position: [0, 10, 0], yaw: 0, pitch: 0 } : entry);
    try {
      if (saved) expect(range.resume).toEqual(entry);
      await waitForFlight(range, status);
      expect(status.dataset).toMatchObject({
        frontierBlocks: "25",
        frontierPeakRunning: "1",
        collisionReady: "true",
      });
      expect(Number(status.dataset.frontierJoined)).toBeGreaterThan(0);
      expect(Number(status.dataset.frontierWater)).toBeGreaterThan(0);
      const scene = physics.mock.contexts.at(-1);
      assert(scene instanceof Scene);
      const engine = scene.getPhysicsEngine();
      assert(engine instanceof PhysicsEngine);
      const [dx, dz] = extension.origin;
      const inspect = seated
        .filter((b) => Math.abs(b.x - dx) < 60 && Math.abs(b.z - dz) < 60)
        .slice(0, 8);
      expect(inspect).toHaveLength(8);
      let worst = 0;
      for (const b of inspect) {
        const hit = engine.raycast(
          new Vector3(b.x - dx, b.ground + 0.06, b.z - dz),
          new Vector3(b.x - dx, b.ground - 0.06, b.z - dz),
        );
        assert(hit.hasHit);
        worst = Math.max(
          worst,
          Math.abs(hit.hitPointWorld.y - b.ground) * Math.abs(hit.hitNormalWorld.y),
        );
      }
      expect(worst).toBeLessThan(0.004);
      const parts = new Set<string>();
      for (const [mesh, batch] of batches) {
        assert(
          mesh.isEnabled() &&
            mesh.getIndices() === batch.indices &&
            mesh.getVerticesData("position") === batch.positions,
        );
        for (const part of batch.parts) parts.add(part.part);
      }
      expect(parts.has("water")).toBe(true);
      expect([...parts].some((p) => p.includes(":tuft:blade-"))).toBe(true);
      const report = stream.report();
      if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
        console.info({
          saved: !!saved,
          report,
          roots: seated.length,
          worst,
          stats: status.dataset,
        });
      expect(report.workers).toBe(1);
      expect(report.jobs["frontier"]).toBe(1);
      expect(report.jobs["frontier.read"]).toBe(24);
      expect(report.jobs["geometry"]).toBeGreaterThan(0);
      expect(report.jobs["plan"] ?? 0).toBe(Number(!saved));
      const state = windowState(status);
      range.close(entry);
      const bookmark = readGroundViewpoint(structuredClone(extension.viewpoint()));
      assert(bookmark);
      return { state, bookmark, thread: stream.log[0]?.thread };
    } finally {
      range.close();
    }
  } finally {
    current?.dispose();
    stream.pool.dispose();
    physics.mockRestore();
  }
}

it("imports one upland sketch and reopens a native wet ridge in a separate cold Worker", async () => {
  const { journal, sketch, capability } = await publish();
  const old = await survey(Number(journal.head().seed), sketch, beddedSitePack);
  expect(old.kit.metadata.lock).toBe(oldLock);
  expect(surveyPigment(old.near.mesh)).toBe(
    "d4eda06591286efde62389094d7d294883d0ff8952b28888de44afca48cd6e0d:d0d020c95d8aac489e888df42d175b9e3f5a6b767557b65a1bedbf3f60e2ee38",
  );
  expect(surveyPigment(old.far.mesh)).toBe(
    "923f7ef98a78281e54e6caec6042fedaf078ac1eaf4b8bc07c0e1bf9c0f1ae1c:2866f703e10d56e1e34a42d600409b95458193884aacdf56389c0241520675df",
  );
  expect(old.contact).toBe("0059c3fbe8afc8de4e2ec3f9c62f3e7475e92517eb279338a40ef85daff0d8aa");
  await expect(
    restoreSite(old.cold, undefined, await siteForLock(rootedHabitatCatalog)),
  ).rejects.toThrow("Unsupported site edition");
  await expect(restoreSite(journal, undefined, old.kit)).rejects.toThrow(
    "Unsupported site edition",
  );
  const head = journal.head();
  try {
    await flightEnvironment();
    const initial = await fly(journal, old);
    expect(journal.head()).toBe(head);
    const restored = await continueSaved(journal.captureRootCheckpoint(), initial.bookmark);
    expect(restored.capability).toBe(capability);
    expect(restored.journal.head().parent?.revision).toBe(1);
    assert(restored.viewpoint);
    const reopened = await fly(restored.journal, old, restored.viewpoint);
    expect(reopened.thread).not.toBe(initial.thread);
    expect(reopened.state).toEqual(initial.state);
    expect(reopened.bookmark).toEqual(initial.bookmark);
  } finally {
    vi.unstubAllGlobals();
  }
}, 60_000);

it("does not infer a Player or writer from a lookalike, read-only or unsupported edition", async () => {
  const preset = readGenerationPreset(input);
  const context = allocatePlayerDraft(preset.seed, nonce);
  const { genesis, capability } = await resolvePlayerCatalog(preset.lock, context);
  const imported = await capability.admission(context);
  const rebound = await preset.rebind(
    imported.metadata,
    imported.authority,
    parseDurableId("player:generate-" + nonce, ""),
  );
  const host = await installedWorldGeneration();
  const wrong = "0" + rootedHabitatCatalog.slice(1);
  await expect(siteForLock(wrong)).rejects.toThrow(/Unlinked/u);
  expect((await siteForLock(densePageCatalog)).metadata.lock).toBe(densePageCatalog);
  for (const catalog of [wrong, oldLock, densePageCatalog]) {
    await expect(resolvePlayerCatalog(catalog, context)).rejects.toThrow(/unavailable/u);
    const journal = new WorldJournal({ ...genesis, catalog });
    const initial = journal.snapshot();
    await expect(host.handle(journal, rebound.command, signal)).resolves.toEqual({
      kind: "Unresolved",
      reason: "Unsupported",
    });
    expect(journal.head()).toBe(initial.head);
    expect(journal.read()).toBe(initial.view);
  }
  const standard = await resolvePlayerCatalog((await bundledSite()).metadata.lock, context);
  expect(standard.capability).toBe(site);
  const released = await siteForLock(
    "2a0a9be7a65192904d6b8eaeeb7a7ccf7be2ca7c10e219dba84d69182d9b1110",
  );
  expect(released.metadata.packPin("habitat")?.version).toMatch(/^1\.9\.0-/u);
  const oldImport = await resolvePlayerCatalog(sampledRoomsCatalog, context);
  expect(oldImport.capability).not.toBe(capability);
  await expect(oldImport.capability.review(context, rebound.command)).rejects.toThrow();
  expect((await resolvePlayerCatalog(sampledRoomsCatalog, context)).capability).toBe(
    oldImport.capability,
  );
}, 25000);
