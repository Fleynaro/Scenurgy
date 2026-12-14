import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Scene } from "@babylonjs/core/scene";
import { expect, it, vi } from "vitest";
import { parseWorldSeed } from "@scenurgy/contracts";
import { ReliefSampler } from "@scenurgy/nature-pack";
import { installedTerrain, terrainRecipe } from "@scenurgy/nature-pack/elevation/terrain-design";
import { surveyReferenceRelief } from "@scenurgy/nature-pack/elevation/terrain-relief-specialist";
import { buildSiteGeometry, type SiteBatch } from "@scenurgy/settlement-pack";
import { planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { Telemetry } from "@scenurgy/telemetry";
import {
  acquireBrowserCompute,
  createBrowserComputePool,
} from "../../../apps/client/compute/compute-browser";
import { ComputePool } from "../../../apps/client/compute/compute-pool";
import type { ComputeCommand } from "../../../apps/client/compute/compute-protocol";
import { openFrontierReader } from "../../../apps/client/compute/site";
import * as sitePacket from "../../../apps/client/compute/site/packet";
import { isSiteJob, record } from "../../../apps/client/compute/site/wire";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import type { FlightRange } from "../../../apps/client/rendering/flight";
import { openFrontier } from "../../../apps/client/rendering/site/frontier-range";
import {
  decodeTerrainTile,
  isTerrainWork,
  runTerrainWork,
  type TerrainWork,
} from "../../../apps/client/terrain/generation/terrain-work";
import { terrainWorkerSurvey } from "../../../apps/client/terrain/generation/terrain-worker-survey";
import { roadSurvey } from "./site-road";

it("shares the Standard spectator worker, then restores its exact native source after eviction", async () => {
  const [a, b] = await Promise.all([roadSurvey(false), roadSurvey(true)]);
  const telemetry = new Telemetry("test.frontier.compute", false),
    span = telemetry.start("test.frontier.flight"),
    trace = telemetry.inject(span),
    terrain = new AbortController(),
    foreign = new AbortController(),
    life = new AbortController();
  const engine = new NullEngine(),
    scene = new Scene(engine),
    material = new PBRMaterial("test", scene),
    batches = new Map<AbstractMesh, SiteBatch>();
  interface Receipt {
    readonly realm: Transport;
    readonly id: number;
    readonly bytes: number;
    readonly op: string;
    readonly asked?: string;
    result?: string;
  }
  const realms: Transport[] = [],
    sent: Receipt[] = [],
    cancelled: number[] = [];
  let hold: ((delivery: () => void) => void) | undefined,
    closures = 0;
  let flight: FlightRange | undefined;
  const privateReader = createBrowserComputePool();
  /** Only the browser message scheduler is controlled. Site and terrain use
   * their normal kernels, canonical payloads, and real typed-buffer detachment. */
  class Transport extends EventTarget {
    constructor() {
      super();
      realms.push(this);
    }
    /** @param command - Exact single-worker envelope. @param transfer - Worker-owned buffers. */
    postMessage(command: ComputeCommand, transfer: ArrayBuffer[]) {
      if (command.kind !== "compute.run") {
        cancelled.push(command.id);
        return;
      }
      const clone = structuredClone(command, { transfer });
      expect(transfer.every((a) => !a.byteLength)).toBe(true);
      const work = clone.input;
      const wait = hold;
      hold = undefined;
      const item: Receipt = { realm: this, id: clone.id, bytes: 0, op: "terrain" };
      let observed = item;
      if (isSiteJob(work)) {
        const body: unknown = JSON.parse(new TextDecoder().decode(work.packet));
        if (!record(body) || typeof body.op !== "string") throw Error("Missing signed operation");
        observed = {
          ...item,
          bytes: work.packet.byteLength,
          op: body.op,
          ...(typeof body.source === "string" && { asked: body.source }),
        };
      }
      sent.push(observed);
      const reply = isSiteJob(work)
        ? executeSiteWork(work, telemetry, life.signal)
        : isTerrainWork(work)
          ? runTerrainWork(work, telemetry, life.signal)
          : Promise.reject(Error("Unexpected job"));
      void reply.then(
        ({ output, transfer }) => {
          const value: unknown = structuredClone(output, { transfer });
          expect(transfer.every((a) => !a.byteLength)).toBe(true);
          if (record(value) && value.kind === "site.result") {
            if (value.value === "source-missing") observed.result = value.value;
            else if (record(value.value) && typeof value.value.source === "string")
              observed.result = value.value.source;
          }
          const deliver = () => {
            this.dispatchEvent(
              new MessageEvent("message", {
                data: { kind: "compute.completed", version: 1, id: clone.id, output: value },
              }),
            );
          };
          if (wait) wait(deliver);
          else deliver();
        },
        () => {
          this.dispatchEvent(
            new MessageEvent("message", {
              data: { kind: "compute.failed", version: 1, id: clone.id },
            }),
          );
        },
      );
    }
    terminate() {
      closures++;
    }
  }
  /** @returns The next authentic reply held after real transfer, before browser delivery. */
  const holdNext = () =>
    new Promise<() => void>((resolve) => {
      if (hold) throw Error("A reply is already held");
      hold = resolve;
    });
  const waiting = vi.spyOn(ComputePool.prototype, "submitDeferred");
  const digest = vi.spyOn(sitePacket, "frontierSource");
  const hashJob = vi.spyOn(sitePacket, "packetHash");
  const status = { dataset: {} } as HTMLElement;
  try {
    const wasm = await readFile(
      join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
    );
    vi.stubGlobal("fetch", (url: unknown) => {
      if (!String(url).endsWith("/HavokPhysics.wasm")) throw Error(String(url));
      return Promise.resolve(
        new Response(new Uint8Array(wasm), {
          headers: { "Content-Type": "application/wasm" },
        }),
      );
    });
    vi.stubGlobal("window", { setTimeout });
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      queueMicrotask(() => {
        cb(performance.now());
      });
    });
    vi.stubGlobal("Worker", Transport);
    const ground = acquireBrowserCompute(terrain.signal);
    const seed = parseWorldSeed(8173057),
      sampler = await ReliefSampler.prepare(terrainRecipe(seed)),
      { catalog } = await installedTerrain();
    const cell = { x: 0, z: 0 };
    const survey = terrainWorkerSurvey(ground.port, seed, telemetry, trace);
    const receipt = holdNext();
    const land = survey(sampler, cell, life.signal);
    void land.catch(() => {});
    const finishLand = await receipt;
    const peers = [-1, 0].flatMap((x) =>
      ([8, 16] as const).map((detail) => {
        const input: TerrainWork = {
          kind: "terrain.tile",
          version: 1,
          catalog,
          seed,
          pin: sampler.digest,
          resource: "scenery-v1",
          cell: { x, z: 0 },
          detail,
          trace,
        };
        const pending = ground.port.submit({
          input,
          key: `terrain/${String(x)}/${String(detail)}`,
          priority: 10,
          signal: terrain.signal,
          reserveBytes: 512 * 1024,
          decode: (v) => decodeTerrainTile(v, input),
        });
        void pending.catch(() => {});
        return pending;
      }),
    );
    const options: Parameters<typeof openFrontier>[0] & {
      borrowFrontier: typeof acquireBrowserCompute;
    } = {
      ...a,
      telemetry,
      trace,
      scene,
      batches,
      status,
      pool: privateReader,
      borrowFrontier: acquireBrowserCompute,
      original: buildSiteGeometry(a.plan, "near", 0, a.plan.size, undefined, a.stock),
      current: () => !life.signal.aborted,
      material: () => material,
      upload(mesh, batch, mat) {
        const data = new VertexData();
        data.positions = batch.positions;
        data.normals = batch.normals;
        data.colors = batch.colors;
        data.indices = batch.indices;
        data.applyToMesh(mesh, false);
        mesh.material = mat;
        mesh.freezeWorldMatrix();
      },
      present() {},
    };
    const extension = await openFrontier(options);
    flight = extension.expand({ position: [0, 18, 0], yaw: -Math.PI / 2, pitch: 0 });
    await expect
      .poll(
        () =>
          waiting.mock.calls.some(([job]) => job.key === "site.frontier") ||
          sent.some(({ op }) => op === "frontier"),
        { timeout: 5000 },
      )
      .toBe(true);
    // Before the migration the native display starts the second realm here.
    expect(realms.length, JSON.stringify(sent.map(({ bytes, op }) => [op, bytes]))).toBe(1);
    expect(sent).toHaveLength(1);
    expect(digest).not.toHaveBeenCalled();
    // The native renderer still fingerprints its retained meshes before
    // admission; no canonical Site worker packet should have been hashed.
    const prefix = new TextDecoder();
    expect(
      hashJob.mock.calls.some(
        ([packet]) => prefix.decode(new Uint8Array(packet).subarray(0, 11)) === '{"catalog":',
      ),
    ).toBe(false);
    hashJob.mockRestore();
    expect(waiting.mock.calls.find(([job]) => job.key === "site.frontier")?.[0].reserveBytes).toBe(
      8 * 1024 * 1024,
    );
    finishLand();
    expect(await land).toEqual(await surveyReferenceRelief(sampler, cell, life.signal));
    for (const tile of await Promise.all(peers)) expect(tile.indices.length).toBeGreaterThan(0);
    await expect.poll(() => flight?.status(), { timeout: 12000 }).toBe("streaming");
    expect(status.dataset.collisionReady).toBe("true");
    expect(status.dataset.frontierBlocks).toBe("25");
    expect(batches.size).toBeGreaterThan(0);
    expect(closures).toBe(0);
    await expect.poll(() => status.dataset.frontierSignature).toMatch(/^[a-f0-9]{64}$/u);
    const first = status.dataset.frontierSignature;
    const firstBodies = status.dataset.frontierBodies;
    expect(Number(firstBodies)).toBeGreaterThan(0);
    const originalDraws = new Map(batches);
    const firstSource = sent[5]?.result;
    if (!firstSource) throw Error("Missing active signed source");
    expect(sent[5]).toMatchObject({ op: "frontier", bytes: 30_974 });
    expect((6 + 4 * 0.5 + 0.125) * 1024 * 1024 + 30_974 * 2).toBe(8_581_628);
    expect(sent).toHaveLength(5 + 25);
    expect(
      waiting.mock.calls.some(
        ([job]) => job.key === "site.frontier.read" && job.reserveBytes === 6 * 1024 * 1024 + 2048,
      ),
    ).toBe(true);

    const other = acquireBrowserCompute(foreign.signal);
    const north = planSiteFrontier(b.request, b.plan, b.stock, b.kit);
    if (north.kind === "Unresolved") throw Error(north.detail);
    const readNorth = await openFrontierReader(
      { prepareAfterAdmission: other.port },
      b.request,
      north,
      telemetry,
      trace,
      b.catalog,
      undefined,
      undefined,
      () => !foreign.signal.aborted,
    );
    const index = sent.length;
    expect((await readNorth([0, -1], foreign.signal)).geometry?.batches.length).toBeGreaterThan(0);
    const replacement = sent[index]?.result;
    expect(replacement).toMatch(/^[a-f0-9]{64}$/u);
    expect(replacement).not.toBe(firstSource);
    expect(status.dataset.frontierSignature).toBe(first);
    expect(batches.size).toBe(originalDraws.size);
    expect([...originalDraws].every(([mesh, batch]) => batches.get(mesh) === batch)).toBe(true);

    // Hold A's real compact miss, then reverse to the already active window.
    // Delivering the old miss after reversal cannot authorize a fresh A bind
    // or touch its still-present native/visual lease.
    const delayed = holdNext();
    flight.project([16, 18, 0], [1, 0]);
    const stale = await delayed;
    const obsolete = sent.at(-1);
    expect(obsolete).toMatchObject({
      op: "frontier.read",
      asked: firstSource,
      result: "source-missing",
    });
    flight.project([0, 18, 0], [-1, 0]);
    await expect.poll(() => flight?.status()).toBe("streaming");
    expect(cancelled).toContain(obsolete?.id);
    const settledAt = sent.length;
    stale();
    const next = { x: 1, z: 0 };
    expect(await survey(sampler, next, life.signal)).toEqual(
      await surveyReferenceRelief(sampler, next, life.signal),
    );
    expect(sent.slice(settledAt).map(({ op }) => op)).toEqual(["terrain"]);
    expect(status.dataset.frontierSignature).toBe(first);
    expect(status.dataset.frontierBodies).toBe(firstBodies);
    expect(batches.size).toBe(originalDraws.size);
    expect([...originalDraws].every(([mesh, batch]) => batches.get(mesh) === batch)).toBe(true);

    // The next actual demand observes one miss and one exact full rebind.
    // Every subsequent transfer from the renewed source is compact again.
    const renewal = sent.length;
    flight.project([16, 18, 0], [1, 0]);
    await expect.poll(() => flight?.status(), { timeout: 10000 }).toBe("streaming");
    await expect.poll(() => status.dataset.frontierSignature).toMatch(/^[a-f0-9]{64}$/u);
    expect(status.dataset.frontierSignature).not.toBe(first);
    expect(sent[renewal]).toMatchObject({
      op: "frontier.read",
      asked: firstSource,
      result: "source-missing",
    });
    expect(sent[renewal + 1]).toMatchObject({ op: "frontier", result: firstSource });
    // The rebound address differs, but the verified source excludes coordinates.
    expect(sent[renewal + 1]?.bytes).toBeGreaterThan(1024);
    expect(sent.length - renewal).toBe(16);
    expect(
      sent
        .slice(renewal + 2)
        .every((entry) => entry.op === "frontier.read" && entry.result === firstSource),
    ).toBe(true);
    expect(status.dataset.collisionReady).toBe("true");
    const renewed = sent.length;
    flight.project([0, 18, 0], [-1, 0]);
    await expect.poll(() => status.dataset.frontierSignature).toBe(first);
    expect(status.dataset.frontierBodies).toBe(firstBodies);
    expect(batches.size).toBe(originalDraws.size);
    expect([...originalDraws].every(([mesh, batch]) => batches.get(mesh) === batch)).toBe(true);
    expect(sent).toHaveLength(renewed);
    expect(sent.every(({ realm }) => realm === realms[0])).toBe(true);
    expect(realms).toHaveLength(1);
    flight.close();
    foreign.abort();
    expect(closures).toBe(0);
    terrain.abort();
    expect(closures).toBe(1);
  } finally {
    flight?.close();
    foreign.abort();
    terrain.abort();
    life.abort();
    privateReader.dispose();
    hashJob.mockRestore();
    digest.mockRestore();
    waiting.mockRestore();
    vi.unstubAllGlobals();
    scene.dispose();
    engine.dispose();
    telemetry.finish(span, "ok");
    await telemetry.shutdown();
  }
}, 22000);
