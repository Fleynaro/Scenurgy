import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { MirrorTexture } from "@babylonjs/core/Materials/Textures/mirrorTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { Plane } from "@babylonjs/core/Maths/math.plane";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { GalleryPlanarReflection } from "@scenurgy/asset-sdk";
import type { ViewingQuality } from "./quality";

/** One opt-in, bounded reflection lease on a stand-alone gallery projection.
 * A Babylon render target reflects actual room stock, not an analytical
 * softbox or extra asset/scene draw. The viewer owns its lifetime. */
export class FloorReflection {
  private target: MirrorTexture | undefined;
  private requestedSize = 0;
  private failed = false;
  private readonly maxSize: number;
  private readonly baseline: PBRMaterial["reflectionTexture"];

  /** @param scene - Active Models scene, in the untransformed asset frame.
   * @param material - Unique PBR finish of the dedicated upward floor draw.
   * @param recipe - Checked plane height in metres and relative strength.
   * @param subjects - Only authored resident meshes, never the floor itself,
   * transient overlays, stage geometry or the camera-relative backdrop. */
  constructor(
    private readonly scene: Scene,
    private readonly material: PBRMaterial,
    private readonly recipe: GalleryPlanarReflection,
    private readonly subjects: readonly Mesh[],
  ) {
    this.baseline = material.reflectionTexture;
    const caps = scene.getEngine().getCaps();
    this.maxSize = caps.textureLOD ? Math.min(caps.maxTextureSize, caps.maxRenderTextureSize) : 0;
  }

  /** @param quality - Raster quality, independent from asset geometry LOD.
   * @param eyeY - Camera elevation in the root’s metre frame.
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
    if (this.target && this.material.reflectionTexture === this.baseline)
      this.material.reflectionTexture = this.target;
  }

  /** Report only a bound pass, not an inactive or failed resource. */
  get edge(): number {
    return this.target && this.material.reflectionTexture === this.target ? this.requestedSize : 0;
  }

  /** Only this lease's texture may be detached. Inactive inspections still
   * see the original material texture or the stage environment fallback. */
  private unbind(): void {
    if (this.target && this.material.reflectionTexture === this.target)
      this.material.reflectionTexture = this.baseline;
  }

  /** Detach before scene, stock or receiver disposal releases its buffers. */
  dispose(): void {
    this.unbind();
    this.target?.dispose();
    this.target = undefined;
  }
}
