import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { MaterialDefines } from "@babylonjs/core/Materials/materialDefines";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import type { GalleryMesh, GalleryStock, GalleryTextureQuality } from "@scenurgy/asset-sdk";
import { stockShader } from "./stock-field";

/** @param mesh - Final projection, potentially a decorated child or a new fracture.
 * @returns The one eligible unmapped surface, or no added pass. A stock hint
 * can survive a spread into a parent draw; never paint over that parent's
 * UV texture, growth chart, optical shell, or the exposed section inside it. */
export function effectiveStock(mesh: GalleryMesh) {
  return mesh.unlit ||
    mesh.background ||
    mesh.skin ||
    mesh.stockStrength === 0 ||
    mesh.detail ||
    mesh.surfaceMap ||
    mesh.scatteringShell
    ? undefined
    : mesh.stock;
}

/** Parameters describe the *exposed finish*. The underlying metalness,
 * colour, optical alpha, emission and macroscopic roughness remain the pack's.
 * Each row: process ID (see stock-field.ts), pigment variation, RMS roughness
 * variation, relief in mm; unit width, rise, binder width (all m) and stagger.
 * Zero pitch means continuous stock; never inscribe a second set of joints
 * onto individual blocks, tiles or boards that the builder already modelled.
 * These are artistic fabrication scales, not physical material measurements. */
type Fabrication = readonly [number, number, number, number, number, number, number, number];
const recipes: Record<GalleryStock, Fabrication> = {
  brick: [0, 1, 0.13, 1.7, 0.25, 0.082, 0.009, 0.5],
  clay: [0, 1, 0.13, 1.7, 0, 0, 0, 0],
  ashlar: [1, 0.9, 0.12, 1.3, 0.82, 0.36, 0.009, 0.5],
  stone: [1, 0.9, 0.12, 1.3, 0, 0, 0, 0],
  plaster: [2, 0.42, 0.12, 0.59, 0, 0, 0, 0],
  cast: [3, 1, 0.16, 1.2, 2.4, 1.2, 0.013, 0],
  concrete: [3, 1, 0.16, 1.2, 0, 0, 0, 0],
  paving: [3, 0.92, 0.14, 1.45, 0.6, 0.4, 0.011, 0.5],
  ceramic: [4, 0.33, 0.1, 0.24, 0, 0, 0, 0],
  metal: [5, 0.49, 0.18, 0.23, 0, 0, 0, 0],
  enamel: [6, 0.43, 0.16, 0.34, 0, 0, 0, 0],
  panel: [6, 0.55, 0.16, 0.34, 1.2, 0.6, 0.008, 0],
  timber: [7, 1, 0.18, 0.72, 0, 0, 0, 0],
  upright: [13, 1, 0.18, 0.72, 0, 0, 0, 0],
  glass: [8, 0.13, 0.056, 0.085, 0, 0, 0, 0],
  rubber: [9, 0.84, 0.13, 0.63, 0, 0, 0, 0],
  polymer: [14, 0.34, 0.14, 0.16, 0, 0, 0, 0],
  foam: [15, 0.83, 0.19, 0.98, 0, 0, 0, 0],
  asphalt: [10, 1.17, 0.18, 1.95, 0, 0, 0, 0],
  gravel: [11, 1.26, 0.23, 2.9, 0, 0, 0, 0],
  // Unlit pigment is never taken from a panorama. Grazing, unresolved leaves are
  // filtered by the same physical metre-space footprint as other surface processes.
  turf: [16, 1.23, 0.19, 1.34, 0, 0, 0, 0],
  // Filtered metre-space crown and leaf-scale pigment, without texture assets or baked lighting.
  broadleaf: [17, 1.48, 0.24, 1.55, 0, 0, 0, 0],
  marking: [12, 0.65, 0.17, 0.72, 0, 0, 0, 0],
};

/** The same analytic stock sampler runs in Models and New World. All
 * processes share an effect per tier. No textures, UV arrays, displacement,
 * instancing keys or extra rendering passes are allocated per occurrence. */
export class PhysicalSurface extends MaterialPluginBase {
  /** @param material - Scene-owned Babylon swatch.
   * @param stock - Treatment from the provider's finish table, not a part name.
   * @param wear - Existing normalized weathering input, not a baked light term.
   * @param tier - Independent local shader quality. Eco omits the field entirely.
   * @param strength - Contrast, not physical pitch or joint spacing. */
  constructor(
    material: PBRMaterial,
    private readonly stock: GalleryStock,
    private readonly wear: number | undefined,
    private tier: GalleryTextureQuality,
    private readonly strength = 1,
  ) {
    super(
      material,
      "PhysicalSurface",
      191,
      {
        // Adding a second Babylon plugin rebuilds the effect key. Keep
        // both UBO layouts distinct even when the field is disabled.
        SCENURGY_STOCK_UBO: true,
        SCENURGY_STOCK_FIELD: false,
        SCENURGY_STOCK_RELIEF: false,
        SCENURGY_STOCK_FINE: false,
      },
      true,
      true,
    );
  }

  /** @param tier - Change the sampler only, never the current mesh or its recipe. */
  setQuality(tier: GalleryTextureQuality) {
    if (this.tier === tier) return;
    this.tier = tier;
    this.markAllDefinesAsDirty();
  }

  /** @returns A distinct class key even when this material also has a clear finish. */
  public override getClassName() {
    return "PhysicalSurface";
  }

  /** @param d - Babylon effect key; constant across kinds, strengths and viewpoints. */
  public override prepareDefines(d: MaterialDefines) {
    d.SCENURGY_STOCK_FIELD = this.tier !== "eco";
    d.SCENURGY_STOCK_RELIEF = this.tier === "hd" || this.tier === "ultra";
    d.SCENURGY_STOCK_FINE = this.tier === "ultra";
  }

  /** @returns Fixed UBO layout and the matching WebGL1 declarations. */
  public override getUniforms() {
    return {
      ubo: [
        { name: "stockProcess", size: 4, type: "vec4" },
        { name: "stockUnit", size: 4, type: "vec4" },
        { name: "stockWear", size: 1, type: "float" },
      ],
      fragment: "uniform vec4 stockProcess;\nuniform vec4 stockUnit;\nuniform float stockWear;",
    };
  }

  /** @param b - A single material buffer. Keep metric units independent of the camera. */
  public override bindForSubMesh(b: UniformBuffer) {
    const [id, pigment, rough, relief, width, rise, joint, offset] = recipes[this.stock];
    // Scale amplitudes once per swatch, not per pixel. A low-contrast
    // varnish should not make the tree rings wider or alter the base finish.
    const gain = this.strength;
    b.updateFloat4("stockProcess", id, pigment * gain, rough * gain, relief * 0.001 * gain);
    b.updateFloat4("stockUnit", width, rise, joint, offset);
    b.updateFloat(
      "stockWear",
      Number.isFinite(this.wear) ? Math.min(1, Math.max(0, this.wear ?? 0)) : 0,
    );
  }

  /** @param stage - Babylon shader stage. @returns Static GLSL shared by every recipe. */
  public override getCustomCode(stage: string) {
    return stockShader(stage);
  }
}
