import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";

/** Fixed-cost stone variation for continuous surfaces in one local metric frame.
 * The same world-space point has the same value across separate tile meshes.
 * Nothing in the shader changes support, optics, displacement or collision. */
export class StoneDetail extends MaterialPluginBase {
  /** @param material - Scene-owned PBR instance for this appearance. */
  public constructor(material: PBRMaterial) {
    super(material, "ScenurgyStoneDetail", 100, {}, true, true, true);
  }

  /** @param stage - Babylon GLSL stage. @returns Fragment-only albedo detail.
   * Oblique planes provide a continuous field over horizontal and vertical
   * sections without selecting axes at triangle seams or sampling textures. */
  public override getCustomCode(stage: string): Record<string, string> | null {
    if (stage !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        float scRockHash(vec2 v) {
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
        float warp = scRockField(cut*1.7);
        float block = scRockField(bed*vec2(3.1,6.8) + 1.35*warp);
        float flake = scRockField(cut*17.0 + block*1.4);
        float layer = bed.y*6.0 + warp*.52 + flake*.13;
        float footprint = length(fwidth(cut));
        float vein = (1.0 - smoothstep(.015,.085,abs(fract(layer)-.5)))
                   * (1.0 - smoothstep(.008,.05,footprint));
        float grain = (scRockField(bed*92.)-.5)*(1.-smoothstep(.004,.018,footprint));
        float fine = (flake-.5)*(1.-smoothstep(.018,.09,footprint));
        float shade = .94 + .38*(warp-.5) + .48*(block-.5) + .42*fine + .35*grain - .21*vein;
        surfaceAlbedo *= clamp(shade*mix(vec3(.90,.97,1.08),vec3(1.08,1.0,.90),warp),.24,1.46);
      `,
    };
  }
}
