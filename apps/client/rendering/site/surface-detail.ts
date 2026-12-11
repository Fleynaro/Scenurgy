import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";

/** Static metre-scale colour microstructure. Coarse silhouettes, measured surface heights
 * and all semantic identities stay the same across shader cost and camera distance. */
export class SiteSurfaceDetail extends MaterialPluginBase {
  /** @param m - Shared finish. @param stock - Physical kind controlling scale and direction. */
  constructor(
    m: PBRMaterial,
    private readonly stock: "earth" | "wood" | "water",
  ) {
    super(m, "site-surface-" + stock, 100, {}, true, true, true);
  }
  /** @param stage - Native shader stage. @returns Fragment albedo contribution for this stock. */
  public override getCustomCode(stage: string): Record<string, string> | null {
    if (stage !== "fragment") return null;
    const definitions = `
   float siteHash(vec2 p){ vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787)); q+=dot(q,q.yzx+19.19);return fract((q.x+q.y)*q.z); }
   float siteField(vec2 p){vec2 i=floor(p),v=fract(p);v=v*v*(3.-2.*v);return mix(mix(siteHash(i),siteHash(i+vec2(1,0)),v.x),mix(siteHash(i+vec2(0,1)),siteHash(i+vec2(1,1)),v.x),v.y);}
  `;
    const shader = {
      earth: `vec2 p=vPositionW.xz+vPositionW.y*vec2(.87,-.64);float blade=siteField(p*5.3);float soilPatch=siteField(p*.62);float fade=1.-smoothstep(.05,.6,length(fwidth(p)));surfaceAlbedo*=.90+.19*soilPatch+.14*(blade-.5)*fade;`,
      wood: `vec2 p=vec2(vPositionW.x+.8*vPositionW.z,vPositionW.y+.36*vPositionW.z);float f=siteField(p*vec2(1.2,15.)+siteField(p)*.8);surfaceAlbedo*=1.+.19*(f-.5)*(1.-smoothstep(.02,.3,length(fwidth(p))));`,
      water: `vec2 p=vPositionW.xz;float swell=siteField(p*vec2(.13,.62));float ripple=sin(.83*p.x+2.43*p.y+8.*swell);float fade=1.-smoothstep(.2,.95,length(fwidth(p)));surfaceAlbedo*=.96+.09*swell;surfaceAlbedo+=vec3(.017,.028,.023)*smoothstep(.91,.995,ripple)*fade;`,
    }[this.stock];
    return { CUSTOM_FRAGMENT_DEFINITIONS: definitions, CUSTOM_FRAGMENT_UPDATE_ALBEDO: shader };
  }
}
