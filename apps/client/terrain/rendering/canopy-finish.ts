import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";

/** Filtering in unscaled model metres keeps fine dry bark seams and mottled
 * leaf patches anchored to each shoot through a 32-bit signed origin shift.
 * This is a static appearance only. No hidden transparency, vertex motion or
 * silhouette disagreement with the actual triangle used by the inspector. */
export class CanopyFinish extends MaterialPluginBase {
  /** @param material - Shared opaque, non-metallic rough stock material. */
  constructor(material: PBRMaterial) {
    super(material, "ScenurgyCanopy", 120, { SCEN_CANOPY: true }, true, true, true);
  }
  /** @param stage - Native GLSL stage. @returns Bounded albedo-only grain;
   * oblique planes avoid UV cuts, derivative fading avoids distant shimmer.
   * The stock's linear bark is red-dominant and leaves are green-dominant.
   * No gameplay or part identity is inferred from this appearance split. */
  public override getCustomCode(stage: string): Record<string, string> | null {
    if (stage === "vertex")
      return {
        CUSTOM_VERTEX_DEFINITIONS: "varying vec3 scBranch;",
        CUSTOM_VERTEX_UPDATE_POSITION: "scBranch=positionUpdated;",
      };
    if (stage !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
      varying vec3 scBranch;
      float scBudHash(vec2 v) {
        vec3 a=fract(v.xyx*vec3(.13573,.10961,.13983));
        a+=dot(a,a.yzx+23.79);
        return fract((a.x+a.y)*a.z);
      }
      float scBud(vec2 v) {
        vec2 p=floor(v),q=fract(v);
        q=q*q*(3.0-2.0*q);
        float a=mix(scBudHash(p),scBudHash(p+vec2(1.,0.)),q.x);
        float b=mix(scBudHash(p+vec2(0.,1.)),scBudHash(p+vec2(1.,1.)),q.x);
        vec2 rate=fwidth(v);
        return (mix(a,b,q.y)-0.5)*(1.-smoothstep(.5,1.45,max(rate.x,rate.y)));
      }
    `,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
      float barkMask=step(surfaceAlbedo.g,surfaceAlbedo.r);
      vec2 fibre=vec2(scBranch.x+scBranch.z*.68,scBranch.y*.23+scBranch.z*.13);
      vec2 leaf=scBranch.xz+scBranch.y*vec2(.61,-.82);
      vec2 scPatch=mix(leaf*6.1,fibre*24.,barkMask);
      float relief=scBud(scPatch)*1.11+scBud(vec2(scPatch.y,-scPatch.x)*2.71)*.82;
      vec3 colourSlope=mix(vec3(.82,.68,.43),vec3(.58,.55,.49),barkMask);
      surfaceAlbedo*=clamp(vec3(.91)+relief*colourSlope,vec3(.25),vec3(1.57));
    `,
    };
  }
}
