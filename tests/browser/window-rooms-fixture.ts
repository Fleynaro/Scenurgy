import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import type { GalleryMesh, WindowRoom } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { windowChart } from "../../apps/client/gallery/rendering/window-chart";
import { sampling, type ViewingQuality } from "../../apps/client/gallery/rendering/quality";
import { surfaces } from "../../apps/client/generation/materials";

/** @returns A single real glass draw with one row per use and several opening seeds.
 * Keep camera and geometry fixed when changing role so the comparison cannot pass
 * just because different buildings have different silhouettes. */
function facade(): GalleryMesh {
  const positions: number[] = [],
    normals: number[] = [],
    indices: number[] = [];
  const ranges = [];
  const uses: WindowRoom[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  for (const [row, windowRoom] of uses.entries()) {
    for (let column = 0; column < 9; column++) {
      const first = positions.length / 3;
      for (const [u, v] of [
        [-0.57, -0.38],
        [0.57, -0.38],
        [0.57, 0.38],
        [-0.57, 0.38],
      ] as const) {
        positions.push(1.2 * (column - 4) + u, -0.88 * (row - (uses.length - 1) / 2) + v, 0);
        normals.push(0, 0, 1);
      }
      const firstIndex = indices.length;
      indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
      const windowOpening = 1 + (((column + 1) * 21920479 + row * 401758) % 0xfffffe);
      ranges.push({
        part: "glass",
        slot: parseLocalId("sample", "/test"),
        firstIndex,
        indexCount: 6,
        windowOpening,
        windowRoom,
      });
    }
  }
  return {
    part: "test",
    material: "glass",
    stock: "glass",
    color: [0.24, 0.34, 0.46],
    opacity: 0.93,
    metallic: 0.04,
    roughness: 0.24,
    surfaces: ranges,
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(indices),
  };
}

/** @returns Real WebGL evidence with camera, lighting, geometry and seeds
 * held constant for each same-tier comparison; no file-based golden needed. */
export async function inspectWindows() {
  const canvas = document.createElement("canvas");
  const width = (canvas.width = 864),
    height = (canvas.height = 720);
  document.body.append(canvas);
  const engine = new Engine(canvas, false, { preserveDrawingBuffer: true });
  try {
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    const camera = new FreeCamera("front", new Vector3(0, 0, 40), scene);
    camera.minZ = 0.05;
    camera.maxZ = 100;
    // Each row occupies 72 px. Keep the original 80 px/m for the two
    // additional rows; changing FOV without canvas height would crop them.
    camera.fov = 2 * Math.atan(height / (2 * 80 * 40));
    camera.setTarget(Vector3.Zero());
    const sun = new HemisphericLight("sky", new Vector3(0.1, 0.6, 1), scene);
    const quality = (tier: ViewingQuality) => sampling(tier, engine.getCaps(), width, height, 1);
    let night = 0;
    const make = surfaces(scene, quality("hd"), () => night);
    const data = facade(),
      mesh = make(data);
    const alternative = windowChart({
      ...data,
      surfaces: (data.surfaces ?? []).map((s) => ({
        ...s,
        windowRoom: s.windowRoom === 1 ? 2 : 1,
      })),
    });
    // A full-grid comparison alone can pass even when a new room is
    // silently mapped to its old bed or wardrobe. Vary only one use.
    function switchUse(from: WindowRoom, to: WindowRoom) {
      const chart = windowChart({
        ...data,
        surfaces: (data.surfaces ?? []).map((s) =>
          s.windowRoom === from ? { ...s, windowRoom: to } : s,
        ),
      });
      if (!chart) throw Error("Missing control room chart");
      return chart;
    }
    const original = windowChart(data);
    const material = mesh.material;
    if (!material || !original || !alternative) throw Error("Missing room chart or PBR material");
    // Reassign only this draw's existing chart. Changing a semantic role
    // should change visible content in HD and be inert in Standard.
    async function draw(chart: Float32Array, tier: ViewingQuality, time = 0) {
      night = time;
      scene.clearColor = new Color4(
        0.344 - 0.285 * time,
        0.405 - 0.3 * time,
        0.51 - 0.374 * time,
        1,
      );
      sun.intensity = 0.66 - 0.56 * time;
      mesh.setVerticesData("paneFrame", chart, false, 4);
      make.setQuality(quality(tier));
      await material?.forceCompilationAsync(mesh);
      await scene.whenReadyAsync();
      scene.render();
      const pixels = await engine.readPixels(0, 0, width, height);
      return new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength);
    }
    // Count well separated red-channel values, not low-order dither.
    function difference(a: Uint8Array, b: Uint8Array) {
      let n = 0;
      for (let i = 0; i < a.length; i += 4) if (Math.abs((a[i] ?? 0) - (b[i] ?? 0)) > 8) n++;
      return n / (width * height);
    }
    const before = await draw(original, "standard");
    const standard = difference(before, await draw(alternative, "standard"));
    const hd = await draw(original, "hd");
    const day = canvas.toDataURL("image/jpeg", 0.95);
    const changed = difference(hd, await draw(alternative, "hd"));
    const dining = difference(hd, await draw(switchUse(9, 5), "hd"));
    const counters = difference(hd, await draw(switchUse(10, 3), "hd"));
    const restored = difference(hd, await draw(original, "hd"));
    const ultra = await draw(original, "ultra");
    const relit = difference(ultra, await draw(original, "ultra", 1));
    const evening = canvas.toDataURL("image/jpeg", 0.95);
    return {
      day,
      evening,
      changed,
      dining,
      counters,
      restored,
      relit,
      standard,
      meshes: scene.meshes.length,
      indices: mesh.getTotalIndices(),
    };
  } finally {
    engine.dispose();
    canvas.remove();
  }
}
