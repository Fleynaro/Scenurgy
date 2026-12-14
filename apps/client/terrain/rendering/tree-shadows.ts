import type { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { RenderTargetTexture } from "@babylonjs/core/Materials/Textures/renderTargetTexture";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { surfaceCellMetres } from "@scenurgy/contracts";
import { sizeShadows, type Aperture } from "../../rendering/atmosphere/shadow-volume";
import type { TreeTileLease } from "./tree-lease";

type ShadowResult = "Ready" | "Empty" | "Unsupported" | "Retired" | "OverBudget" | "Incomplete";
type Forest = Pick<TreeTileLease, "activeMeshes" | "drawMeshes" | "triangles">;

/** @param scene - Owned terrain scene, not a second camera or simulation.
 * @param sun - Solar source owned by the same atmosphere lease.
 * @param volume - Mutable render-local aperture shared with the cached solar clock.
 * @returns A handoff for complete resident forests only, never preparation.
 *
 * Keep one depth target per scene. The 5×5 display may split each of the
 * 25 owners into three species draws. Charge the actual instanced workload,
 * not just prototype triangles or the more detailed source stock. */
export function terrainShadows(
  scene: Scene,
  sun: DirectionalLight,
  volume: Aperture,
): (forests: readonly Forest[]) => ShadowResult {
  const engine = scene.getEngine();
  const small = engine.getRenderWidth() < 850;
  const width = small ? 512 : 1024;
  const maxTriangles = small ? 131072 : 262144;
  const caps = engine.getCaps();
  if (
    !scene.shadowsEnabled ||
    !sun.shadowEnabled ||
    !caps.instancedArrays ||
    caps.maxTextureSize < width
  )
    return () => {
      // Unsupported depth geometry cannot invalidate otherwise useful ground.
      return "Unsupported";
    };
  const generator = new ShadowGenerator(width, sun);
  generator.usePercentageCloserFiltering = true;
  generator.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
  generator.setDarkness(0.15);
  // Only the trees cast. The soil is never in the depth pass, so a small
  // offset is sufficient and thin trunks need not detach from their roots.
  generator.bias = 0.00006;
  const map = generator.getShadowMap();
  if (!map) {
    generator.dispose();
    return () => {
      return "Unsupported";
    };
  }
  map.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  const withdraw = (reason: ShadowResult) => {
    map.renderList = [];
    sun.shadowEnabled = false;
    return reason;
  };
  return (forests) => {
    if (scene.isDisposed || sun.isDisposed()) return "Retired";
    const casters = new Set<Mesh>();
    const lower = new Vector3(Infinity, Infinity, Infinity);
    const upper = new Vector3(-Infinity, -Infinity, -Infinity);
    let total = 0;
    for (const lease of forests) {
      const pages = lease.activeMeshes();
      if (pages.length !== lease.drawMeshes) return withdraw("Incomplete");
      if (pages.length + casters.size > 75) return withdraw("OverBudget");
      let cost = 0;
      for (const mesh of pages) {
        if (
          casters.has(mesh) ||
          mesh.isDisposed() ||
          mesh.getScene() !== scene ||
          !mesh.isEnabled() ||
          !mesh.isVisible ||
          !mesh.visibility ||
          !mesh.hasThinInstances
        )
          return withdraw("Incomplete");
        cost += (mesh.getTotalIndices() / 3) * mesh.thinInstanceCount;
        const bounds = mesh.getBoundingInfo().boundingBox;
        lower.minimizeInPlace(bounds.minimumWorld);
        upper.maximizeInPlace(bounds.maximumWorld);
        casters.add(mesh);
      }
      total += cost;
      // An incomplete or inconsistent batch cannot replace the old map
      // with a partial selection. Keep the entire display directly lit.
      if (cost !== lease.triangles) return withdraw("Incomplete");
      if (total > maxTriangles) return withdraw("OverBudget");
    }
    if (!casters.size) return withdraw("Empty");
    if (!total || !Number.isFinite(lower.x + lower.y + lower.z + upper.x + upper.y + upper.z))
      return withdraw("Incomplete");
    lower.addToRef(upper, volume.center);
    volume.center.scaleInPlace(0.5);
    // Thin-instance bounds include every submitted tree. Their projected
    // silhouettes fit from every sun angle. A minimum one-cell aperture
    // keeps the base of a sparse isolated tree within the depth interval.
    sizeShadows(sun, generator, volume, [
      Math.max(surfaceCellMetres, upper.x - lower.x),
      upper.y - lower.y,
      Math.max(surfaceCellMetres, upper.z - lower.z),
    ]);
    generator.normalBias = 0;
    map.renderList = Array.from(casters);
    sun.shadowEnabled = true;
    // Content can change while the sun, count, and local bounds do not.
    map.resetRefreshCounter();
    return "Ready";
  };
}
