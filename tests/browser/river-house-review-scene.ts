import { Camera } from "@babylonjs/core/Cameras/camera";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Ray } from "@babylonjs/core/Culling/ray";
import { Engine } from "@babylonjs/core/Engines/engine";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { installRiverHouseRender } from "../../apps/client/river-site/house/river-house-render";
import {
  installedRiverHouseSite,
  restoreRiverHouseSite,
  riverHouseSiteDraft,
  riverHouseSiteGeneration,
} from "../../apps/client/river-site/river-site-generation";

export type HouseReviewView =
  | "Site"
  | "Entrance"
  | "Perspective"
  | "West"
  | "North"
  | "East"
  | "South";

/** Generate through the public semantic gateway, discard the live buffers, and feed a new
 * journal solely from its event/receipt prefix. A scene secretly assembled from preset geometry
 * would be unable to demonstrate that the rendered door belongs to the published house.
 * @param setbackM - Minimum plot-to-water edge distance in metres, selects one of two authorized pairs.
 * @returns Coldly restored, independently checked render buffers + actual command binding count. */
async function recoverSite(setbackM: number) {
  const signal = new AbortController().signal,
    { catalog } = await installedRiverHouseSite();
  const genesis = {
    world: parseDurableId("house-review:world", ""),
    timeline: parseDurableId("house-review:main", ""),
    seed: parseWorldSeed(41017),
    catalog,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(genesis),
    run = await riverHouseSiteGeneration(journal);
  const accepted = await run.handle(riverHouseSiteDraft(journal.head(), setbackM), signal);
  if (accepted.kind !== "Committed")
    throw new Error("House review requires a real five-role commit: " + accepted.kind);
  const cold = WorldJournal.recover(
    genesis,
    structuredClone({
      head: journal.head(),
      batches: journal.batches(undefined, 2),
      receipts: journal.commandReceipts(undefined, 2),
    }),
  );
  const site = await restoreRiverHouseSite(cold, signal);
  if (!site) throw new Error("Cannot render a house missing from its saved revision");
  return { site, bindings: Object.keys(accepted.outcome.bindings).length };
}

/**
 * Start a test-only WebGL venue. No styling geometry, mock river, duplicate shell or test endpoint
 * enters the client bundle. The camera is not an actor; geometric picks are not player navigation.
 * @param setbackM - Canonical length in metres requested by this independent reference run.
 * @returns Deterministic cameras, actual ray/draw evidence and an explicit resource barrier.
 */
async function openReview(setbackM: number) {
  const { site, bindings } = await recoverSite(setbackM),
    canvas = document.querySelector("canvas");
  if (!canvas) throw new Error("Missing river house review canvas");
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: true }),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.clearColor = new Color4(0.76, 0.82, 0.83, 1);
  // This deep-import fixture does not ship the unused StandardMaterial implementation. Register
  // an explicit host-owned fallback before taking the baseline; its lifetime is not the lease's.
  scene.defaultMaterial = new PBRMaterial("review-fallback", scene);
  const beforeMaterials = scene.materials.length;
  const beforeMulti = scene.multiMaterials.length;
  const camera = new TargetCamera("house-inspection", new Vector3(0, 14, -25), scene);
  camera.minZ = 0.08;
  camera.maxZ = 250;
  camera.fov = 0.59;
  const sky = new HemisphericLight("sky", new Vector3(0, 1, 0), scene);
  sky.intensity = 0.82;
  sky.diffuse = new Color3(0.86, 0.92, 1);
  sky.groundColor = new Color3(0.22, 0.22, 0.19);
  // Exercise independent exporter failures on the two accepted sites: neither starting nor
  // finishing an optional diagnostic can block a visible frame or leak its owned resources.
  const lease = installRiverHouseRender(scene, site, () => {
      if (setbackM === 8) throw new Error("Injected observer startup outage");
      return {
        finish: () => {
          throw new Error("Injected observer export outage");
        },
      };
    }),
    pose = site.house.siting.pose;
  const west = pose.westMm / 1000,
    floor = pose.floorMm / 1000,
    z = pose.centerZmm / 1000;
  // Aim at the native render bounds, not an assumed roof height or display-only transform.
  lease.shell.computeWorldMatrix(true);
  const center = lease.shell.getBoundingInfo().boundingBox.centerWorld.clone(),
    sun = new DirectionalLight("low-afternoon", new Vector3(0.65, -0.9, 0.5).normalize(), scene);
  sun.position = center.subtract(sun.direction.scale(32));
  sun.intensity = 2.45;
  sun.diffuse = new Color3(1, 0.945, 0.86);
  sun.shadowFrustumSize = 20;
  sun.shadowMinZ = 1;
  sun.shadowMaxZ = 55;
  const shadows = new ShadowGenerator(1024, sun);
  shadows.usePercentageCloserFiltering = true;
  shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
  // The cottage is a union of CLOSED prisms. Write their back faces to the shadow map:
  // outer skins must not shadow themselves with a wavy 16-bit depth staircase. This keeps
  // real eave/jamb shadows on other surfaces and terrain without moving native geometry.
  shadows.forceBackFacesOnly = true;
  shadows.bias = 0.0008;
  shadows.normalBias = 0.024;
  shadows.addShadowCaster(lease.shell);
  const gl = canvas.getContext("webgl2");
  if (!gl) throw new Error("WebGL2 required for the river house review");
  // Keep the real GL implementation. Count actual element draws rather than assuming the CPU
  // lease's triangle budget was accepted by the active shader, camera and render pipeline.
  const drawElements = gl.drawElements.bind(gl);
  let draws = 0;
  gl.drawElements = (mode, count, type, offset) => {
    if (mode === gl.TRIANGLES && count > 0) draws++;
    drawElements(mode, count, type, offset);
  };

  /** Read back the on-scene geometry at independent measurements; don't rely on a declared port.
   * Room floor hits start *below* the roof. The positive jamb/lintel controls exclude an invisible
   * or entirely missing wall as an explanation for the negative ray through the entrance. */
  function probes() {
    const across = (y: number, zOffset: number) =>
      scene.pickWithRay(
        new Ray(new Vector3(west - 1.3, floor + y, z + zOffset), new Vector3(1, 0, 0), 2.1),
        (m) => m === lease.shell,
      );
    const floorHit = scene.pickWithRay(
      new Ray(new Vector3(west + 0.75, floor + 0.6, z), new Vector3(0, -1, 0), 1.2),
      (m) => m === lease.shell,
    );
    const groundHit = scene.pickWithRay(
      new Ray(new Vector3(west - 0.5, floor + 0.6, z), new Vector3(0, -1, 0), 1.2),
      (m) => m === lease.ground,
    );
    const src = site.house.shell.geometry,
      uploaded = lease.shell.getIndices(),
      seen = new Set<number>();
    let matches = uploaded !== null && uploaded.length === src.indices.length;
    // Every drawn triangle, winding and slot must have a unique original. A visually plausible
    // regrouping that swaps a material or reverses the roof still fails independently of screenshots.
    if (uploaded)
      for (const sub of lease.shell.subMeshes) {
        const material = sub.getMaterial();
        for (let j = sub.indexStart; j < sub.indexStart + sub.indexCount; j += 3) {
          const face = lease.sourceFaceAt(j / 3);
          if (face === undefined || seen.has(face)) {
            matches = false;
            continue;
          }
          seen.add(face);
          const part = site.house.shell.parts.find(
            (p) => 3 * face >= p.firstIndex && 3 * face < p.firstIndex + p.indexCount,
          );
          for (let k = 0; k < 3; k++)
            if (uploaded[j + k] !== src.indices[3 * face + k]) matches = false;
          if (!part || material?.name !== "river-house:" + part.slot) matches = false;
        }
      }
    const exactUpload = matches && seen.size === src.indices.length / 3;
    const partAt = (face: number | undefined) => {
      const source = face === undefined ? undefined : lease.sourceFaceAt(face);
      return source === undefined
        ? undefined
        : site.house.shell.parts.find(
            (p) => 3 * source >= p.firstIndex && 3 * source < p.firstIndex + p.indexCount,
          )?.id;
    };
    const jamb = across(1.3, 0.92),
      lintel = across(2.38, 0.11);
    return {
      exactUpload,
      pickedParts: [partAt(jamb?.faceId), partAt(lintel?.faceId), partAt(floorHit?.faceId)],
      apertureOpen: [0.25, 1.8].every((y) => [-0.35, 0, 0.35].every((dz) => !across(y, dz)?.hit)),
      jambX: jamb?.pickedPoint?.x,
      lintelX: lintel?.pickedPoint?.x,
      interiorY: floorHit?.pickedPoint?.y,
      approachGroundY: groundHit?.pickedPoint?.y,
      west,
      floor,
      pair: site.placement.pair.key,
      revision: site.revision,
      bindings,
      triangles: lease.shell.getTotalIndices() / 3,
      slots: lease.shell.subMeshes.length,
      witness: site.house.witness,
    };
  }

  /** @param view - Location, true four-sided orthographic or close entrance camera.
   * @returns Number of real WebGL indexed draws for this paint; screenshots come from Playwright. */
  const paint = (view: HouseReviewView) => {
    const orthographic = view === "West" || view === "East" || view === "North" || view === "South";
    camera.mode = orthographic ? Camera.ORTHOGRAPHIC_CAMERA : Camera.PERSPECTIVE_CAMERA;
    const height = 4;
    camera.orthoBottom = -height;
    camera.orthoTop = height;
    const aspect = engine.getRenderWidth() / engine.getRenderHeight();
    camera.orthoLeft = -height * aspect;
    camera.orthoRight = height * aspect;
    let target = center,
      offset: Vector3;
    switch (view) {
      case "Site":
        // Frame the nearby water and the chosen house together. This is the actual finite 64 m
        // sheet, not a fabricated horizon or an assertion that the surface continues off camera.
        target = new Vector3((16 + center.x) / 2, floor - 0.7, z);
        offset = new Vector3(-27, 31, -47);
        break;
      case "Entrance":
        target = new Vector3(west + 0.3, floor + 1.54, z);
        offset = new Vector3(-6, 0.55, -1.65);
        break;
      case "Perspective":
        offset = new Vector3(-14, 6.5, -12);
        break;
      case "West":
        offset = new Vector3(-20, 0, 0);
        break;
      case "North":
        offset = new Vector3(0, 0, 20);
        break;
      case "East":
        offset = new Vector3(20, 0, 0);
        break;
      case "South":
        offset = new Vector3(0, 0, -20);
        break;
    }
    // For exact side elevations show the silhouette against neutral space; perspective/site
    // cameras always show the true site. No wall or back-facing roof plane is hidden for a shot.
    lease.ground.setEnabled(!orthographic);
    lease.path.setEnabled(!orthographic);
    lease.river.setEnabled(!orthographic);
    camera.position.copyFrom(target.add(offset));
    camera.setTarget(target);
    draws = 0;
    scene.render();
    return draws;
  };
  paint("Perspective");
  await scene.whenReadyAsync();
  const drawn = paint("Perspective");
  if (drawn < 1) throw new Error("No indexed geometry after scene readiness");
  const report = probes();
  return {
    report,
    paint,
    close() {
      gl.drawElements = drawElements;
      shadows.dispose();
      lease.dispose();
      lease.dispose();
      const retired = {
        meshes: scene.meshes.length,
        materials: scene.materials.length - beforeMaterials,
        multi: scene.multiMaterials.length - beforeMulti,
      };
      if (lease.sourceFaceAt(0) !== undefined) throw new Error("Disposed shell still owns picks");
      scene.dispose();
      engine.dispose();
      return retired;
    },
  };
}
export type RiverHouseReview = Awaited<ReturnType<typeof openReview>>;
declare global {
  interface Window {
    openRiverHouseReview: (setbackM: number) => Promise<RiverHouseReview>;
    activeRiverHouseReview?: RiverHouseReview;
  }
}
window.openRiverHouseReview = openReview;
