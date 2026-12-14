import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type * as BabylonEngineModule from "@babylonjs/core/Engines/engine";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Scene } from "@babylonjs/core/scene";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { expect, it, vi } from "vitest";
import { canonicalJson, parseWorldSeed, surfaceCellMetres } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import { acquireBrowserCompute } from "../../../apps/client/compute/compute-browser";
import { ComputePool } from "../../../apps/client/compute/compute-pool";
import type { ComputeCommand } from "../../../apps/client/compute/compute-protocol";
import { materializeSite } from "../../../apps/client/compute/site";
import * as sitePacket from "../../../apps/client/compute/site/packet";
import { elevation } from "../../../apps/client/player/capabilities/elevation.player";
import {
  isTerrainWork,
  runTerrainWork,
  type TerrainWork,
} from "../../../apps/client/terrain/generation/terrain-work";
import type { openTerrainWindow as TerrainWindowFactory } from "../../../apps/client/terrain/terrain-view";
import { createTerrainRegion } from "../../../apps/client/terrain/terrain-region";
import { roadSurvey } from "../assets/site-road";

/** @returns Minimal native viewport events and its ordinary usable-state readback. */
function terrainControls() {
  const stage = new EventTarget();
  const document = Object.assign(new EventTarget(), { hidden: false, querySelector: () => null });
  const canvas = Object.assign(new EventTarget(), {
    ownerDocument: document,
    style: {},
    tabIndex: 0,
  });
  const dataset: DOMStringMap = {};
  const status = { dataset, textContent: "" };
  const step = Object.assign(stage, { hidden: true, disabled: true, textContent: "" });
  return {
    document,
    stage,
    canvas,
    step,
    dataset,
    controls: {
      canvas: canvas as unknown as HTMLCanvasElement,
      status: status as unknown as HTMLElement,
      step: step as unknown as HTMLButtonElement,
    },
  };
}

/** @param document - Feature-owned DOM adapter. Native meshes, engine
 * transforms and actual Havok WebAssembly are not replaced. */
async function mockGraphics(document: ReturnType<typeof terrainControls>["document"]) {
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
  const window = Object.assign(new EventTarget(), {
    setTimeout,
    devicePixelRatio: 1,
    document,
  });
  vi.stubGlobal("window", window);
  vi.stubGlobal("document", document);
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) =>
    setTimeout(() => {
      cb(performance.now());
    }, 0),
  );
  vi.stubGlobal("cancelAnimationFrame", clearTimeout);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  // Replace graphics hardware and its render-loop callback only. World,
  // worker, draw buffers, physics and both actual input events remain live.
  class LocalEngine extends NullEngine {
    constructor() {
      super();
      this.getCaps().instancedArrays = true;
    }
    override runRenderLoop() {}
  }
  vi.doMock("@babylonjs/core/Engines/engine", async (actual) => ({
    ...(await actual<typeof BabylonEngineModule>()),
    Engine: LocalEngine,
  }));
}

