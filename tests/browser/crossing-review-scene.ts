import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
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
import {
  crossingDraft,
  crossingGeneration,
  installedCrossing,
  restoreCrossing,
} from "../../apps/client/crossing/generation";
import { installCrossingRender } from "../../apps/client/crossing/render";
import { aimCrossingCamera, crossingViews } from "./crossing-review-camera";
import type { CrossingView } from "./crossing-review-camera";
import { exactCrossingUpload, readCrossingPicks } from "./crossing-review-picks";

/** Only the public command may produce the five entities used in this assessment. Destroying the
 * first process's object graph separates a pretty arrangement from a reproducibly saved world. */
async function recover() {
  const { catalog } = await installedCrossing(),
    signal = new AbortController().signal;
  const genesis = {
    world: parseDurableId("crossing-review:world", ""),
    timeline: parseDurableId("crossing-review:main", ""),
    seed: parseWorldSeed(41017),
    catalog,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(genesis),
    host = await crossingGeneration(journal);
  const outcome = await host.handle(crossingDraft(journal.head()), signal);
  if (outcome.kind !== "Committed")
    throw Error("Cannot inspect an uncommitted crossing: " + outcome.kind);
  const prefix = structuredClone({
    head: journal.head(),
    batches: journal.batches(undefined, 2),
    receipts: journal.commandReceipts(undefined, 2),
  });
  const value = await restoreCrossing(WorldJournal.recover(genesis, prefix), signal);
  if (!value) throw Error("Cold crossing unavailable");
  return {
    value,
    batches: prefix.batches.length,
    receipts: prefix.receipts.length,
    bindings: Object.keys(outcome.outcome.bindings).sort(),
  };
}

/** A canvas can return positive draw counts while still showing only the clear color. Inspect
 * actual output pixels at quantized precision; this is a blank-frame guard, not an art score. */
function readColors(gl: WebGL2RenderingContext): number {
  const width = gl.drawingBufferWidth,
    row = new Uint8Array(width * 4),
    seen = new Set<number>();
  for (let s = 1; s <= 8; s++) {
    gl.readPixels(
      0,
      Math.floor((gl.drawingBufferHeight * s) / 9),
      width,
      1,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      row,
    );
    for (let i = 0; i < row.length; i += 16) {
      const r = row[i],
        g = row[i + 1],
        b = row[i + 2];
      if (r !== undefined && g !== undefined && b !== undefined)
        seen.add((r >> 3) * 1024 + (g >> 3) * 32 + (b >> 3));
    }
  }
  return seen.size;
}

/** No UI endpoint, alternate player mode, generated test mesh or scene mock is needed.
 * @returns The real native mesh/pick evidence plus explicit repaint/disposal controls. */
async function openReview() {
  const { value, batches, receipts, bindings } = await recover();
  const canvas = document.querySelector("canvas");
  if (!canvas) throw Error("Missing crossing review canvas");
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: true }),
    scene = new Scene(engine);
  try {
    scene.useRightHandedSystem = true;
    scene.clearColor = new Color4(0.77, 0.83, 0.87, 1);
    scene.defaultMaterial = new PBRMaterial("host-owned fallback", scene);
    const baseMaterials = scene.materials.length,
      baseTables = scene.multiMaterials.length;
    const operations: { phase: string; outcome: string; reason?: string }[] = [];
    const lease = installCrossingRender(scene, value, (phase) => ({
      finish: (outcome, reason) => {
        operations.push({ phase, outcome, ...(reason ? { reason } : {}) });
        // A dying exporter after upload must not unmount the five entities or leak the lease.
        throw Error("Deliberately offline review exporter");
      },
    }));
    const { west, east, deckMm } = value.site;
    const frame = {
      westX: west.footprint.maxXmm / 1000,
      eastX: east.footprint.minXmm / 1000,
      centerZ: (west.footprint.minZmm + west.footprint.maxZmm) / 2000,
      floor: deckMm / 1000,
    };
    const center = new Vector3((frame.westX + frame.eastX) / 2, frame.floor - 1, frame.centerZ);
    const camera = new TargetCamera("crossing inspection", center.clone(), scene);
    camera.minZ = 0.05;
    camera.maxZ = 140;
    const sky = new HemisphericLight("open sky", new Vector3(0.1, 1, 0.05), scene);
    sky.diffuse = new Color3(0.89, 0.95, 1);
    sky.groundColor = new Color3(0.39, 0.38, 0.32);
    sky.intensity = 0.91;
    const sun = new DirectionalLight(
      "afternoon",
      new Vector3(0.48, -0.94, 0.57).normalize(),
      scene,
    );
    sun.diffuse = new Color3(1, 0.94, 0.84);
    sun.intensity = 2.3;
    sun.position = center.subtract(sun.direction.scale(38));
    sun.shadowFrustumSize = 45;
    sun.shadowMinZ = 1;
    sun.shadowMaxZ = 83;
    const shadows = new ShadowGenerator(1024, sun);
    shadows.usePercentageCloserFiltering = true;
    shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    // The structural assets are closed prisms. Back-face shadow rendering avoids acne on the
    // horizontal timber surface without offsetting it from either real, independently owned road.
    shadows.forceBackFacesOnly = true;
    // This wider 45 m light frustum needs a larger bias than the indoor reference. It
    // clears diagonal self-shadow bands on the flat entry stones while retaining rail shadows.
    shadows.bias = 0.004;
    shadows.normalBias = 0.06;
    shadows.addShadowCaster(lease.meshes.bridge);
    shadows.addShadowCaster(lease.meshes.west);
    shadows.addShadowCaster(lease.meshes.east);
    const gl = canvas.getContext("webgl2");
    if (!gl) throw Error("Real WebGL2 required for crossing assessment");
    const draw = gl.drawElements.bind(gl);
    let draws = 0;
    gl.drawElements = (mode, count, type, offset) => {
      if (mode === gl.TRIANGLES && count > 0) draws++;
      draw(mode, count, type, offset);
    };
    const paint = async (view: CrossingView) => {
      const eye = aimCrossingCamera(camera, frame, view);
      scene.render();
      await scene.whenReadyAsync();
      draws = 0;
      scene.render();
      // The fixed western eye puts a flat, untextured, unshadowed stone patch in the lower
      // foreground. The initial light bias produced a visible 7-level diagonal ripple here.
      // Measure only this control patch: the rest of the scene should have real shadows.
      let roadRipple: number | undefined;
      if (view === "WestJoin") {
        const width = Math.floor(gl.drawingBufferWidth / 5),
          line = new Uint8Array(width * 4);
        gl.readPixels(
          Math.floor(gl.drawingBufferWidth * 0.4),
          Math.floor(gl.drawingBufferHeight * 0.025),
          width,
          1,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          line,
        );
        let low = 255,
          high = 0;
        line.forEach((v, i) => {
          if (i % 4 === 0) {
            low = Math.min(low, v);
            high = Math.max(high, v);
          }
        });
        roadRipple = high - low;
      }
      return {
        eye,
        draws,
        colors: readColors(gl),
        ...(roadRipple !== undefined ? { roadRipple } : {}),
      };
    };
    await paint("Site");
    const read = () => readCrossingPicks(scene, lease, value, frame);
    return {
      report: {
        bindings,
        batches,
        receipts,
        revision: value.revision,
        witness: value.witness,
        route: value.route,
        frame,
        views: crossingViews,
        operations,
        meshes: Object.entries(lease.meshes).map(([layer, mesh]) => ({
          layer,
          vertices: mesh.getTotalVertices(),
          triangles: mesh.getTotalIndices() / 3,
          draws: mesh.subMeshes.length,
        })),
        exactUpload: exactCrossingUpload(value, lease),
        picks: read(),
      },
      paint,
      read,
      close: () => {
        gl.drawElements = draw;
        shadows.dispose();
        lease.dispose();
        lease.dispose();
        const retired = {
          meshes: scene.meshes.length,
          materials: scene.materials.length - baseMaterials,
          tables: scene.multiMaterials.length - baseTables,
        };
        if (lease.sourceFaceAt("bridge", 0) !== undefined)
          throw Error("Disposed pick map still reachable");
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
export type CrossingReview = Awaited<ReturnType<typeof openReview>>;
declare global {
  interface Window {
    openCrossingReview: typeof openReview;
    activeCrossingReview?: CrossingReview;
  }
}
window.openCrossingReview = openReview;
