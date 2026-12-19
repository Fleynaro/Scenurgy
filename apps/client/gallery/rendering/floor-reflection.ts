import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { MirrorTexture } from "@babylonjs/core/Materials/Textures/mirrorTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { Plane } from "@babylonjs/core/Maths/math.plane";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { GalleryPlanarReflection } from "@scenurgy/asset-sdk";
import type { ViewingQuality } from "./quality";

/** One opt-in, bounded reflection lease on a static gallery projection.
 * A single Babylon render target can serve several coplanar floor finishes.
 * It reflects actual model stock, not an analytical softbox or extra draw. */
export class FloorReflection {
  private target: MirrorTexture | undefined;
  private requestedSize = 0;
  private failed = false;
  private readonly maxSize: number;
  private readonly baselines: ReadonlyMap<PBRMaterial, PBRMaterial["reflectionTexture"]>;

  /** @param scene - Active Models scene, in the untransformed asset frame.
   * @param materials - Distinct PBR finishes for dedicated upward floor draws.
   * @param recipe - Checked plane height in metres and shared relative strength.
   * @param subjects - Authored meshes, never any of the receivers,
   * transient overlays, stage geometry or the camera-relative backdrop. */
  constructor(
    private readonly scene: Scene,
    materials: readonly PBRMaterial[],
    private readonly recipe: GalleryPlanarReflection,
    private readonly subjects: readonly Mesh[],
  ) {
    this.baselines = new Map(materials.map((material) => [material, material.reflectionTexture]));
    const caps = scene.getEngine().getCaps();
    this.maxSize = caps.textureLOD ? Math.min(caps.maxTextureSize, caps.maxRenderTextureSize) : 0;
  }

  /** @param quality - Raster quality, independent from asset geometry LOD.
   * @param eyeY - Camera elevation relative to the mounted or stand-alone root.
   * @param active - Perspective camera in ordinary Models view.
   * Allocations change only at tier boundaries. A transient underside or
   * wireframe view temporarily unbinds the target without churning its GPU storage. */
  set(quality: ViewingQuality, eyeY: number, active: boolean): void {
    const size =
      quality === "eco" || this.maxSize < 256
        ? 0
        : quality === "standard" || this.maxSize < 512
          ? 256
          : 512;
    if (size !== this.requestedSize) {
      this.dispose();
      this.requestedSize = size;
    }
    if (!active || eyeY <= this.recipe.y + 0.006 || !size || this.failed) {
      this.unbind();
      return;
    }
    if (!this.target) {
      try {
        const texture = new MirrorTexture(
          "Gallery floor reflection",
          size,
          this.scene,
          true,
          undefined,
          Texture.TRILINEAR_SAMPLINGMODE,
        );
        this.target = texture;
        texture.level = this.recipe.strength;
        // Babylon clips positive signed distance. Keep above-floor geometry
        // and reject below-deck stock. The small inset avoids sampling seams
        // of a neighbouring coplanar static tile without changing the model.
        texture.mirrorPlane = new Plane(0, -1, 0, this.recipe.y + 0.001);
        texture.clearColor = new Color4(0, 0, 0, 1);
        texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE;
        texture.renderList = [...this.subjects];
      } catch {
        // A GPU unable to allocate a target still renders the original PBR
        // material. Don't retry on every animation, orbit or ready poll.
        this.failed = true;
        this.dispose();
      }
    }
    if (this.target)
      for (const [material, baseline] of this.baselines)
        if (material.reflectionTexture === baseline) material.reflectionTexture = this.target;
  }

  /** Report only a bound pass, not an inactive or failed resource. */
  get edge(): number {
    if (this.target)
      for (const material of this.baselines.keys())
        if (material.reflectionTexture === this.target) return this.requestedSize;
    return 0;
  }

  /** Only this lease's texture may be detached. Inactive inspections still
   * see the original material texture or the stage environment fallback. */
  private unbind(): void {
    if (this.target)
      for (const [material, baseline] of this.baselines)
        if (material.reflectionTexture === this.target) material.reflectionTexture = baseline;
  }

  /** Detach before scene, stock or receiver disposal releases its buffers. */
  dispose(): void {
    this.unbind();
    this.target?.dispose();
    this.target = undefined;
  }
}
