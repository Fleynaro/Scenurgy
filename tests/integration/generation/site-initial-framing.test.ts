import { createHash } from "node:crypto";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import type * as BabylonEngineModule from "@babylonjs/core/Engines/engine";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { buildSiteGeometry, buildSiteRowPage, type SiteGeometry } from "@scenurgy/settlement-pack";
import { restoreSite, siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { expect, it, vi } from "vitest";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import type { ComputeCommand } from "../../../apps/client/compute/compute-protocol";
import {
  geometryReply,
  packetHash,
  siteOutputBytes,
} from "../../../apps/client/compute/site/packet";
import { isSiteJob } from "../../../apps/client/compute/site/wire";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import { site } from "../../../apps/client/player/capabilities/site.player";
import * as framing from "../../../apps/client/rendering/site/framing";

/** Records the existing Site host and worker phases without exporting traces
 * or using VM timings as release thresholds. */
class HeadlessTelemetry extends Telemetry {
  readonly durations = new Map<string, number>();
  private readonly started = new Map<ReturnType<Telemetry["start"]>, [string, number]>();
  override start(...args: Parameters<Telemetry["start"]>) {
    const span = super.start(...args);
    this.started.set(span, [args[0], performance.now()]);
    return span;
  }
  override finish(...args: Parameters<Telemetry["finish"]>) {
    const span = this.started.get(args[0]);
    if (span) {
      this.started.delete(args[0]);
      const [name, start] = span;
      this.durations.set(name, (this.durations.get(name) ?? 0) + performance.now() - start);
    }
    super.finish(...args);
  }
}

/** Capture the first CPU render per test canvas without replacing Scene.render. */
const firstFrame = new WeakMap<HTMLCanvasElement, (scene: Scene) => void>();

/** NullEngine does not attest WebGL readiness. Keep its actual scene, bounds
 * and submission, binding each test surface to its own any-size viewport. */
class HeadlessEngine extends NullEngine {
  private readonly canvasMetrics?: HTMLCanvasElement;
  /** @param canvas - Exact caller, even on a cached renderer module import. */
  constructor(canvas: HTMLCanvasElement) {
    super();
    this.canvasMetrics = canvas;
    const observe = firstFrame.get(canvas);
    if (observe)
      this.onNewSceneAddedObservable.add((scene) => {
        scene.onBeforeRenderObservable.addOnce(observe);
      });
  }
  override runRenderLoop() {}
  override getRenderWidth() {
    return Math.max(1, this.canvasMetrics?.clientWidth ?? 0);
  }
  override getRenderHeight() {
    return Math.max(1, this.canvasMetrics?.clientHeight ?? 0);
  }
}

/** @param signal - Exact fixture writer scope. @returns A detached cold World
 * with a common public way, admitted housing and dense natural foliage. */
async function mixedSurvey(signal: AbortSignal) {
  const kit = await bundledSite();
  const head = {
    world: parseDurableId("test:site-first-draw", ""),
    timeline: parseDurableId("test:existing", ""),
    seed: parseWorldSeed(826012),
    catalog: kit.metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const writer = new WorldJournal(head);
  const generate = await siteGeneration(writer, undefined, { installation: kit });
  const result = await generate.handle(
    canonicalJson(
      siteDraft(head, {
        size: 31,
        cellSize: 4.5,
        relief: 1.17,
        vegetation: 0.79,
        rivers: 0,
        lakes: 0,
        style: { period: 0.18, richness: 0.6, hue: 41 },
        links: [],
        items: [
          { id: "brook-house", form: "house", pin: [9, 10] },
          { id: "public-lantern", form: "lamp", pin: [8, 15] },
        ],
        samples: Array.from({ length: 10 }, (_, x) => ({ at: [x, 16], layer: "road", value: 1 })),
      }),
    ),
    signal,
  );
  expect(result.kind, canonicalJson(result)).toBe("Committed");
  return WorldJournal.recover(head, structuredClone(writer.captureRootCheckpoint()));
}

it.each(["visible", "initially hidden"] as const)(
  "fits the real wooded Standard survey once before its first draw (%s)",
  async (visibility) => {
    const attempt = new AbortController();
    const journal = await mixedSurvey(attempt.signal);
    const head = journal.head();
    const telemetry = new HeadlessTelemetry("test.site-first-draw", false);
    let jobs = 0,
      realms = 0,
      closed = 0,
      beforeDraw = 0;
    let resize: () => void = () => {
      throw Error("Missing renderer resize observer");
    };
    class Transport extends EventTarget {
      constructor() {
        super();
        realms++;
      }
      /** @param command - The common Worker envelope. @param transfer - Buffers owned by this realm. */
      postMessage(command: ComputeCommand, transfer: ArrayBuffer[]) {
        if (command.kind !== "compute.run") return;
        const { id, input } = structuredClone(command, { transfer });
        if (!isSiteJob(input)) throw Error("Unexpected first draw job");
        expect(transfer.every((a) => !a.byteLength)).toBe(true);
        jobs++;
        void executeSiteWork(input, telemetry, attempt.signal).then(
          ({ output, transfer: buffers }) => {
            const value: unknown = structuredClone(output, { transfer: buffers });
            if (output.value === "split") expect(buffers).toHaveLength(0);
            else expect(buffers.length).toBeGreaterThan(0);
            expect(buffers.every((a) => !a.byteLength)).toBe(true);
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
        closed++;
      }
    }

    class Element extends EventTarget {
      childElementCount = 0;
      append(...children: unknown[]) {
        this.childElementCount += children.length;
      }
      add(child: unknown) {
        this.append(child);
      }
      setAttribute() {}
      remove() {}
    }
    const document = Object.assign(new EventTarget(), {
      hidden: false,
      querySelector: () => null,
      createElement: () => new Element(),
    });
    const canvas = Object.assign(new EventTarget(), {
      ownerDocument: document,
      style: {},
      tabIndex: 0,
      hasAttribute: () => false,
      clientWidth: visibility === "visible" ? 941 : 0,
      clientHeight: visibility === "visible" ? 557 : 0,
    });
    const dataset: DOMStringMap = {};
    const status = { dataset, textContent: "" };
    const step = Object.assign(new EventTarget(), {
      hidden: true,
      disabled: true,
      textContent: "",
    });
    const realFit = framing.surveyFraming;
    const scans: {
      vertices: number;
      aspect: number;
      road: number;
      timeMs: number;
      fit: ReturnType<typeof realFit>;
    }[] = [];
    const fit = vi.spyOn(framing, "surveyFraming").mockImplementation((geometry, ...args) => {
      const started = performance.now();
      const fitted = realFit(geometry, ...args);
      scans.push({
        vertices: geometry.batches.reduce((n, batch) => n + batch.positions.length / 3, 0),
        aspect: args[3],
        road: geometry.batches.reduce(
          (n, batch) =>
            n +
            batch.parts.reduce(
              (sum, p) => sum + (p.owner === null && p.part === "path" ? p.faceCount : 0),
              0,
            ),
          0,
        ),
        timeMs: performance.now() - started,
        fit: fitted,
      });
      return fitted;
    });
    const originalAttach = vi
      .spyOn(ArcRotateCamera.prototype, "attachControl")
      .mockImplementation(() => {});
    const shader = vi.spyOn(Scene.prototype, "whenReadyAsync").mockResolvedValue();
    const surface = canvas as unknown as HTMLCanvasElement;
    let camera: ArcRotateCamera | undefined,
      leafTriangles = 0,
      earthTriangles = 0;
    firstFrame.set(surface, (scene) => {
      if (!(scene.activeCamera instanceof ArcRotateCamera)) return;
      camera = scene.activeCamera;
      beforeDraw = scans.length;
      leafTriangles = (scene.getMeshByName("leaf")?.getTotalIndices() ?? 0) / 3;
      earthTriangles = scene.meshes
        .filter((mesh) => mesh.name === "earth")
        .reduce((n, mesh) => n + mesh.getTotalIndices() / 3, 0);
    });
    let view: Awaited<ReturnType<typeof site.open>> | undefined;
    try {
      vi.stubGlobal("Worker", Transport);
      vi.stubGlobal("document", document);
      vi.stubGlobal("Option", Element);
      vi.stubGlobal(
        "window",
        Object.assign(new EventTarget(), { devicePixelRatio: 1, document, setTimeout }),
      );
      vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) =>
        setTimeout(() => {
          cb(performance.now());
        }, 0),
      );
      vi.stubGlobal("cancelAnimationFrame", clearTimeout);
      vi.stubGlobal(
        "ResizeObserver",
        class {
          constructor(fn: () => void) {
            resize = fn;
          }
          observe() {}
          disconnect() {}
        },
      );
      vi.doMock("@babylonjs/core/Engines/engine", async (actual) => ({
        ...(await actual<typeof BabylonEngineModule>()),
        Engine: HeadlessEngine,
      }));
      view = await site.open(
        { kind: "restored", journal },
        {
          canvas: surface,
          status: status as unknown as HTMLElement,
          step: step as unknown as HTMLButtonElement,
        },
        telemetry,
        attempt.signal,
      );
      if (!camera) throw Error("No real survey frame submitted");
      const measured = scans[0];
      if (!measured) throw Error("Missing full-skyline reference");
      if (process.env["SCEN_PROFILE_SITE"] === "1")
        console.info("headless-site-first-draw", {
          visibility,
          jobs,
          leaves: leafTriangles,
          road: measured.road,
          beforeDraw,
          scans: scans.map(({ vertices, timeMs }) => ({ vertices, timeMs })),
          phasesMs: Object.fromEntries(telemetry.durations),
        });
      expect(leafTriangles).toBeGreaterThan(1000);
      expect(measured.road).toBeGreaterThan(10);
      expect(earthTriangles).toBeGreaterThanOrEqual(measured.road);
      expect(measured.vertices).toBeGreaterThan(30000);
      expect(beforeDraw).toBe(1);
      expect(measured.aspect).toBe(visibility === "visible" ? 941 / 557 : 1);
      expect(dataset["visualReady"]).toBe("true");
      expect(camera.getTarget().asArray()).toEqual(measured.fit.center);
      expect(camera.radius).toBe(measured.fit.radius);
      expect(view.journal.head()).toBe(head);
      expect(jobs).toBeGreaterThan(0);
      expect(realms).toBe(1);
      expect(closed).toBe(1); // Initial verified receipt did not leave its Worker pinned for G.
      resize();
      expect(scans).toHaveLength(1);
      canvas.clientWidth = 371;
      canvas.clientHeight = 557;
      resize();
      const reframed = scans[1];
      if (!reframed) throw Error("Changed aspect did not refit");
      expect(scans).toHaveLength(2);
      expect(reframed.vertices).toBe(measured.vertices);
      expect(camera.getTarget().asArray()).toEqual(reframed.fit.center);
      expect(camera.radius).toBe(reframed.fit.radius);
      expect(reframed.aspect).toBe(371 / 557);
      expect(reframed.aspect).not.toBe(measured.aspect);
    } finally {
      view?.dispose();
      attempt.abort();
      firstFrame.delete(surface);
      shader.mockRestore();
      fit.mockRestore();
      originalAttach.mockRestore();
      vi.doUnmock("@babylonjs/core/Engines/engine");
      vi.unstubAllGlobals();
      await telemetry.shutdown();
    }
  },
  15000,
);

/** @param geometry - One exact materialization. @returns Content identity
 * of all typed streams, row/owner bounds, and material-local ranges. */
function meshIdentity(geometry: SiteGeometry): string {
  const hash = createHash("sha256");
  const { batches, ...header } = geometry;
  hash.update(canonicalJson(header));
  for (const { material, parts, positions, normals, colors, indices } of batches) {
    hash.update(canonicalJson([material, parts]));
    for (const view of [positions, normals, colors, indices]) {
      hash.update(String(view.byteLength) + ":");
      hash.update(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
    }
  }
  return hash.digest("hex");
}

/** @param geometry - Actual final typed arrays only, not temporary JS, heap or GPU.
 * @returns Bytes allocated by the final packing pass, including discarded pages. */
function typedBytes({ batches }: SiteGeometry) {
  return batches.reduce(
    (n, b) =>
      n +
      b.positions.byteLength +
      b.normals.byteLength +
      b.colors.byteLength +
      b.indices.byteLength,
    0,
  );
}

it("does not pack discarded wooded Standard bands before a zero-transfer split", async () => {
  const signal = new AbortController().signal;
  const journal = await mixedSurvey(signal);
  const exactHead = journal.head();
  const kit = await bundledSite();
  const { plan, request } = await restoreSite(journal, undefined, kit);
  const log = new HeadlessTelemetry("test.site-split-packing", false);
  const parent = log.start("test.site-row-packet"),
    trace = log.inject(parent);
  /** @param begin - First selected row. @param end - Exclusive row.
   * @param candidate - Exact plan or a shape-valid hard-road counterexample.
   * @returns Genuine installed Worker result after detached input encoding. */
  async function issue(begin: number, end: number, candidate = plan) {
    const packet = new TextEncoder().encode(
      canonicalJson({
        op: "geometry",
        catalog: exactHead.catalog,
        request,
        plan: candidate,
        detail: "near",
        begin,
        end,
        firstSurface: 0,
      }),
    ).buffer;
    const hash = await packetHash(packet);
    const job = structuredClone(
      { kind: "site.work" as const, version: 1 as const, trace, hash, packet },
      { transfer: [packet] },
    );
    expect(packet.byteLength).toBe(0);
    return executeSiteWork(job, log, signal);
  }
  /** @param begin - First selected row. @param end - Exclusive row.
   * @returns Actual typed bytes written by the installed emitter on an already
   * verified input. Count built-in conversions, not private builder methods. */
  async function measure(begin: number, end: number) {
    const floats = vi.spyOn(Float32Array, "from"),
      indices16 = vi.spyOn(Uint16Array, "from"),
      indices32 = vi.spyOn(Uint32Array, "from");
    try {
      const result = await issue(begin, end);
      const allocated = [
        ...floats.mock.results,
        ...indices16.mock.results,
        ...indices32.mock.results,
      ].reduce((sum, call) => sum + (call.type === "return" ? call.value.byteLength : 0), 0);
      return { result, allocated };
    } finally {
      floats.mockRestore();
      indices16.mockRestore();
      indices32.mockRestore();
    }
  }
  try {
    // Link the exact unchanged plan first. Its normal verification may have
    // packed small stock-only proofs, which are neither skipped nor counted.
    expect((await issue(5, 6)).transfer.length).toBeGreaterThan(0);
    const start = log.durations.get("site.worker") ?? 0;
    const { result: split, allocated: rejectedBytes } = await measure(0, plan.size);
    const workerMs = (log.durations.get("site.worker") ?? 0) - start;
    expect(split.output.value).toBe("split");
    expect(split.transfer).toHaveLength(0);
    const directPrefix = buildSiteGeometry(
      plan,
      "near",
      0,
      plan.size,
      { firstSurface: 0, maxBytes: siteOutputBytes },
      kit.stock,
    );
    expect(directPrefix.nextSurface).toBeGreaterThan(0);
    const before = typedBytes(directPrefix);
    expect(before).toBeGreaterThan(4 * 1024 * 1024);
    if (process.env["SCEN_PROFILE_SITE"] === "1")
      console.info("headless-site-row-split", { directBytes: before, rejectedBytes, workerMs });
    expect(rejectedBytes).toBe(0);

    const mid = plan.size >>> 1;
    for (const [begin, end] of [
      [0, mid],
      [mid, plan.size],
      [5, 6],
    ] as const) {
      const expected = buildSiteGeometry(
        plan,
        "near",
        begin,
        end,
        { firstSurface: 0, maxBytes: siteOutputBytes },
        kit.stock,
      );
      expect(expected.nextSurface).toBeUndefined();
      const { result: worker, allocated } = await measure(begin, end);
      expect(allocated).toBe(typedBytes(expected));
      expect(worker.transfer.reduce((sum, buffer) => sum + buffer.byteLength, 0)).toBe(allocated);
      const reply: unknown = structuredClone(worker.output.value, { transfer: worker.transfer });
      expect(worker.transfer.every((a) => !a.byteLength)).toBe(true);
      const geometry = geometryReply(reply);
      if (geometry === "split") throw Error("Fitting band did not arrive");
      expect(meshIdentity(geometry)).toBe(meshIdentity(expected));
    }

    // A single row must still produce its exact continuation cursor and
    // typed prefix under a smaller legal cap instead of reporting a split.
    const cap = { firstSurface: 0, maxBytes: 4096 };
    const legacy = buildSiteGeometry(plan, "near", 5, 6, cap, kit.stock);
    expect(legacy.nextSurface).toBeGreaterThan(0);
    const continued = buildSiteRowPage(plan, "near", 5, 6, cap, kit.stock);
    if (continued === "split") throw Error("Single-row cursor was discarded");
    expect(meshIdentity(continued)).toBe(meshIdentity(legacy));
    expect(() =>
      buildSiteRowPage(plan, "near", 0, 2, { firstSurface: 20_000_000, maxBytes: 4096 }, kit.stock),
    ).toThrow("Geometry page starts outside emitted stock");

    const station = 16 * plan.size;
    expect(plan.tiles[station]?.road).toBe(true);
    const invalid = {
      ...plan,
      tiles: plan.tiles.map((tile, i) => (i === station ? { ...tile, road: false } : tile)),
    };
    await expect(issue(0, plan.size, invalid)).rejects.toThrow("Unverified site recipe");
    expect(journal.head()).toBe(exactHead);
  } finally {
    log.finish(parent, "ok");
    await log.shutdown();
  }
}, 15000);
