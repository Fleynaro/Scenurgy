import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Engine } from "@babylonjs/core/Engines/engine";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Material } from "@babylonjs/core/Materials/material";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Scene } from "@babylonjs/core/scene";
import { surfaceCellMetres } from "@scenurgy/contracts";
import type { WorldSeed } from "@scenurgy/contracts";
import { planSurfaceDemand } from "@scenurgy/generation";
import type { Telemetry } from "@scenurgy/telemetry";
import type { ComputePool } from "./compute-pool";
import { terrainDomain } from "./terrain-design";
import { createTerrainRegion, terrainCurrent } from "./terrain-region";
import { decodeTerrainTile } from "./terrain-work";
import type { TerrainWork, ViewTile } from "./terrain-work";

/** Bound the orchestration wait even when the browser starts hiding frames. */
function nextPaint(signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const abort = () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      reject(new Error("Terrain frame interrupted"));
    };
    const raf = requestAnimationFrame(() => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      resolve();
    });
    const timer = setTimeout(abort, 10000);
    signal.addEventListener("abort", abort, { once: true });
  });
}

/** Reject on cancellation or deadline even if a browser shader no longer signals completion. */
function compile(mesh: Mesh, material: PBRMaterial, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const release = () => {
      clearTimeout(timeout);
      signal.removeEventListener("abort", abort);
    };
    const abort = () => {
      release();
      reject(new Error("Terrain shader interrupted"));
    };
    const timeout = setTimeout(abort, 12000);
    signal.addEventListener("abort", abort, { once: true });
    material.forceCompilationAsync(mesh).then(
      () => {
        release();
        resolve();
      },
      (error: unknown) => {
        release();
        reject(error instanceof Error ? error : new Error("Terrain shader compilation failed"));
      },
    );
  });
}

/** Physical quantities stay in the worker buffers; these colors only visualize altitude/slope. */
function installMesh(tile: ViewTile, scene: Scene, ground: PBRMaterial): Mesh {
  const mesh = new Mesh("terrain:" + String(tile.cell.x) + ":" + String(tile.detail), scene);
  try {
    const g = new VertexData();
    g.positions = tile.positions;
    g.normals = tile.normals;
    g.indices = tile.indices;
    const colors = new Float32Array((tile.positions.length / 3) * 4);
    for (let i = 0, v = 0; i < tile.positions.length; i += 3, v += 4) {
      const h = tile.positions[i + 1] ?? 0,
        up = tile.normals[i + 1] ?? 1;
      const slope = Math.min(1, Math.max(0, (1 - up) * 3.5)),
        height = Math.min(1, Math.max(0, (h + 12) / 28));
      // Green lowlands, pale dry upper slopes and exposed stone: a continuous
      // frame-space treatment so a change of grid resolution never paints a stripe.
      colors[v] = 0.13 + height * 0.26 + slope * 0.12;
      colors[v + 1] = 0.23 + height * 0.16 + slope * 0.025;
      colors[v + 2] = 0.075 + height * 0.1 + slope * 0.125;
      colors[v + 3] = 1;
    }
    g.colors = colors;
    g.applyToMesh(mesh, false);
    mesh.position.set(tile.cell.x * surfaceCellMetres, 0, tile.cell.z * surfaceCellMetres);
    mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
    mesh.material = ground;
    mesh.setEnabled(false);
    return mesh;
  } catch (err) {
    mesh.dispose();
    throw err;
  }
}

/** Controls are supplied by the regular probe page. No renderer-specific fixture is spun up. */
export interface TerrainControls {
  readonly canvas: HTMLCanvasElement;
  readonly status: HTMLElement;
  readonly step: HTMLButtonElement;
}

/**
 * Create one World-backed, visual-only surface window. The user can demand the
 * adjacent bounded window; gameplay never receives a collision-ready signal.
 * @param controls - Existing browser probe DOM owners.
 * @param seed - Seed admitted by the host's new-World form.
 * @param compute - One shared worker slot, owned and disposed by the page.
 * @param telemetry - Common OpenTelemetry facade for worker and renderer spans.
 * @param signal - Page lifetime; also fences an in-flight upload or window swap.
 */
