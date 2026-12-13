import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { Scene } from "@babylonjs/core/scene";
import { canonicalHash, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { allocatePlayerDraft, type GroundViewpoint } from "@scenurgy/player-sdk";
import {
  observeRiverSpans,
  type Cell,
  type SiteBatch,
  type SitePlan,
} from "@scenurgy/settlement-pack";
import {
  frontierSide,
  planSiteFrontier,
  roadSurface,
  supportsFrontierArms,
  verifyFrontierStock,
} from "@scenurgy/settlement-pack/frontier";
import { restoreSite, siteLayoutCapability } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { expect, it, vi } from "vitest";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { materializeSite, openFrontierReader, planSite } from "../../../apps/client/compute/site";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import type { FlightEye, FlightRange } from "../../../apps/client/rendering/flight";
import { openFrontier } from "../../../apps/client/rendering/site/frontier-range";
import { readGroundViewpoint } from "../../../apps/client/world/checkpoint-slot";
import { transport } from "../assets/site-transport";
import { front, route } from "../settlement/site-footpath";
import { mixedBanks } from "./mixed-banks.fixture";

const seed = parseWorldSeed(612915),
  nonce = "45835321-8a2b-46d2-acd1-fd45c7aac6ad",
  signal = new AbortController().signal;
const centre = (i: number, plan: SitePlan) => (i + 0.5 - plan.size / 2) * plan.cellSize;

/** The normal Player admission and installed recipient use the shared
 * credit-before-packet operation. The transport only replaces scheduling,
 * not message bytes, recipes, ownership transfers or the F11 writer. */
async function author(sealed: boolean, telemetry: Telemetry, stream: ReturnType<typeof transport>) {
  const kit = await bundledSite(),
    { capability, genesis } = await resolvePlayerCatalog(
      kit.metadata.lock,
      allocatePlayerDraft(seed, nonce),
    ),
    sketch = mixedBanks(sealed),
    draft = await capability.author(seed, nonce, new Map([["sketch", canonicalJson(sketch)]]));
  const span = telemetry.start("test.mixed.author"),
    trace = telemetry.inject(span);
  const writer = new InstalledLayoutRegistry([
    siteLayoutCapability(kit, (request, life, observation) =>
      planSite(
        { prepareAfterAdmission: stream.pool },
        request,
        telemetry,
        trace,
        life,
        observation,
        kit.metadata.lock,
      ),
    ),
  ]);
  const journal = new WorldJournal(genesis),
    before = journal.snapshot();
  const result = await writer.handle(journal, draft.command, signal);
  telemetry.finish(span, result.kind === "Committed" ? "ok" : "error");
  return { result, before, journal, genesis, draft, sketch };
}

/** The real renderer's signed demand, page uploader and native switches.
 * NullEngine replaces WebGL only; real Worker receipts and Havok shapes
 * determine admission. No fake camera UI or authored support geometry. */
async function projection(
  journal: WorldJournal,
  telemetry: Telemetry,
  stream: ReturnType<typeof transport>,
  saved?: GroundViewpoint,
) {
  const root = journal.head(),
    kit = await siteForLock(root.catalog),
    { request, plan } = await restoreSite(journal, undefined, kit),
    span = telemetry.start("test.mixed.projection"),
    trace = telemetry.inject(span);
  const original = await materializeSite(
    stream.pool,
    request,
    plan,
    telemetry,
    trace,
    signal,
    "near",
    root.catalog,
  );
  const engine = new NullEngine(),
    scene = new Scene(engine),
    material = new PBRMaterial("mixed", scene),
    batches = new Map<AbstractMesh, SiteBatch>(),
    status = { dataset: {} } as HTMLElement;
  const extension = await openFrontier({
    kit,
    catalog: root.catalog,
    seed: root.seed,
    request,
    plan,
    stock: kit.stock,
    pool: stream.pool,
    borrowFrontier: () => ({ port: stream.pool, release() {} }),
    telemetry,
    trace,
    status,
    scene,
    batches,
    original,
    ...(saved && { saved }),
    current: () => journal.head() === root,
    material: () => material,
    upload(mesh, batch, finish) {
      const data = new VertexData();
      data.positions = batch.positions;
      data.normals = batch.normals;
      data.colors = batch.colors;
      data.indices = batch.indices;
      data.applyToMesh(mesh, false);
      mesh.material = finish;
      mesh.freezeWorldMatrix();
    },
    present() {},
  });
  return {
    kit,
    request,
    plan,
    original,
    extension,
    batches,
    status,
    trace,
    dispose() {
      scene.dispose();
      engine.dispose();
      telemetry.finish(span, "ok");
    },
  };
}

async function waitForFlight(range: FlightRange, status: HTMLElement) {
  await expect
    .poll(
      () => {
        const value = range.status();
        if (value === "streaming") return status.dataset.frontierSignature;
        // The old signature is purposely still present during a valid handoff.
        return value === "blocked" ? range.reason?.() : undefined;
      },
      { timeout: 16_000 },
    )
    .toMatch(/^[a-f0-9]{64}$/u);
  expect(range.status()).toBe("streaming");
  expect(status.dataset.collisionReady).toBe("true");
}
const windowState = (status: HTMLElement) => {
  const d = status.dataset;
  return [
    d.frontierSignature,
    d.frontierSource,
    d.frontierRecipe,
    d.frontierDistricts,
    d.frontierBodies,
    d.frontierX,
    d.frontierZ,
  ];
};

it("keeps one rough, river-linked ordinary World through a delayed native flight handoff and cold fork", async () => {
  const t = new Telemetry("test.mixed.banks", false);
  const stream = transport(t);
  const coldStream = transport(t);
  let release: (() => void) | undefined;
  let range: FlightRange | undefined;
  let active: Awaited<ReturnType<typeof projection>> | undefined;
  let cold: typeof active;
  const physics = vi.spyOn(Scene.prototype, "enablePhysics");
  try {
    const wasm = await readFile(
      join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
    );
    vi.stubGlobal("fetch", (url: unknown) => {
      if (!String(url).endsWith("/HavokPhysics.wasm")) throw Error(String(url));
      return Promise.resolve(
        new Response(new Uint8Array(wasm), { headers: { "Content-Type": "application/wasm" } }),
      );
    });
    vi.stubGlobal("window", Object.assign(new EventTarget(), { setTimeout, clearTimeout }));
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      queueMicrotask(() => {
        cb(performance.now());
      });
    });
    const { result, journal, genesis, draft, sketch } = await author(false, t, stream);
    expect(result, canonicalJson(result)).toMatchObject({
      kind: "Committed",
      outcome: { hash: draft.hash, revision: 1 },
    });
    expect(stream.sent.length).toBeGreaterThan(0);
    const liveHead = journal.snapshot();
    active = await projection(journal, t, stream);
    const { kit, request, plan, original, extension, status, batches, trace } = active;
    expect(request.samples.every((p) => p.layer === "water" && p.value === 0)).toBe(true);
    expect(plan.districts).toHaveLength(4);
    expect(plan.feeders).toHaveLength(2);
    const field = planSiteFrontier(request, plan, kit.stock, kit);
    if (field.kind !== "Planned" || !plan.districts || !plan.feeders)
      throw Error("Unverified mixed field");
    const elevations = plan.tiles.filter(({ water }) => !water).map(({ y }) => y);
    expect(Math.max(...elevations) - Math.min(...elevations)).toBeGreaterThan(2.8);
    const bus = plan.placed.find(({ id }) => id === "commuter"),
      freight = plan.placed.find(({ id }) => id === "freight");
    if (!bus || !freight) throw Error("Missing independently sourced road services");
    expect([bus.form, freight.form, bus.pin, freight.pin]).toEqual([
      "move:Bus",
      "move:Lorry",
      undefined,
      undefined,
    ]);
    for (const owner of [bus.id, freight.id]) {
      expect(
        original.batches.some(({ parts }) =>
          parts.some((r) => r.owner === owner && r.faceCount > 0),
        ),
      ).toBe(true);
    }
    const span = observeRiverSpans(request, plan)?.get("estuary");
    if (!span) throw Error("No required river span");
    const east = field.ports.find((p) => p.kind === "road" && p.out[0] === 1),
      west = field.ports.find((p) => p.kind === "road" && p.out[0] === -1);
    if (!east || !west) throw Error("Missing both exterior arterial continuations");
    const wet = (at: Cell) => plan.tiles[at[0] + at[1] * plan.size]?.bridge === true;
    const across = route(plan, front(freight), front(bus)).filter(wet);
    expect(across.length).toBeGreaterThan(0);
    for (const at of across) expect(span.stations).toContainEqual(at);
    expect(route(plan, west.at, east.at).filter(wet)).toEqual(across);
    expect(
      original.batches.some(({ parts }) =>
        parts.some((r) => r.owner === null && r.part === "bridge-deck" && r.faceCount > 0),
      ),
    ).toBe(true);

    // Both providers' disconnected transfer lifetimes reconstruct actual
    // roofs and title to their signed station pages; no assertion from counts.
    const read = await openFrontierReader(stream.pool, request, field, t, trace, genesis.catalog);
    for (const { zone, port, item, front: door } of plan.districts) {
      const bearing = zone === "escarpment" ? east : west;
      expect(item.form).toBe(zone === "escarpment" ? "built:Apartments" : "built:Factory");
      expect(item.pin).toBeUndefined();
      expect(port).toBe(bearing.id);
      expect(field.sample(...door)).toMatchObject({ port, road: true, water: false });
      const cell: Cell = [
        Math.floor(item.at[0] / frontierSide),
        Math.floor(item.at[1] / frontierSide),
      ];
      const { geometry } = await read(cell, signal);
      if (!geometry) throw Error("No district geometry");
      expect(geometry.owners.map(({ id }) => id)).toEqual([item.id]);
      expect(verifyFrontierStock(field, cell, geometry)).toBe(true);
      expect(supportsFrontierArms(field, cell, geometry)).toBe(true);
    }

    const eye = (station: number): FlightEye => ({
      position: [centre(station, plan), 22, centre(east.at[1], plan)],
      yaw: Math.PI / 2,
      pitch: 0,
    });
    // Start within the original land and move once to an adjacent signed
    // demand whose logical eye remains within the prior clamped window.
    range = extension.expand(eye(plan.size - 2));
    await waitForFlight(range, status);
    const scope = physics.mock.contexts.at(-1);
    if (!(scope instanceof Scene)) throw Error("No live native scene");
    const native = scope.getPhysicsEngine();
    if (!(native instanceof PhysicsEngine)) throw Error("No Havok contacts");
    for (const [x, z] of across) {
      const top = roadSurface(0, true);
      const a = centre(x, plan) - extension.origin[0],
        b = centre(z, plan) - extension.origin[1];
      const hit = native.raycast(new Vector3(a, top + 0.04, b), new Vector3(a, top - 0.04, b));
      expect(hit.hasHit).toBe(true);
      expect(hit.hitPointWorld.y).toBeCloseTo(top, 2);
    }
    const first = windowState(status),
      bodies = new Set(native.getBodies());
    const liveDraws = new Set(batches.keys());
    const ahead = eye(plan.size + 7);
    expect(range.guard([ahead.position[0], ahead.position[2]])).toEqual([
      ahead.position[0],
      ahead.position[2],
    ]);
    const waiting = stream.holdNext();
    const currentCalls = stream.sent.length;
    range.project(ahead.position, [1, 0]);
    release = await waiting;
    expect(range.status()).toBe("loading");
    expect(stream.sent.length - currentCalls).toBe(1);
    expect(windowState(status)).toEqual(first);
    expect(native.getBodies()).toHaveLength(bodies.size);
    expect(native.getBodies().every((body) => bodies.has(body))).toBe(true);
    expect(new Set(batches.keys())).toEqual(liveDraws);
    release();
    release = undefined;
    await waitForFlight(range, status);
    const next = windowState(status);
    expect(next[0]).not.toBe(first[0]);
    expect(next[1]).toBe(first[1]);
    expect(next[2]).toBe(first[2]);
    expect(Number(next[5])).toBe(Number(first[5]) + 1);
    expect(status.dataset.frontierPremises).toBe("2");
    expect(status.dataset.frontierDistricts).toContain("frontage:escarpment:");
    expect(status.dataset.frontierBlocks).toBe("25");
    expect(status.dataset.frontierPeakRunning).toBe("1");
    expect(stream.detached()).toBe(true);
    range.close(ahead);
    range = undefined;
    const staged = extension.viewpoint();
    if (!staged) throw Error("No ordinary flight bookmark");
    const saved = readGroundViewpoint(structuredClone(staged));
    if (!saved) throw Error("Invalid checkpoint camera");
    expect(journal.head()).toBe(liveHead.head);
    expect(journal.read()).toBe(liveHead.view);
    const archive = journal.captureRootCheckpoint();
    const { genesis: pinned } = await resolvePlayerCatalog(archive.head.catalog, {
      identity: { world: genesis.world, timeline: genesis.timeline },
      seed: genesis.seed,
    });
    // The real browser store uses exactly this World recovery/fork boundary;
    // this headless test deliberately does not stand in for IndexedDB.
    const historical = WorldJournal.recover(pinned, structuredClone(archive));
    expect(await canonicalHash(historical.captureRootCheckpoint())).toBe(
      await canonicalHash(archive),
    );
    const reopened = historical.fork(parseDurableId("player:resume-mixed-banks", ""));
    expect(reopened.head()).toMatchObject({
      world: genesis.world,
      revision: 1,
      parent: { timeline: genesis.timeline, revision: 1 },
    });
    active.dispose();
    active = undefined;
    stream.pool.dispose();
    cold = await projection(reopened, t, coldStream, saved);
    expect(cold.request.frontages).toEqual(sketch.frontages);
    expect(await canonicalHash(cold.plan)).toBe(await canonicalHash(plan));
    range = cold.extension.expand({ position: [0, 18, 0], yaw: 0, pitch: 0 });
    expect(range.resume).toEqual(ahead);
    await waitForFlight(range, cold.status);
    expect(windowState(cold.status)).toEqual(next);
    expect(coldStream.detached()).toBe(true);
  } finally {
    release?.();
    range?.close();
    await new Promise((resolve) => setTimeout(resolve, 1));
    active?.dispose();
    cold?.dispose();
    stream.pool.dispose();
    coldStream.pool.dispose();
    physics.mockRestore();
    vi.unstubAllGlobals();
  }
}, 40_000);

it("leaves no partial World after a full road prohibition separates the required services", async () => {
  const telemetry = new Telemetry("test.mixed.sealed", false),
    stream = transport(telemetry);
  try {
    const { result, before, journal, draft } = await author(true, telemetry, stream);
    expect(result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(journal.head()).toBe(before.head);
    expect(journal.read()).toBe(before.view);
    expect(journal.batches(undefined, 1)).toEqual([]);
    const command = JSON.parse(draft.command) as { commandId: string };
    expect(journal.receipt(parseDurableId(command.commandId, ""))).toBeUndefined();
  } finally {
    stream.pool.dispose();
  }
}, 12_000);
