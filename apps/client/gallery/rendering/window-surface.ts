import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { MaterialDefines } from "@babylonjs/core/Materials/materialDefines";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import type { GalleryTextureQuality } from "@scenurgy/asset-sdk";
import { windowShader } from "./window-shader";

/** Virtual rooms are a facade treatment, not a second scene. Their depth,
 * furniture and blinds live entirely inside the aperture's shader. */
export class WindowSurface extends MaterialPluginBase {
  /** @param material - Existing glass swatch.
   * @param tier - Observer's independent texture option.
   * @param night - Current stage's demand for artificial interior light. */
  constructor(
    material: PBRMaterial,
    private tier: GalleryTextureQuality,
    private readonly night: () => number,
  ) {
    super(
      material,
      "WindowSurface",
      193,
      { SCENURGY_APERTURE: true, SCENURGY_ROOMS: false, SCENURGY_ROOM_EXTRA: false },
      true,
      true,
    );
  }
  /** @returns A distinct effect key for glass batches with virtual apertures. */
  public override getClassName() {
    return "WindowSurface";
  }
  /** @param tier - Lower tiers keep the coated opaque pane but omit the room. */
  setQuality(tier: GalleryTextureQuality) {
    if (this.tier === tier) return;
    this.tier = tier;
    this.markAllDefinesAsDirty();
  }
  /** @param d - Dynamic shader budget. Changes never rebuild the provider. */
  public override prepareDefines(d: MaterialDefines) {
    d.SCENURGY_ROOMS = this.tier === "hd" || this.tier === "ultra";
    d.SCENURGY_ROOM_EXTRA = this.tier === "ultra";
  }
  /** @param attributes - Only glass with an opening needs this channel. */
  public override getAttributes(attributes: string[]) {
    attributes.push("paneFrame");
  }
  /** @returns Current scene tint and night mix. No per-window uniforms. */
  public override getUniforms() {
    return {
      ubo: [{ name: "windowAir", size: 4, type: "vec4" }],
      fragment: "uniform vec4 windowAir;",
    };
  }
  /** @param b - Scene lighting is live, not stored in the provider. */
  public override bindForSubMesh(b: UniformBuffer) {
    const c = this._material.getScene().clearColor;
    b.updateFloat4("windowAir", c.r, c.g, c.b, this.night());
  }
  /** @param stage - Shader stage. @returns Babylon shader insertion points. */
  public override getCustomCode(stage: string) {
    return windowShader(stage);
  }
}