it.each(["before swap", "after swap"] as const)(
  "reconciles grounded terrain and real Havok contacts on reversal %s",
  async (phase) => {
    const seed = parseWorldSeed(41017);
    const { journal } = await createTerrainRegion(seed);
    const head = journal.head();
    const log = new Telemetry("test.grounded-reversal", false),
      span = log.start("test.ordinary-terrain");
    const stop = new AbortController();
    const received: TerrainWork[] = [],
      cancelled: number[] = [];
    let starts = 0;
    let held: { test(work: TerrainWork): boolean; release(deliver: () => void): void } | undefined;
    const pool = new ComputePool(() => {
      starts++;
      let receive: (value: unknown) => void = () => {
        throw Error("No worker receiver");
      };
      return {
        listen(reply) {
          receive = reply;
        },
        send(command) {
          if (command.kind === "compute.cancel") {
            cancelled.push(command.id);
            return;
          }
          const work: unknown = structuredClone(command.input);
          if (!isTerrainWork(work)) throw Error("Wrong shared work");
          received.push(work);
          const pending = held?.test(work) ? held : undefined;
          if (pending) held = undefined;
          void runTerrainWork(work, log, stop.signal).then(
            ({ output, transfer }) => {
              const clone: unknown = structuredClone(output, { transfer });
              expect(transfer.every((a) => !a.byteLength)).toBe(true);
              const complete = () => {
                receive({ kind: "compute.completed", version: 1, id: command.id, output: clone });
              };
              if (pending) pending.release(complete);
              else complete();
            },
            () => {
              receive({ kind: "compute.failed", version: 1, id: command.id });
            },
          );
        },
        dispose() {},
      };
    });
    const { document, stage, canvas, step, controls } = terrainControls();
    const originalAttach = vi
      .spyOn(ArcRotateCamera.prototype, "attachControl")
      .mockImplementation(() => {});
    const native = vi.spyOn(Scene.prototype, "enablePhysics");
    let viewport: Awaited<ReturnType<typeof TerrainWindowFactory>> | undefined;
    try {
      await mockGraphics(document);
      const { openTerrainWindow } = await import("../../../apps/client/terrain/terrain-view");
      viewport = await openTerrainWindow(controls, seed, pool, log, stop.signal, {
        kind: "restored",
        journal,
      });
      const view = viewport;
      expect(view.snapshot()).toMatchObject({
        windowX: -1,
        visualReady: true,
        collisionReady: true,
        contactRayHits: 2,
        completedWindows: 1,
      });
      const scene = native.mock.contexts[0];
      if (!(scene instanceof Scene)) throw Error("No actual mounted ground scene");
      const physics = scene.getPhysicsEngine();
      if (!(physics instanceof PhysicsEngine)) throw Error("No real Havok bodies");
      const visible = () =>
        scene.meshes.filter((m) => m.name.startsWith("terrain:") && m.isEnabled());
      const priorVisuals = visible();
      const priorBodies = physics.getBodies().slice();
      expect(priorBodies).toHaveLength(2);
      const expectedHeights = [-1, 0].map((x) => {
        const p = (x + 0.371) * surfaceCellMetres;
        const hit = physics.raycast(new Vector3(p, 32, 29), new Vector3(p, -32, 29));
        expect(hit.hasHit).toBe(true);
        return hit.hitPointWorld.y;
      });
      expect(received.map(({ resource }) => resource)).toEqual([
        "scenery-v1",
        "scenery-v1",
        "contact-v1",
        "contact-v1",
      ]);
      const receipt = new Promise<() => void>((release) => {
        held = {
          test:
            phase === "before swap"
              ? (work) => work.resource === "scenery-v1" && work.cell.x === 0
              : (work) => work.resource === "contact-v1" && work.cell.x === 1,
          release,
        };
      });
      expect(step.disabled).toBe(false);
      stage.dispatchEvent(new Event("click"));
      const resume = await receipt;
      expect(step.disabled).toBe(true);
      if (phase === "before swap") {
        expect(visible()).toEqual(priorVisuals);
        expect(physics.getBodies()).toEqual(priorBodies);
      } else {
        expect(view.snapshot()).toMatchObject({
          windowX: 0,
          visualReady: true,
          collisionReady: false,
        });
        expect(visible().map((mesh) => mesh.name)).toEqual(["terrain:0:16", "terrain:1:8"]);
        expect(physics.getBodies()).toHaveLength(1);
      }

      // The disabled paging button cannot reverse. Normal orbit movement can:
      // physical A-key taps cross the real camera's hysteresis back into coverage.
      for (let i = 0; i < 16; i++) {
        canvas.dispatchEvent(Object.assign(new Event("keydown"), { code: "KeyA", repeat: false }));
        canvas.dispatchEvent(Object.assign(new Event("keyup"), { code: "KeyA" }));
      }
      expect(cancelled).toHaveLength(1);
      resume();
      await expect.poll(() => view.snapshot().visualReady, { timeout: 5000 }).toBe(true);
      await expect.poll(() => view.snapshot().collisionReady, { timeout: 5000 }).toBe(true);
      expect(view.snapshot()).toMatchObject({
        windowX: -1,
        visualReady: true,
        collisionReady: true,
        contactRayHits: 2,
        completedWindows: phase === "before swap" ? 1 : 2,
      });
      if (phase === "before swap") {
        expect(received.slice(5).map((w) => [w.resource, w.cell.x, w.detail])).toEqual([]);
        expect(visible()).toEqual(priorVisuals);
        expect(physics.getBodies()).toEqual(priorBodies);
      } else {
        expect(received.slice(7).map((w) => [w.resource, w.cell.x, w.detail])).toEqual([
          ["scenery-v1", -1, 16],
          ["scenery-v1", 0, 8],
          ["contact-v1", -1, 8],
          ["contact-v1", 0, 8],
        ]);
        expect(priorVisuals.every((m) => m.isDisposed())).toBe(true);
        expect(priorBodies.every((body) => body.isDisposed)).toBe(true);
      }
      expect(
        [-1, 0].map((x) => {
          const p = (x + 0.371) * surfaceCellMetres;
          return physics.raycast(new Vector3(p, 32, 29), new Vector3(p, -32, 29)).hitPointWorld.y;
        }),
      ).toEqual(expectedHeights);
      if (phase === "before swap") {
        // A genuine new east demand, not an automatic retry, still progresses.
        // Its overlap owns the same certified centre as before the reversal.
        const p = 0.371 * surfaceCellMetres;
        const shared = physics.raycast(new Vector3(p, 32, 29), new Vector3(p, -32, 29)).body;
        if (!shared) throw Error("Missing retained centre body");
        stage.dispatchEvent(new Event("click"));
        await expect.poll(() => view.snapshot().windowX).toBe(0);
        await expect.poll(() => view.snapshot().collisionReady).toBe(true);
        expect(received.slice(5).map((w) => [w.resource, w.cell.x, w.detail])).toEqual([
          ["scenery-v1", 0, 16],
          ["scenery-v1", 1, 8],
          ["contact-v1", 1, 8],
        ]);
        expect(physics.raycast(new Vector3(p, 32, 29), new Vector3(p, -32, 29)).body).toBe(shared);
      }
      expect(journal.head()).toBe(head);
      expect(starts).toBe(1);
    } finally {
      viewport?.dispose();
      stop.abort();
      pool.dispose();
      vi.doUnmock("@babylonjs/core/Engines/engine");
      native.mockRestore();
      originalAttach.mockRestore();
      vi.unstubAllGlobals();
      log.finish(span, "ok");
      await log.shutdown();
    }
  },
  22000,
);

