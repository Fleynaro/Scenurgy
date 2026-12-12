import { shouldPresent } from "../rendering/presentation";
import type { GenerationDecision } from "@scenurgy/generation";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Engine } from "@babylonjs/core/Engines/engine";
import { mountAtmosphere } from "../rendering/atmosphere";
import { publishSkyControls } from "../rendering/atmosphere/controls";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Material } from "@babylonjs/core/Materials/material";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Scene } from "@babylonjs/core/scene";
import { surfaceCellMetres } from "@scenurgy/contracts";
import type { GroundViewpoint } from "@scenurgy/player-sdk";
import type { WorldSeed } from "@scenurgy/contracts";
import type { WorldJournal } from "@scenurgy/world";
import { planSurfaceDemand } from "@scenurgy/generation";
import type { OperationObservation, Telemetry } from "@scenurgy/telemetry";
import { createFlightView } from "../rendering/flight";
import { publishExtensionChoice } from "../rendering/flight/extension-choice";
import { terrainInspector } from "./rendering/inspection";
import { landscapeFootprint } from "./rendering/landscape-lease";
import { WindowHorizon } from "../rendering/atmosphere/horizon";
import { terrainRange, type TerrainFlightCompute } from "./rendering/flight-range";
import { prepareFlightLandscape } from "./generation/landscape-work";
import { bindTerrainCameraInput } from "./rendering/terrain-camera-input";
import { clampTerrainFocus, terrainWindowAt } from "./rendering/terrain-camera";
import type { TerrainWindowX } from "./rendering/terrain-camera";
import { terrainDomain } from "@scenurgy/nature-pack/elevation/terrain-design";
import { terrainWorkerSurvey } from "./generation/terrain-worker-survey";
import {
  createTerrainRegion,
  inspectTerrainRegion,
  readTerrainRegion,
  terrainCurrent,
} from "./terrain-region";
import type { GenerationEvidence } from "@scenurgy/generation/planning";
import type { ConfirmedRelief } from "@scenurgy/nature-pack/elevation/terrain-generation";
export { TerrainGenerationRefusal } from "./terrain-region";
import type { TerrainRootIdentity } from "./terrain-region";
import { prepareUplandEcology } from "./generation/terrain-ecology";
import { terrainShadows } from "./rendering/tree-shadows";
import { installTreeTile } from "./rendering/tree-lease";
import type { TreeTileLease } from "./rendering/tree-lease";
import { installWaterLayer } from "./rendering/terrain-water-view";
import { terrainContactResidency } from "./physics/terrain-contact-residency";
import type { ContactDemand } from "./physics/terrain-contact-residency";
import { enableTerrainPhysics, sampleWindowContacts } from "./physics/terrain-native-window";
import { decodeTerrainTile } from "./generation/terrain-work";
import type { TerrainWork, ViewTile } from "./generation/terrain-work";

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
    mesh.receiveShadows = true;
    mesh.setEnabled(false);
    return mesh;
  } catch (err) {
    mesh.dispose();
    throw err;
  }
}

/** Controls are supplied by the regular probe page. No renderer-specific fixture is spun up. */
export interface TerrainControls {
  readonly trace?: (decision: GenerationDecision) => void;
  readonly canvas: HTMLCanvasElement;
  readonly status: HTMLElement;
  readonly step: HTMLButtonElement;
  readonly inspect?: (evidence: GenerationEvidence) => void;
}

/** A browser entry can supply a recovered journal, or allocate a new root before admission. */
export type TerrainWindowSource =
  | { readonly kind: "fresh"; readonly identity?: TerrainRootIdentity; readonly command?: string }
  | {
      readonly kind: "restored";
      readonly journal: WorldJournal;
      readonly viewpoint?: GroundViewpoint;
    };

/**
 * Create one World-backed surface window. Visual readiness is independent from
 * the optional local Havok bodies; neither flag is a navigable-area certificate.
 * @param controls - Existing browser probe DOM owners.
 * @param seed - Seed admitted by the host's new-World form.
 * @param compute - Scoped worker port with optional bounded metadata backpressure.
 * @param telemetry - Common OpenTelemetry facade for worker and renderer spans.
 * @param signal - Page lifetime; also fences an in-flight upload or window swap.
 * @param source - A fresh root request, or a journal independently recovered before this call.
 */
