// Import concrete Babylon modules rather than its all-feature barrel: the first
// probe must not pull unrelated renderers and builders into the startup bundle.
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { parseDurableId, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { BodyRecipe, LocalPose, PrimitiveShape } from "@scenurgy/asset-sdk";
import { createUprightSweep } from "../physics/capsule-sweep";
import type { CapsuleSweepResult } from "../physics/capsule-sweep";
import { createSolidRayQuery } from "../physics/physical-ray";
import type { SolidRayResult } from "../physics/physical-ray";
import { activateSolidBody } from "../physics/primitive-physics";
import type { PhysicalConstruction, SolidBodyLease } from "../physics/primitive-physics";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import HavokPhysics from "@babylonjs/havok";
import type { Telemetry } from "@scenurgy/telemetry";
import { bindGltfDataMaps, makeDataSwatch } from "../rendering/pbr-data-maps";
import { FrameWindow, LongTaskCounter } from "./performance-probe";
import type { FrameSnapshot, LongTaskSnapshot } from "./performance-probe";

/** Reference data follows the same physical ABI as a generated asset.
 * @param shape - Independent analytic geometry, not inferred from the render mesh.
 * @param body - Explicit mass and motion policy.
 */
function referenceBody(shape: PrimitiveShape, body: BodyRecipe): PhysicalConstruction {
  const id = parseLocalId("surface", "");
  const pose: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
  return {
    parts: [{ id, type: parseSymbol("fixture:surface", ""), pose }],
    body,
    colliders: [{ id: parseLocalId("volume", ""), part: id, response: "solid", shape, pose }],
  };
}

/** On-demand reference workload evidence, not a mobile performance certification. */
export interface SceneSnapshot {
  /** Recent frame interval distribution. */
  readonly frames: FrameSnapshot;
  /** Main-thread long tasks if available. */
  readonly longTasks: LongTaskSnapshot;
  /** Actual scene mesh count. */
  readonly meshes: number;
  /** Actual scene material count. */
  readonly materials: number;
  /** Dynamic sphere center in meters, measured from the simulated mesh. */
  readonly sphereY: number;
  /** Physical surface crossing measured on demand; not a camera or semantic pick. */
  readonly supportRay: SolidRayResult;
  /** Horizontal upright-body clearance sample in this isolated physical frame. */
  readonly solidSweep: CapsuleSweepResult;
}

/** A live renderer probe; owning client must dispose it exactly once. */
export interface SceneProbe {
  /** Release render loop, observer and Babylon scene/engine resources. */
  readonly dispose: () => void;
  /** Snapshot live resource and timing counters on demand. */
  readonly snapshot: () => SceneSnapshot;
}

/**
 * Initialize actual WebGL and Physics V2, rather than substituting NullEngine.
 * This is a reference swatch, not a world builder or release-quality content.
 * @param canvas - Client-owned canvas.
 * @param telemetry - Diagnostic facade.
 * @returns A ready, rendered probe with an explicit cleanup handle.
 */
export async function createSceneProbe(canvas: HTMLCanvasElement, telemetry: Telemetry): Promise<SceneProbe> {
  const span = telemetry.start("renderer.initialize");
  let engine: Engine | undefined;
  let scene: Scene | undefined;
  let outcome: "ok" | "error" = "error";
  let longTasks: LongTaskCounter | undefined;
  let shadows: ShadowGenerator | undefined;
  const leases: SolidBodyLease[] = [];
  let sweepLease: ReturnType<typeof createUprightSweep> | undefined;
  try {
    engine = new Engine(canvas, true, { preserveDrawingBuffer: true });
    scene = new Scene(engine);
    // Authoring and spatial kernels use a right-handed coordinate system in meters.
    scene.useRightHandedSystem = true;
    scene.clearColor = new Color4(0.065, 0.085, 0.12, 1);
    const havok = await HavokPhysics();
    if (!scene.enablePhysics(new Vector3(0, -9.81, 0), new HavokPlugin(true, havok))) {
      throw new Error("Physics V2 initialization rejected");
    }
    const camera = new ArcRotateCamera("reference-camera", -Math.PI / 2.5, Math.PI / 3, 8, new Vector3(0, 0.7, 0), scene);
    camera.attachControl(canvas, true);
    const fill = new HemisphericLight("fill", new Vector3(0, 1, 0), scene);
    fill.intensity = 0.9;
    const key = new DirectionalLight("key", new Vector3(-1, -2, 1), scene);
    key.intensity = 3;
    key.position = new Vector3(3, 6, -3);
    // Fixed finite projection includes both the falling caster and receiving floor.
    key.shadowFrustumSize = 12;
    key.shadowMinZ = 0.1;
    key.shadowMaxZ = 30;

    // A finite-thickness floor avoids a degenerate zero-height box collider.
    const ground = CreateBox("reference-ground", { width: 12, depth: 12, height: 0.2 }, scene);
    ground.position.y = -0.1;
    const groundMaterial = new PBRMaterial("matte-ground", scene);
    groundMaterial.albedoColor = new Color3(0.22, 0.27, 0.32);
    groundMaterial.roughness = 0.85;
    groundMaterial.metallic = 0;
    ground.material = groundMaterial;
    ground.receiveShadows = true;
    // Explicit shapes prove the rendering mesh is not implicitly a collider.
    leases.push(activateSolidBody(
      ground,
      referenceBody({ kind: "box", size: [12, 0.2, 12] }, { kind: "static" }),
      2, telemetry.observe("physics.activate", telemetry.extract(telemetry.inject(span))),
    ));
    const sphere = CreateSphere("reference-sphere", { diameter: 1.4, segments: 32 }, scene);
    sphere.position.y = 2;
    const material = new PBRMaterial("reference-copper", scene);
    material.albedoColor = new Color3(0.78, 0.32, 0.16);
    // Preserve the reference sphere's effective factors while exercising
    // the real glTF packing path. R=0.2 is deliberately *not* bound to AO;
    // treating every metallic-roughness map as ORM would darken the sphere.
    const dataSwatch = makeDataSwatch(scene, [51, 153, 204, 17]);
    material.roughness = 0.32 / 0.6;
    material.metallic = 0.65 / 0.8;
    bindGltfDataMaps(material, sphere, { mr: dataSwatch });
    span.setAttribute("scenurgy.material.data_samplers", 1);
    sphere.material = material;
    // Use real light-driven contact shading rather than a painted floor decal.
    const shadow = new ShadowGenerator(1024, key);
    shadows = shadow;
    shadow.addShadowCaster(sphere);
    shadow.usePoissonSampling = true;
    shadow.bias = 0.0005;
    shadow.normalBias = 0.02;
    shadow.setDarkness(0.1);
    leases.push(activateSolidBody(
      sphere,
      referenceBody({ kind: "sphere", radius: 0.7 }, { kind: "dynamic", mass: 1, centre: [0, 0, 0] }),
      2, telemetry.observe("physics.activate", telemetry.extract(telemetry.inject(span))),
    ));

    const ownedEngine = engine;
    const ownedScene = scene;
    const frame = parseDurableId("fixture:physics", "");
    const bounds = { min: [-6, -1, -6], max: [6, 5, 6] } as const;
    const floorBody = ground.physicsBody, ballBody = sphere.physicsBody;
    if (!floorBody || !ballBody) throw Error("Incomplete physics probe");
    const owners = new Map([
      [floorBody, parseDurableId("fixture:floor", "")],
      [ballBody, parseDurableId("fixture:sphere", "")],
    ]);
    // This isolated scene contains exactly two fully installed bodies. In a
    // streamed World the same certificate must come from physical residency.
    let tick = 0;
    const tickObserver = ownedScene.onAfterPhysicsObservable.add(() => { tick += 1; });
    const currentDomain = () => ({ frame, epoch: 1, tick, covered: bounds, owners });
    const ray = createSolidRayQuery(ownedScene, currentDomain, 8, 1e-5);
    const sweep = createUprightSweep(ownedScene, currentDomain, {
      radius: 0.2, height: 1, maxDistance: 8, endpointError: 1e-5,
    });
    sweepLease = sweep;
    await ownedScene.whenReadyAsync();
    const frames = new FrameWindow();
    const tasks = new LongTaskCounter();
    longTasks = tasks;
    ownedEngine.runRenderLoop(() => { frames.record(performance.now()); ownedScene.render(); });
    const observer = new ResizeObserver(() => { ownedEngine.resize(); });
    observer.observe(canvas);
    let disposed = false;
    outcome = "ok";
    telemetry.log("info", "renderer.physics-ready", span);
    return {
      snapshot: () => ({ frames: frames.snapshot(), longTasks: tasks.snapshot(), meshes: ownedScene.meshes.length,
        materials: ownedScene.materials.length, sphereY: sphere.position.y,
        supportRay: ray({ frame, epoch: 1, tick, from: [2, 3, 2], to: [2, -0.8, 2] }),
        // The short actor clears the floor but intersects the settled sphere.
        solidSweep: sweep.check({ frame, epoch: 1, tick, from: [-2, 0.8, 0], to: [2, 0.8, 0] },
          telemetry.observe("physics.sweep")) }),
      dispose: () => {
        if (disposed) return;
        disposed = true;
        observer.disconnect();
        ownedScene.onAfterPhysicsObservable.remove(tickObserver);
        tasks.dispose();
        ownedEngine.stopRenderLoop();
        sweep.dispose();
        shadow.dispose();
        for (const lease of leases) lease.dispose();
        ownedScene.dispose();
        ownedEngine.dispose();
      },
    };
  } catch (error) {
    // Initialization can fail after allocating WebGL or a physics plugin.
    longTasks?.dispose();
    sweepLease?.dispose();
    shadows?.dispose();
    for (const lease of leases) lease.dispose();
    scene?.dispose();
    engine?.dispose();
    throw error;
  } finally {
    telemetry.finish(span, outcome);
  }
}
