import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Ray } from "@babylonjs/core/Culling/ray";
import { Engine } from "@babylonjs/core/Engines/engine";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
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
import {
  hallDraft,
  hallGeneration,
  installedHall,
  restoreHall,
} from "../../apps/client/hall/generation";
import { installHallRender } from "../../apps/client/hall/render";
import type { HallRenderLayer } from "../../apps/client/hall/render";
import { aimHallCamera, hallReviewViews } from "./hall-review-cameras";
import type { HallReviewView } from "./hall-review-cameras";

/** Render only what another process would be able to recover from a committed journal prefix.
 * An attractive, hand-composed hall is not evidence about the public World.Generate pipeline.
 * @returns Reconstructed physical sources, route proof and the roles from the original receipt. */
async function recover() {
  const { catalog } = await installedHall(),
    signal = new AbortController().signal;
  const genesis = {
    world: parseDurableId("hall-review:world", ""),
    timeline: parseDurableId("hall-review:main", ""),
    seed: parseWorldSeed(41017),
    catalog,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(genesis),
    run = await hallGeneration(journal);
  const outcome = await run.handle(hallDraft(journal.head()), signal);
  if (outcome.kind !== "Committed")
    throw Error("The genuine hall request was not committed: " + outcome.kind);
  const cold = WorldJournal.recover(
    genesis,
    structuredClone({
      head: journal.head(),
      batches: journal.batches(undefined, 2),
      receipts: journal.commandReceipts(undefined, 2),
    }),
  );
  const hall = await restoreHall(cold, signal);
  if (!hall) throw Error("Coldly reconstructed hall unavailable");
  return { hall, bindings: Object.keys(outcome.outcome.bindings).sort() };
}

/** Read actual pixels on eight scanlines. A WebGL draw count alone can pass for a clipped-away
 * or uncompiled mesh. This inexpensive black/blank-frame guard does not claim visual quality.
 * @param gl - Actual bound WebGL2 context after the final scene render.
 * @returns The number of quantized RGB colours detected across representative scanlines. */
function pixelVariation(gl: WebGL2RenderingContext): number {
  const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
  const row = new Uint8Array(width * 4),
    colors = new Set<number>();
  for (let y = 1; y <= 8; y++) {
    gl.readPixels(0, Math.floor((y * height) / 9), width, 1, gl.RGBA, gl.UNSIGNED_BYTE, row);
    for (let i = 0; i < row.length; i += 16) {
      // Five significant bits per channel distinguish broad surfaces, rather than antialias noise.
      const r = row[i],
        g = row[i + 1],
        b = row[i + 2];
      if (r !== undefined && g !== undefined && b !== undefined)
        colors.add(((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3));
    }
  }
  return colors.size;
}

/** Start an isolated native renderer. No menu item, persistent storage, or player control is affected.
 * @returns Actual browser read-back, reproducible viewpoints and an explicit disposal check. */
async function openReview() {
  const { hall, bindings } = await recover(),
    canvas = document.querySelector("canvas");
  if (!canvas) throw Error("Missing review canvas");
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: true }),
    scene = new Scene(engine);
  try {
    scene.useRightHandedSystem = true;
    scene.clearColor = new Color4(0.78, 0.83, 0.85, 1);
    scene.defaultMaterial = new PBRMaterial("hall-review-fallback", scene);
    const baseMaterials = scene.materials.length,
      baseTables = scene.multiMaterials.length;
    const sources = {
      shell: hall.shell.geometry,
      stair: hall.stair.geometry,
      exterior: hall.exterior.geometry,
    };
    const lease = installHallRender(scene, sources, () => ({
      finish: () => {
        throw Error("Simulated exporter failure");
      },
    }));
    const origin = new Vector3(
      hall.anchor.westMm / 1000,
      hall.anchor.floorMm / 1000,
      hall.anchor.centerZmm / 1000,
    );
    const camera = new TargetCamera("hall inspection", origin.clone(), scene);
    camera.minZ = 0.045;
    camera.maxZ = 150;
    const sky = new HemisphericLight("ambient sky", new Vector3(0.15, 1, 0.05), scene);
    sky.diffuse = new Color3(0.87, 0.94, 1);
    sky.groundColor = new Color3(0.45, 0.4, 0.35);
    sky.intensity = 0.96;
    const sun = new DirectionalLight(
      "warm afternoon",
      new Vector3(0.65, -1, 0.5).normalize(),
      scene,
    );
    sun.diffuse = new Color3(1, 0.94, 0.84);
    sun.intensity = 2.35;
    sun.position = origin.add(new Vector3(8, 3.3, 0)).subtract(sun.direction.scale(36));
    sun.shadowFrustumSize = 31;
    sun.shadowMinZ = 1;
    sun.shadowMaxZ = 76;
    // Approximate diffuse daylight entering the open bays. Distant ambient light alone gives
    // every parallel tread the same radiance, so an honest downward view can resemble a ramp.
    // These are lights only: no review-only face, outline or texture stands in for a step.
    const windowFill = new PointLight(
      "west window bounce",
      origin.add(new Vector3(1.4, 4.55, -4.9)),
      scene,
    );
    windowFill.diffuse = new Color3(0.88, 0.94, 1);
    windowFill.intensity = 18;
    windowFill.radius = 0.45;
    windowFill.range = 12;
    const shadows = new ShadowGenerator(1024, sun);
    shadows.usePercentageCloserFiltering = true;
    shadows.filteringQuality = ShadowGenerator.QUALITY_HIGH;
    // Both authoritative sources use closed prisms. Jambs, roof and upper floor should cast true
    // contact shadows without a foreground wall repeatedly shadowing itself at 16-bit precision.
    shadows.forceBackFacesOnly = true;
    shadows.bias = 0.0013;
    shadows.normalBias = 0.035;
    shadows.addShadowCaster(lease.meshes.shell);
    shadows.addShadowCaster(lease.meshes.stair);
    const gl = canvas.getContext("webgl2");
    if (!gl) throw Error("Hall review requires real WebGL2");
    const drawElements = gl.drawElements.bind(gl);
    let draws = 0;
    gl.drawElements = (mode, count, type, offset) => {
      if (mode === gl.TRIANGLES && count > 0) draws++;
      drawElements(mode, count, type, offset);
    };

    /** @param view - Desired fixed camera. @returns Native draws, color variation and diagnostic clip state. */
    const paint = async (view: HallReviewView) => {
      const clipped = aimHallCamera(scene, camera, origin, view);
      scene.render();
      // Changing the clipping plane/shadows can require a different PBR shader variant. Never
      // capture the old variant or a transparent frame while its replacement is still preparing.
      await scene.whenReadyAsync();
      draws = 0;
      scene.render();
      return { draws, colors: pixelVariation(gl), clipped };
    };
    await paint("Exterior");
    /** Use the nearest of ALL real rendered layers, not a pre-selected staircase; a slab capping
     * the shaft must win the ray and fail the test.
     * @param x - Eastward offset in metres, relative to the entrance.
     * @param z - Northward offset in metres. @param fromY - Ray origin above the finished floor.
     * @returns Actual nearest hit owner, original part and metre height relative to the entrance. */
    const support = (x: number, z: number, fromY: number) => {
      const hit = scene.pickWithRay(
        new Ray(origin.add(new Vector3(x, fromY, z)), new Vector3(0, -1, 0), 10),
      );
      if (!hit?.hit || !hit.pickedPoint) throw Error("Missing support in actual WebGL scene");
      const layers: readonly HallRenderLayer[] = ["shell", "stair", "exterior"];
      const layer = layers.find((k) => lease.meshes[k] === hit.pickedMesh);
      if (!layer) throw Error("Unowned review pick");
      const sourceFace = lease.sourceFaceAt(layer, hit.faceId);
      const data = layer === "shell" ? hall.shell : layer === "stair" ? hall.stair : hall.exterior;
      const part =
        sourceFace === undefined
          ? undefined
          : data.parts.find(
              (p) => sourceFace * 3 >= p.firstIndex && sourceFace * 3 < p.firstIndex + p.indexCount,
            );
      return { layer, part: part?.id, y: hit.pickedPoint.y - origin.y };
    };
    // A mesh can look right while material batching detaches face -> original part identity.
    // Compare each native triangle and the bound native material, including the stair side faces.
    const exactUpload = (["shell", "stair", "exterior"] as const).every((layer) => {
      const mesh = lease.meshes[layer],
        actual = mesh.getIndices(),
        src = sources[layer];
      if (!actual || actual.length !== src.indices.length) return false;
      const seen = new Set<number>();
      for (const sub of mesh.subMeshes)
        for (let i = sub.indexStart; i < sub.indexStart + sub.indexCount; i += 3) {
          const f = lease.sourceFaceAt(layer, i / 3);
          if (f === undefined || seen.has(f)) return false;
          seen.add(f);
          for (let j = 0; j < 3; j++) if (actual[i + j] !== src.indices[3 * f + j]) return false;
          const range = src.surfaces.find(
            (s) => s.firstIndex <= 3 * f && s.firstIndex + s.indexCount > 3 * f,
          );
          if (!range || sub.getMaterial()?.name !== "hall:" + range.slot) return false;
        }
      return seen.size === actual.length / 3;
    });
    const readSupport = () => ({
      apron: support(-0.5, 0, 1.2),
      lower: support(2, -3.5, 1.2),
      upper: support(10.25, -3.5, 3.7),
      // Test the full length and both shoulder lines (350 mm each side of centre). An unchecked
      // stair centreline or one attractive camera cannot supply these 45 first-contact samples.
      flight: Array.from({ length: 15 }, (_, i) =>
        [-0.35, 0, 0.35].map((dz) => support(3 + (i + 0.5) * 0.3125, -3.5 + dz, 3.6)),
      ),
      join: [support(8.9375 - 0.015625, -3.5, 3.7), support(8.9375 + 0.015625, -3.5, 3.7)],
    });
    return {
      report: {
        bindings,
        views: hallReviewViews,
        revision: hall.revision,
        witness: hall.witness,
        exactUpload,
        ...readSupport(),
      },
      paint,
      readSupport,
      close: () => {
        gl.drawElements = drawElements;
        shadows.dispose();
        lease.dispose();
        lease.dispose();
        const retired = {
          meshes: scene.meshes.length,
          materials: scene.materials.length - baseMaterials,
          tables: scene.multiMaterials.length - baseTables,
        };
        if (lease.sourceFaceAt("stair", 0) !== undefined)
          throw Error("Disposed stair map still owns a pick");
        scene.dispose();
        engine.dispose();
        return retired;
      },
    };
  } catch (error) {
    scene.dispose();
    engine.dispose();
    throw error;
  }
}
export type HallReview = Awaited<ReturnType<typeof openReview>>;
declare global {
  interface Window {
    openHallReview: typeof openReview;
    activeHallReview?: HallReview;
  }
}
window.openHallReview = openReview;