export async function openTerrainWindow(
  { canvas, status, step, inspect, trace: reportDecision }: TerrainControls,
  seed: WorldSeed,
  compute: TerrainFlightCompute,
  telemetry: Telemetry,
  signal: AbortSignal,
  source: TerrainWindowSource = { kind: "fresh" },
) {
  const root = telemetry.start("terrain.viewer.open"),
    trace = telemetry.inject(root),
    parent = telemetry.extract(trace);
  let shut = () => {
    /* setup may fail before Babylon allocates anything */
  };
  let result: "ok" | "error" = "error";
  try {
    // Admission, speculative tile reads, and F11 verification all precede GPU allocation.
    // Releasing the page retires the attempt, even if a worker finishes after cancellation.
    let relief: ConfirmedRelief | undefined;
    const { journal, authority: a } =
      source.kind === "restored"
        ? { journal: source.journal, authority: await readTerrainRegion(source.journal) }
        : await createTerrainRegion(
            seed,
            { start: (n) => telemetry.observe(n, parent) },
            {
              signal,
              ...(inspect && {
                onRelief: (value: ConfirmedRelief) => {
                  relief = value;
                },
              }),
              ...(source.identity ? { identity: source.identity } : {}),
              ...(source.command !== undefined ? { command: source.command } : {}),
              ...(reportDecision && { trace: reportDecision }),
              observe: (n) => telemetry.observe(n, parent),
              survey: terrainWorkerSurvey(compute, seed, telemetry, trace),
            },
          );
    if (a.seed !== seed) throw new Error("Restored terrain seed does not match the selected world");
    if (inspect) {
      try {
        const evidence = await inspectTerrainRegion(journal, a, signal, relief);
        void Promise.resolve(evidence)
          .then(inspect)
          .catch(() => {});
      } catch {
        signal.throwIfAborted();
      }
    }
    // Expose exact resolved identity, not an inferred flag from the renderer.
    status.dataset.worldId = a.world;
    status.dataset.timeline = a.timeline;
    status.dataset.worldSeed = a.seed;
    status.dataset.worldSource = source.kind;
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
    scene.skipPointerMovePicking = true;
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
    // Orbit/zoom stay free. Translation is owned by the corridor controller
    // so an unbounded default pointer-pan cannot bypass its admission policy.
    camera.panningSensibility = 0;
    camera.attachControl(canvas, true);
    const finish = new PBRMaterial("upland", scene);
    finish.albedoColor = Color3.White();
    finish.roughness = 0.94;
    finish.metallic = 0;
    // One material is shared across the two optional closed pond meshes.
    // No transparent full-cell underlay or speculative water is emitted.
    const waterFinish = new PBRMaterial("upland-water", scene);
    waterFinish.albedoColor = new Color3(0.027, 0.2, 0.28);
    waterFinish.roughness = 0.19;
    waterFinish.metallic = 0;
    const waters: Mesh[] = [];
    const forests: TreeTileLease[] = [];
    const inspection = terrainInspector(forests),
      domain = terrainDomain();
    let disposed = false;
    const [landscape, physical] = await Promise.all([
      prepareFlightLandscape(a),
      terrainContactResidency({
        scene,
        authority: a,
        compute,
        trace,
        current: () => !disposed && !signal.aborted && terrainCurrent(journal, a),
        paint: nextPaint,
        observe: (phase) => telemetry.observe(phase, parent),
      }),
    ]);
    signal.throwIfAborted();
    status.dataset.flightStreaming = "false";
    const range = terrainRange({
      scene,
      ground: finish,
      water: waterFinish,
      source: a,
      landscape,
      // Keep one presentation budget for the range's lifetime. A validated
      // historical camera still binds its own v2 geometry, irrespective of
      // screen width. Both new allowances share the same growth catalogue.
      canopy: engine.getRenderWidth() < 850 ? "compact" : "full",
      // An older bookmark always wins over the optional launch preference.
      branching: new URLSearchParams(window.location?.search).get("trees") === "branching",
      compute,
      telemetry,
      trace,
      status,
      ...(source.kind === "restored" && source.viewpoint && { saved: source.viewpoint }),
      current: () => !disposed && !signal.aborted && terrainCurrent(journal, a),
      paint: nextPaint,
      pause: () => {
        flight?.abort();
      },
      hide: () => {
        clearContacts();
        baseVisible(false);
      },
      presentTrees,
      restore: () => {
        if (disposed) return;
        baseVisible(true);
        presentTrees(forests);
        status.dataset.residentTiles = String(active.length);
        settled = undefined;
        requestWindow(wanted);
      },
      clearSelection: () => {
        freeCamera.clearSelection();
      },
    });
    // Share the same horizontal mask with the active forest. The original
    // fixed survey borrows these finishes but never has a stream boundary.
    const footprint = () => range.visibleOrigin && landscapeFootprint;
    new WindowHorizon(finish, footprint);
    new WindowHorizon(waterFinish, footprint);
    // Only a displayed window changes the render origin. Keep cloud columns
    // stationary in logical metres, including at negative cell boundaries.
    const volume = { center: Vector3.Zero(), span: surfaceCellMetres };
    const atmosphere = mountAtmosphere(scene, {
      shadow: volume,
      seed,
      observe: (phase) => telemetry.observe(phase, parent),
      origin: () => {
        const centre = range.visibleOrigin;
        return centre ? [centre.x * surfaceCellMetres, 0, centre.z * surfaceCellMetres] : [0, 0, 0];
      },
    });
    atmosphere.reflectWater(waterFinish);
    const cast = terrainShadows(scene, atmosphere.sun, volume);
    /** @param visible - All and only the now-displayed tree owners.
     * One optical handoff per window, not one scan per camera frame. */
    function presentTrees(visible: readonly TreeTileLease[]): void {
      // A failed observation must not unwind a completed owner swap.
      let span: OperationObservation | undefined;
      try {
        span = telemetry.observe("terrain.trees.shadows", parent);
      } catch {
        // Keep the visual handoff even when the sink is unavailable.
      }
      const mode = cast(visible);
      try {
        span?.finish(mode === "Incomplete" ? "error" : "ok", mode, {
          "scenurgy.tree.pages": visible.reduce((sum, lease) => sum + lease.drawMeshes, 0),
          "scenurgy.tree.triangles": visible.reduce((sum, lease) => sum + lease.triangles, 0),
        });
      } catch {
        // The projection is independent of its telemetry sink.
      }
    }
    const freeCamera = createFlightView({
      scene,
      canvas,
      span:
        Math.max(domain.maxExclusive.x - domain.min.x, domain.maxExclusive.z - domain.min.z) *
        surfaceCellMetres,
      accepts: (mesh) => inspection.accepts(mesh) || range.inspection.accepts(mesh),
      resolve: (hit) => range.inspection.resolve(hit) ?? inspection.resolve(hit),
      expand: range.expand,
      observe: (phase) => telemetry.observe(phase, parent),
    });
    scene.onDisposeObservable.addOnce(publishSkyControls(freeCamera, atmosphere));
    scene.onDisposeObservable.addOnce(publishExtensionChoice(freeCamera, range.choice));
    let ecology: ReturnType<typeof prepareUplandEcology> | undefined;
    const forestCounts = () => ({
      treeInstances: forests.reduce((sum, l) => sum + l.instanceCount, 0),
      treeDrawMeshes: forests.reduce((sum, l) => sum + l.drawMeshes, 0),
      treeTriangles: forests.reduce((sum, l) => sum + l.triangles, 0),
    });
    const resize = new ResizeObserver(() => {
      engine.resize();
    });
    resize.observe(canvas);
    let active: Mesh[] = [],
      displayed: TerrainWindowX = -1,
      busy = false,
      presented = false,
      triangles = 0,
      gate = 0;
    let wanted: TerrainWindowX = -1,
      settled: TerrainWindowX | undefined,
      flight: AbortController | undefined,
      cameraX = 0,
      completedWindows = 0;
    const isDisposed = () => disposed;
    const input = bindTerrainCameraInput(
      canvas,
      (d) => {
        focus(cameraX + d);
      },
      () => scene.activeCamera === camera,
    );
    let orbitWindow: TerrainWindowX | undefined;
    scene.onActiveCameraChanged.add(() => {
      input.clear();
      if (disposed) return;
      if (scene.activeCamera !== camera) orbitWindow = wanted;
      else if (orbitWindow !== undefined) {
        requestWindow(orbitWindow);
        orbitWindow = undefined;
      }
    });
    let contacts: ContactDemand | undefined;
    const backend = enableTerrainPhysics(scene, () => !disposed && !signal.aborted);
    let contactHits = 0;
    const resetContactEvidence = () => {
      contactHits = 0;
      status.dataset.collisionReady = "false";
      status.dataset.residentBodies = "0";
      status.dataset.contactRayHits = "0";
    };
    const clearContacts = () => {
      const owned = contacts;
      contacts = undefined;
      owned?.release();
      resetContactEvidence();
    };
    const mark = (text: string) => {
      status.textContent = text;
    };
    // Keep the two source leases available for an immediate reset, but never display
    // or pick them in the rebased frame. Held contacts cannot follow a floating origin.
    function baseVisible(enabled: boolean) {
      for (const m of active) m.setEnabled(enabled);
      for (const m of waters) m.setEnabled(enabled);
      for (const f of forests) f.setEnabled(enabled);
    }
    const report = () => ({
      residentTiles: active.length,
      waterMeshes: waters.length,
      ...forestCounts(),
      waterTriangles: waters.reduce((n, m) => n + m.getTotalIndices() / 3, 0),
      windowX: displayed,
      triangles,
      cameraX,
      completedWindows,
      logicalRevision: journal.head().revision,
      recipe: a.pin,
      visualReady: !disposed && presented && active.length === 2,
      collisionReady: !disposed && !busy && contactHits === 2,
      residentBodies: contacts?.read()?.length ?? 0,
      contactRayHits: contactHits,
    });
    const dispose = () => {
      if (disposed) return;
      disposed = true;
      gate++;
      flight?.abort();
      freeCamera.dispose();
      input.dispose();
      step.removeEventListener("click", toggle);
      signal.removeEventListener("abort", dispose);
      step.disabled = true;
      step.hidden = true;
      resize.disconnect();
      engine.stopRenderLoop();
      clearContacts();
      void physical.close();
      for (const m of active) m.dispose();
      active = [];
      for (const water of waters.splice(0)) water.dispose();
      for (const forest of forests.splice(0)) forest.dispose();
      status.dataset.treeInstances = "0";
      status.dataset.treeDrawMeshes = "0";
      status.dataset.treeTriangles = "0";
      status.dataset.waterMeshes = "0";
      status.dataset.waterTriangles = "0";
      scene.dispose();
      engine.dispose();
      status.dataset.residentTiles = "0";
      status.dataset.visualReady = "false";
    };
    shut = dispose;
    signal.addEventListener("abort", dispose, { once: true });
    /** The old window remains installed until both replacement meshes are checked and ready to draw. */
    async function demand(x: TerrainWindowX, runSignal: AbortSignal) {
      if (disposed || busy) return;
      const ticket = ++gate,
        span = telemetry.start("terrain.viewer.demand", { "scenurgy.terrain.window_x": x }, parent);
      const ctx = telemetry.extract(telemetry.inject(span));
      const staged: Mesh[] = [];
      const stagedWater: Mesh[] = [];
      const stagedForests: TreeTileLease[] = [];
      let success = false;
      let swapped = false;
      busy = true;
      presented = false;
      step.disabled = true;
      status.dataset.visualReady = "false";
      status.dataset.collisionReady = "false";
      mark("Preparing terrain window");
      const current = () =>
        !disposed &&
        !runSignal.aborted &&
        wanted === x &&
        gate === ticket &&
        terrainCurrent(journal, a);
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
            resource: "scenery-v1",
            trace: telemetry.inject(span),
          };
          const reservation = {
            key: "terrain/" + String(c.x) + "/0/" + String(input.detail),
            priority: 10,
            signal: runSignal,
            reserveBytes: 512 * 1024,
          };
          const work = {
            input,
            decode: (v: unknown) => decodeTerrainTile(v, input),
            observe: () => telemetry.observe("terrain.worker.dispatch", ctx),
          };
          // Cold Restore skips the survey and reaches this serial, metadata-
          // only admission first. A previous view can release before its
          // charged encoder settles; borrowing must not turn that wait into
          // a permanent refusal or dispatch this superseded cell later.
          const tile = await (compute.submitDeferred
            ? compute.submitDeferred({
                ...reservation,
                small: true,
                prepare(credit) {
                  credit.throwIfAborted();
                  if (!current()) throw Error("Retired terrain demand");
                  return work;
                },
              })
            : compute.submit({ ...reservation, ...work }));
          if (!current()) throw new Error("Retired terrain projection");
          // Install at most one small tile per browser frame. No mesh is
          // marked visible just because its worker returned some buffers.
          await nextPaint(runSignal);
          if (!current()) throw new Error("Retired terrain upload");
          const m = installMesh(tile, scene, finish);
          staged.push(m);
          inspection.layers.set(m, {
            title: "Terrain surface",
            cell: tile.cell,
            material: finish.name,
          });
          if (!tile.lake) throw new Error("Missing terrain water diagnosis");
          const water = installWaterLayer(scene, waterFinish, tile.cell, tile.lake);
          if (water) {
            stagedWater.push(water);
            inspection.layers.set(water, {
              title: "Standing water",
              cell: tile.cell,
              material: waterFinish.name,
              ...(tile.lake.kind === "WaterMesh" && { areaM2: tile.lake.areaM2 }),
            });
          }
          // Bind the host's independent expected owner and dry-preview mask;
          // the worker cannot confer mechanical or World authority on a tree.
          const projection = await (ecology ??= prepareUplandEcology(a, (name) =>
            telemetry.observe(name, ctx),
          ));
          if (!current()) throw new Error("Retired terrain ecology");
          if (projection)
            stagedForests.push(
              installTreeTile(scene, tile.forest, projection.expected(c), {
                maxInstances: 20,
                maxTriangles: 2560,
                observe: (name) => telemetry.observe(name, ctx),
              }),
            );
          else if (tile.forest !== null)
            throw new Error("Unsupported ecology without an admitted mask");
          n += m.getTotalIndices() / 3;
        }
        for (const m of staged) await compile(m, finish, runSignal);
        for (const m of stagedWater) await compile(m, waterFinish, runSignal);
        // Compilation starts while the new tree prototypes are still hidden;
        // a deadline yields to the old window instead of advertising mere allocation.
        const deadline = performance.now() + 12000;
        while (stagedForests.some((lease) => !lease.isReady())) {
          if (!current() || performance.now() >= deadline)
            throw new Error("Terrain tree shader unavailable");
          await nextPaint(runSignal);
        }
        if (!current()) throw new Error("Retired terrain activation");
        // An attempted destination is not the installed window. Invalidate
        // that witness only at the ownership swap, before touching its native
        // pair. After this barrier a cancellation must not reuse the old view.
        swapped = true;
        settled = undefined;
        // The middle cell keeps its exact native lease even when its visual
        // LOD changes. Withdraw old-only coverage before exposing the new view.
        if (contacts) contacts = physical.replace(list.cells, runSignal, contacts);
        resetContactEvidence();
        for (const m of staged) m.setEnabled(true);
        for (const m of stagedWater) m.setEnabled(true);
        for (const f of stagedForests) f.setEnabled(true);
        for (const f of forests.splice(0)) f.dispose();
        forests.push(...stagedForests.splice(0));
        for (const m of waters.splice(0)) m.dispose();
        waters.push(...stagedWater.splice(0));
        for (const m of active) m.dispose();
        active.splice(0, active.length, ...staged.splice(0));
        presentTrees(forests);
        displayed = x;
        triangles = n;
        scene.render();
        await nextPaint(runSignal);
        if (!current()) throw new Error("Retired terrain paint");
        status.dataset.residentTiles = String(active.length);
        status.dataset.triangles = String(n);
        status.dataset.waterMeshes = String(waters.length);
        status.dataset.waterTriangles = String(
          waters.reduce((n, m) => n + m.getTotalIndices() / 3, 0),
        );
        span.setAttribute("scenurgy.terrain.water_meshes", waters.length);
        const treeCounts = forestCounts();
        status.dataset.treeInstances = String(treeCounts.treeInstances);
        status.dataset.treeDrawMeshes = String(treeCounts.treeDrawMeshes);
        status.dataset.treeTriangles = String(treeCounts.treeTriangles);
        span.setAttribute("scenurgy.terrain.tree_instances", treeCounts.treeInstances);
        status.dataset.windowX = String(x);
        status.dataset.worldRevision = String(a.revision);
        status.dataset.recipe = a.pin;
        presented = true;
        status.dataset.visualReady = "true";
        mark("Terrain visible; preparing static contact");
        // A missing WASM backend must not take down GPU rendering. Keep the
        // collision flag false until both *current* leases pass independent rays.
        if ((await backend) && current()) {
          try {
            const demand = (contacts ??= physical.acquire(list.cells, runSignal));
            const ready = demand && (await demand.ready) === "Ready";
            const members = ready && demand.read();
            if (!members || !current()) throw new Error("Retired terrain contact window");
            contactHits = sampleWindowContacts(scene, members);
            if (contactHits !== 2) throw new Error("Incomplete native terrain contact");
          } catch {
            clearContacts();
            if (current()) telemetry.log("warn", "terrain.viewer.contact-unavailable", span);
          }
        }
        if (!current()) throw new Error("Retired terrain window");
        const residentBodies = contacts?.read()?.length ?? 0;
        status.dataset.collisionReady = String(contactHits === 2);
        status.dataset.residentBodies = String(residentBodies);
        status.dataset.contactRayHits = String(contactHits);
        span.setAttribute("scenurgy.terrain.contact_bodies", residentBodies);
        step.textContent = x === -1 ? "View eastern terrain" : "View western terrain";
        step.hidden = false;
        telemetry.log("debug", "terrain.viewer.window-ready", span);
        span.setAttribute("scenurgy.terrain.resident_tiles", active.length);
        span.setAttribute("scenurgy.terrain.triangles", n);
        completedWindows++;
        status.dataset.completedWindows = String(completedWindows);
        success = true;
        mark(contactHits === 2 ? "Terrain ready" : "Terrain visible; static contact unavailable");
      } finally {
        for (const m of staged) m.dispose();
        for (const m of stagedWater) m.dispose();
        for (const f of stagedForests) f.dispose();
        busy = false;
        step.disabled = disposed;
        if (runSignal.aborted && !isDisposed()) {
          if (swapped || !terrainCurrent(journal, a)) {
            // A partial swap or expired source has no previous exact pair to
            // restore. The next live attempt independently rebuilds coverage.
            settled = undefined;
            clearContacts();
            presented = false;
            status.dataset.visualReady = "false";
          } else {
            // Only staging was cancelled. No visible tile or static contact
            // changed hands. Preserve them even if a newer uncovered request
            // follows; expose readiness again only on an exact covered return.
            presented = settled !== undefined && active.length === 2;
            if (presented && settled === wanted && !range.active) {
              if (contactHits === 2 && contacts?.read()?.length !== 2) clearContacts();
              status.dataset.visualReady = "true";
              status.dataset.collisionReady = String(contactHits === 2);
              mark(
                contactHits === 2 ? "Terrain ready" : "Terrain visible; static contact unavailable",
              );
            }
          }
        }
        telemetry.finish(span, runSignal.aborted ? "cancelled" : success ? "ok" : "error");
      }
    }
    /** Keep at most one in-flight transaction and one desired scalar. No input
     * event appends jobs. A stale reply cannot activate: both the signal and
     * the live desired window are checked around each async boundary. */
    async function reconcile(): Promise<void> {
      if (flight || disposed) return;
      while (!isDisposed() && !range.active && settled !== wanted) {
        const x = wanted;
        const ticket = new AbortController();
        flight = ticket;
        // A pending ticket does not retire the installed pair. The demand
        // clears its settled marker only if the visual/native swap starts.
        try {
          await demand(x, ticket.signal);
          if (!ticket.signal.aborted) settled = x;
        } catch (error) {
          if (!ticket.signal.aborted) throw error;
        } finally {
          flight = undefined;
        }
      }
    }
    /** @param next - Bounded residency demand from the active camera. Both modes share the
     * same supersession fence and at most two resident tiles. */
    function requestWindow(next: TerrainWindowX): void {
      if (next !== wanted) {
        wanted = next;
        flight?.abort();
      } else if (settled === wanted || flight) return;
      void reconcile().catch(() => {
        if (!disposed) mark("Terrain window unavailable");
      });
    }
    function focus(metres: number): void {
      if (disposed || scene.activeCamera !== camera) return;
      cameraX = clampTerrainFocus(metres);
      camera.target.x = cameraX;
      status.dataset.cameraX = cameraX.toFixed(2);
      requestWindow(terrainWindowAt(cameraX, wanted));
    }
    function toggle() {
      focus(wanted === -1 ? surfaceCellMetres : 0);
    }
    status.dataset.cameraX = "0.00";
    step.addEventListener("click", toggle);
    await reconcile();
    signal.throwIfAborted();
    engine.runRenderLoop(() => {
      if (!disposed && shouldPresent(canvas)) {
        if (freeCamera.active && scene.activeCamera && !range.active) {
          const next = terrainWindowAt(scene.activeCamera.position.x, wanted);
          if (next !== wanted) requestWindow(next);
        } else input.frame(engine.getDeltaTime());
        scene.render();
      }
    });
    result = "ok";
    return { dispose, snapshot: report, journal, flight: freeCamera, viewpoint: range.viewpoint };
  } catch (error) {
    shut();
    throw error;
  } finally {
    telemetry.finish(root, signal.aborted ? "cancelled" : result);
  }
}
