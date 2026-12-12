import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import { type FinishFrame, wrapFinishCell } from "./finish-frame";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";

/** Fixed-cost stone variation for continuous surfaces in one local metric frame.
 * The same world-space point has the same value across separate tile meshes.
 * Nothing in the shader changes support, optics, displacement or collision. */
export class StoneDetail extends MaterialPluginBase {
  /** @param material - Scene-owned PBR instance for this appearance.
   * @param frame - Optional signed frame; fixed previews retain their original projection. */
  public constructor(
    material: PBRMaterial,
    private readonly frame?: FinishFrame,
  ) {
    // Keep this UBO layout distinct even when another plugin is installed
    // after it. A preview uses constants and has no signed-frame uniforms.
    super(
      material,
      "ScenurgyStoneDetail",
      100,
      { SCEN_STONE: true, SCEN_STONE_FRAME: !!frame },
      true,
      true,
      true,
    );
  }

  /** @returns Offsets only for signed views, not a fixed model preview. */
  public override getUniforms() {
    if (!this.frame) return {};
    return {
      ubo: [
        { name: "scGrain", size: 4, type: "vec4" },
        { name: "scVein", size: 4, type: "vec4" },
        { name: "scLayer", size: 1, type: "float" },
      ],
      fragment: "uniform vec4 scGrain, scVein; uniform float scLayer;",
    };
  }
  /** @param buffer - Existing rock finish, shared by all admitted blocks. */
  public override bindForSubMesh(buffer: UniformBuffer): void {
    if (!this.frame) return;
    const { grain, vein, layer } = this.frame;
    buffer.updateFloat4("scGrain", grain.x, grain.y, grain.z, grain.w);
    buffer.updateFloat4("scVein", vein.x, vein.y, vein.z, vein.w);
    buffer.updateFloat("scLayer", layer);
  }

  /** @param stage - Babylon GLSL stage. @returns Fragment-only albedo detail.
   * Oblique planes provide a continuous field over horizontal and vertical
   * sections without selecting axes at triangle seams or sampling textures. */
  public override getCustomCode(stage: string): Record<string, string> | null {
    if (stage !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        ${this.frame ? "" : "const vec4 scGrain=vec4(0.0),scVein=vec4(0.0);const float scLayer=0.0;"}
        float scRockHash(vec2 v) {
          ${this.frame ? wrapFinishCell : ""}
          vec3 p = fract(v.xyx * vec3(.1031,.11369,.13787));
          p += dot(p,p.yzx+19.19);
          return fract((p.x+p.y)*p.z);
        }
        float scRockField(vec2 st) {
          vec2 id = floor(st);
          vec2 a = fract(st);
          a = a*a*(3.0-2.0*a);
          float lo = mix(scRockHash(id),scRockHash(id+vec2(1.,0.)),a.x);
          float hi = mix(scRockHash(id+vec2(0.,1.)),scRockHash(id+vec2(1.,1.)),a.x);
          return mix(lo,hi,a.y);
        }
      `,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
        vec3 pRock = vPositionW;
        vec2 cut = pRock.xz + pRock.y * vec2(.74,-.93);
        vec2 bed = vec2(.77*pRock.x+.64*pRock.z, pRock.y+.09*pRock.x-.12*pRock.z);
        float warp = scRockField(cut*1.7+scGrain.xy);
        float block = scRockField(bed*vec2(3.1,6.8) + scGrain.zw + 1.35*warp);
        float flake = scRockField(cut*17.0 + scVein.xy + block*1.4);
        float layer = bed.y*6.0 + scLayer + warp*.52 + flake*.13;
        float footprint = length(fwidth(cut));
        float vein = (1.0 - smoothstep(.015,.085,abs(fract(layer)-.5)))
                   * (1.0 - smoothstep(.008,.05,footprint));
        float grain = (scRockField(bed*92.+scVein.zw)-.5)*(1.-smoothstep(.004,.018,footprint));
        float fine = (flake-.5)*(1.-smoothstep(.018,.09,footprint));
        float shade = .94 + .38*(warp-.5) + .48*(block-.5) + .42*fine + .35*grain - .21*vein;
        surfaceAlbedo *= clamp(shade*mix(vec3(.90,.97,1.08),vec3(1.08,1.0,.90),warp),.24,1.46);
      `,
    };
  }
}