it("restores the same wooded ground after retiring Site credit, not a transient camera refusal", async () => {
  const seed = parseWorldSeed(41017);
  const { journal } = await createTerrainRegion(seed);
  const head = journal.head();
  const house = await roadSurvey(false);
  const log = new Telemetry("test.grounded-cold-credit", false),
    span = log.start("test.retiring-site-encoder"),
    trace = log.inject(span);
  const old = new AbortController(),
    cold = new AbortController(),
    cancelled = new AbortController(),
    reopened = new AbortController(),
    kernels = new AbortController();
  const { document, controls, dataset } = terrainControls();
  const issued: { resource: TerrainWork["resource"]; cell: number; lod: number; digest: string }[] =
    [];
  let started = 0,
    stopped = 0,
    peak = 0;
  let unblock: () => void = () => {};
  const gate = new Promise<void>((ready) => {
    unblock = ready;
  });
  let got: (packet: ArrayBuffer) => void = () => {};
  const owned = new Promise<ArrayBuffer>((capture) => {
    got = capture;
  });

  // Real browser borrower & scheduler. The only delayed operation is the
  // previous Site's actual canonical packet hash before its transfer.
  class Transport extends EventTarget {
    constructor() {
      super();
      peak = Math.max(peak, ++started - stopped);
    }
    /** @param command - Ordinary Worker message. @param transfer - Newly owned input. */
    postMessage(command: ComputeCommand, transfer: ArrayBuffer[]) {
      if (command.kind !== "compute.run") return;
      const { id, input } = structuredClone(command, { transfer });
      if (!isTerrainWork(input)) throw Error("A retired Site packet must not be sent");
      void runTerrainWork(input, log, kernels.signal).then(
        ({ output, transfer: buffers }) => {
          const hash = createHash("sha256");
          const fields: [string, unknown][] = Object.entries(output);
          const scalars = fields
            .filter(([, value]) => !ArrayBuffer.isView(value))
            .map(([key, value]) => [
              key,
              key === "lake" && value !== null && typeof value === "object"
                ? Object.fromEntries(
                    Object.entries(value).filter(([, field]) => !ArrayBuffer.isView(field)),
                  )
                : value,
            ]);
          hash.update(canonicalJson(scalars));
          for (const b of buffers) {
            hash.update(String(b.byteLength) + ":");
            hash.update(new Uint8Array(b));
          }
          issued.push({
            resource: input.resource,
            cell: input.cell.x,
            lod: input.detail,
            digest: hash.digest("hex"),
          });
          const value: unknown = structuredClone(output, { transfer: buffers });
          expect(buffers.every((b) => !b.byteLength)).toBe(true);
          this.dispatchEvent(
            new MessageEvent("message", {
              data: { kind: "compute.completed", version: 1, id, output: value },
            }),
          );
        },
        () => {
          this.dispatchEvent(
            new MessageEvent("message", { data: { kind: "compute.failed", version: 1, id } }),
          );
        },
      );
    }
    terminate() {
      stopped++;
    }
  }

  const originalAttach = vi
    .spyOn(ArcRotateCamera.prototype, "attachControl")
    .mockImplementation(() => {});
  const native = vi.spyOn(Scene.prototype, "enablePhysics");
  const jobs = vi.spyOn(ComputePool.prototype, "submitDeferred");
  const hash = sitePacket.packetHash;
  const encoder = vi.spyOn(sitePacket, "packetHash").mockImplementationOnce(async (packet) => {
    got(packet);
    await gate;
    return hash(packet);
  });
  const expected = [
    ["scenery-v1", -1, 16],
    ["scenery-v1", 0, 8],
    ["contact-v1", -1, 8],
    ["contact-v1", 0, 8],
  ];
  /** @returns Independent heights from the two actual native bodies, never a renderer flag. */
  const readGround = () => {
    expect(dataset).toMatchObject({
      worldSource: "restored",
      visualReady: "true",
      collisionReady: "true",
      residentTiles: "2",
      residentBodies: "2",
      contactRayHits: "2",
    });
    expect(Number(dataset["treeInstances"])).toBeGreaterThan(0);
    const scene = native.mock.contexts.at(-1);
    if (!(scene instanceof Scene)) throw Error("Missing mounted ground scene");
    const physics = scene.getPhysicsEngine();
    if (!(physics instanceof PhysicsEngine)) throw Error("Missing actual Havok terrain");
    expect(physics.getBodies()).toHaveLength(2);
    return [-1, 0].map((x) => {
      const px = (x + 0.371) * surfaceCellMetres;
      const hit = physics.raycast(new Vector3(px, 32, 29), new Vector3(px, -32, 29));
      expect(hit.hasHit).toBe(true);
      return hit.hitPointWorld.y;
    });
  };
  /** @param signal - Exact menu/view attempt. @returns Ordinary cold Player activation. */
  const restore = (signal: AbortSignal) =>
    elevation.open({ kind: "restored", journal }, controls, log, signal);
  let live: Awaited<ReturnType<typeof restore>> | undefined;
  try {
    await mockGraphics(document);
    vi.stubGlobal("Worker", Transport);
    live = await restore(cold.signal);
    const heights = readGround();
    const reference = issued.slice();
    expect(reference.map(({ resource, cell, lod }) => [resource, cell, lod])).toEqual(expected);
    live.dispose();
    live = undefined;

    const loan = acquireBrowserCompute(old.signal);
    const first = jobs.mock.calls.length;
    const site = materializeSite(
      { prepareAfterAdmission: loan.port },
      house.request,
      house.plan,
      log,
      trace,
      old.signal,
      "near",
      house.catalog,
    );
    const rejected = expect(site).rejects.toMatchObject({ name: "AbortError" });
    const stillOwned = await owned;
    expect(stillOwned.byteLength).toBeGreaterThan(0);
    expect(jobs.mock.calls[first]?.[0].reserveBytes).toBe(8 * 1024 * 1024);
    old.abort();
    await rejected;

    /** @param signal - Latest viewport attempt. @returns A waiting, correlated
     * request. If the actual Player prematurely fails, report its real error. */
    async function offered(signal: AbortSignal) {
      const index = jobs.mock.calls.length;
      const result = restore(signal);
      void result.catch(() => {});
      const escaped = await Promise.race([
        result,
        expect
          .poll(() => jobs.mock.calls[index]?.[0].key)
          .toBe("terrain/-1/0/16")
          .then(() => undefined),
      ]);
      if (escaped) {
        escaped.dispose();
        throw Error("Restored terrain escaped the held shared charge");
      }
      expect(jobs.mock.calls[index]?.[0]).toMatchObject({
        small: true,
        reserveBytes: 512 * 1024,
      });
      return { result, work: jobs.mock.calls[index]?.[0] };
    }

    const retired = await offered(cancelled.signal);
    cancelled.abort();
    await expect(retired.result).rejects.toMatchObject({ name: "AbortError" });
    expect(retired.work?.signal.aborted).toBe(true);
    const current = await offered(reopened.signal);
    expect(issued).toEqual(reference);
    expect(started).toBe(1);
    expect(stopped).toBe(1);
    expect(dataset["visualReady"]).toBe("false");

    unblock();
    live = await current.result;
    expect(issued.slice(reference.length)).toEqual(reference);
    expect(readGround()).toEqual(heights);
    expect(live.journal.head()).toBe(head);
    expect(stillOwned.byteLength).toBeGreaterThan(0);
    expect(encoder).toHaveBeenCalledOnce();
    expect(started).toBe(2);
    expect(peak).toBe(1);
  } finally {
    old.abort();
    unblock();
    live?.dispose();
    reopened.abort();
    cancelled.abort();
    cold.abort();
    kernels.abort();
    encoder.mockRestore();
    jobs.mockRestore();
    native.mockRestore();
    originalAttach.mockRestore();
    vi.doUnmock("@babylonjs/core/Engines/engine");
    vi.unstubAllGlobals();
    log.finish(span, "ok");
    await log.shutdown();
  }
}, 18000);