export async function openTerrainWindow(
  { canvas, status, step }: TerrainControls,
  seed: WorldSeed,
  compute: ComputePool,
  telemetry: Telemetry,
  signal: AbortSignal,
) {
  const root = telemetry.start("terrain.viewer.open"),
    trace = telemetry.inject(root),
    parent = telemetry.extract(trace);
  let shut = () => {
    /* setup may fail before Babylon allocates anything */
  };
  let result: "ok" | "error" = "error";
  try {
    const { journal, authority: a } = await createTerrainRegion(seed, {
      start: (n) => telemetry.observe(n, parent),
    });
    signal.throwIfAborted();
    const engine = new Engine(canvas, true, { preserveDrawingBuffer: true });
    shut = () => {
      engine.dispose();
    };
    const scene = new Scene(engine);
    shut = () => {
      scene.dispose();
      engine.dispose();
    };
    scene.useRightHandedSystem = true;
    scene.clearColor = new Color4(0.72, 0.81, 0.86, 1);
    const camera = new ArcRotateCamera(
      "relief-view",
      -1.28,
      0.9,
      156,
      new Vector3(0, 0, 32),
      scene,
    );
    camera.minZ = 0.4;
    camera.maxZ = 700;
    camera.lowerRadiusLimit = 40;
    camera.upperRadiusLimit = 240;
    camera.lowerBetaLimit = 0.18;
    camera.upperBetaLimit = 1.45;
    camera.attachControl(canvas, true);
    const sky = new HemisphericLight("sky", new Vector3(0, 1, 0), scene);
    sky.intensity = 0.88;
    const sun = new DirectionalLight("afternoon", new Vector3(0.63, -0.65, 0.32), scene);
    sun.intensity = 1.5;
    const finish = new PBRMaterial("upland", scene);
    finish.albedoColor = Color3.White();
    finish.roughness = 0.94;
    finish.metallic = 0;
    const resize = new ResizeObserver(() => {
      engine.resize();
    });
    resize.observe(canvas);
    let active: Mesh[] = [],
      disposed = false,
      displayed: -1 | 0 = -1,
      busy = false,
      triangles = 0,
      gate = 0;
    const mark = (text: string) => {
      status.textContent = text;
    };
    const report = () => ({
      residentTiles: active.length,
      windowX: displayed,
      triangles,
      logicalRevision: journal.head().revision,
      recipe: a.pin,
      visualReady: !disposed && !busy && active.length === 2,
      collisionReady: false,
    });
    const dispose = () => {
      if (disposed) return;
      disposed = true;
      gate++;
      step.removeEventListener("click", toggle);
      signal.removeEventListener("abort", dispose);
      step.disabled = true;
      step.hidden = true;
      resize.disconnect();
      engine.stopRenderLoop();
      for (const m of active) m.dispose();
      active = [];
      scene.dispose();
      engine.dispose();
      status.dataset.residentTiles = "0";
      status.dataset.visualReady = "false";
    };
    shut = dispose;
    signal.addEventListener("abort", dispose, { once: true });
    /** The old window remains installed until both replacement meshes are checked and ready to draw. */
    async function demand(x: -1 | 0) {
      if (disposed || busy) return;
      const ticket = ++gate,
        span = telemetry.start("terrain.viewer.demand", {}, parent);
      const ctx = telemetry.extract(telemetry.inject(span));
      const staged: Mesh[] = [];
      let success = false;
      busy = true;
      step.disabled = true;
      status.dataset.visualReady = "false";
      mark("Preparing terrain window");
      const current = () =>
        !disposed && !signal.aborted && gate === ticket && terrainCurrent(journal, a);
      try {
        const list = planSurfaceDemand(
          terrainDomain(),
          [
            { x, z: 0 },
            { x: x + 1, z: 0 },
          ],
          0,
          { maxInputs: 2, maxVisits: 2, maxCells: 2, observe: (n) => telemetry.observe(n, ctx) },
        );
        if (list.kind !== "Planned" || list.cells.length !== 2)
          throw new Error("Terrain demand outside committed region");
        let n = 0;
        for (const c of list.cells) {
          const input: TerrainWork = {
            kind: "terrain.tile",
            version: 1,
            seed: a.seed,
            catalog: a.catalog,
            pin: a.pin,
            cell: { x: c.x, z: c.z },
            detail: c.x === x ? 16 : 8,
            trace: telemetry.inject(span),
          };
          const tile = await compute.submit({
            key: "terrain/" + String(c.x) + "/0/" + String(input.detail),
            priority: 10,
            input,
            signal,
            reserveBytes: 128 * 1024,
            decode: (v) => decodeTerrainTile(v, input),
            observe: () => telemetry.observe("terrain.worker.dispatch", ctx),
          });
          if (!current()) throw new Error("Retired terrain projection");
          // Install at most one small tile per browser frame. No mesh is
          // marked visible just because its worker returned some buffers.
          await nextPaint(signal);
          if (!current()) throw new Error("Retired terrain upload");
          const m = installMesh(tile, scene, finish);
          staged.push(m);
          n += m.getTotalIndices() / 3;
        }
        for (const m of staged) await compile(m, finish, signal);
        if (!current()) throw new Error("Retired terrain activation");
        for (const m of staged) m.setEnabled(true);
        for (const m of active) m.dispose();
        active.splice(0, active.length, ...staged.splice(0));
        displayed = x;
        triangles = n;
        camera.setTarget(new Vector3((x + 1) * surfaceCellMetres, 0, surfaceCellMetres / 2));
        scene.render();
        await nextPaint(signal);
        if (!current()) throw new Error("Retired terrain paint");
        status.dataset.residentTiles = String(active.length);
        status.dataset.triangles = String(n);
        status.dataset.windowX = String(x);
        status.dataset.worldRevision = String(a.revision);
        status.dataset.recipe = a.pin;
        status.dataset.visualReady = "true";
        status.dataset.collisionReady = "false";
        step.textContent = x === -1 ? "View eastern terrain" : "View western terrain";
        step.hidden = false;
        telemetry.log("debug", "terrain.viewer.window-ready", span);
        span.setAttribute("scenurgy.terrain.resident_tiles", active.length);
        span.setAttribute("scenurgy.terrain.triangles", n);
        success = true;
        mark("Terrain ready");
      } finally {
        for (const m of staged) m.dispose();
        busy = false;
        step.disabled = disposed;
        telemetry.finish(span, signal.aborted ? "cancelled" : success ? "ok" : "error");
      }
    }
    function toggle() {
      void demand(displayed === -1 ? 0 : -1).catch(() => {
        if (!disposed) mark("Terrain window unavailable");
      });
    }
    step.addEventListener("click", toggle);
    await demand(-1);
    signal.throwIfAborted();
    engine.runRenderLoop(() => {
      if (!disposed) scene.render();
    });
    result = "ok";
    return { dispose, snapshot: report };
  } catch (error) {
    shut();
    throw error;
  } finally {
    telemetry.finish(root, signal.aborted ? "cancelled" : result);
  }
}
