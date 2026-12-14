import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import { type FinishFrame, wrapFinishCell } from "../finish-frame";

/** Static metre-scale colour microstructure. Coarse silhouettes, measured surface heights
 * and all semantic identities stay the same across shader cost and camera distance. */
export class SiteSurfaceDetail extends MaterialPluginBase {
  /** @param m - Shared finish. @param stock - Physical kind controlling scale and direction.
   * @param frame - Displayed survey frame, also used by the adjacent signed blocks. */
  constructor(
    m: PBRMaterial,
    private readonly stock: "earth" | "wood" | "water" | "leaf",
    private readonly frame: FinishFrame,
  ) {
    // Babylon caches effects by defines. A later plugin (the shared
    // horizon) can replace the class marker, so each different injection
    // needs its own composable key. Never include an owner or origin.
    super(
      m,
      "site-surface-" + stock,
      100,
      { ["SCEN_SITE_" + stock.toUpperCase()]: true },
      true,
      true,
      true,
    );
  }
  /** @returns One pair of lattice offsets for the two scales of a material. */
  public override getUniforms() {
    return {
      ubo: [{ name: "sitePhase", size: 4, type: "vec4" }],
      fragment: "uniform vec4 sitePhase;",
    };
  }
  /** @param buffer - Existing finish buffer. Read the active frame, not a queued origin. */
  public override bindForSubMesh(buffer: UniformBuffer): void {
    // Foliage shares the 5.3 samples/metre earth lattice. Integer
    // harmonics of a reduced phase stay periodic across a signed rebase.
    const p = this.frame[this.stock === "leaf" ? "earth" : this.stock];
    buffer.updateFloat4("sitePhase", p.x, p.y, p.z, p.w);
  }
  /** @param stage - Native shader stage. @returns Fragment albedo contribution for this stock. */
  public override getCustomCode(stage: string): Record<string, string> | null {
    if (stage !== "fragment") return null;
    const definitions = `
      float siteHash(vec2 v) {
        ${wrapFinishCell}
        vec3 q=fract(v.xyx*vec3(.1031,.11369,.13787));
        q+=dot(q,q.yzx+19.19);
        return fract((q.x+q.y)*q.z);
      }
      float siteField(vec2 p) {
        vec2 i=floor(p),v=fract(p);
        v=v*v*(3.-2.*v);
        return mix(mix(siteHash(i),siteHash(i+vec2(1,0)),v.x),
                   mix(siteHash(i+vec2(0,1)),siteHash(i+vec2(1,1)),v.x),v.y);
      }
    `;
    const shader = {
      earth: `
        vec2 p=vPositionW.xz+vPositionW.y*vec2(.87,-.64);
        float blade=siteField(p*5.3+sitePhase.xy);
        float soilPatch=siteField(p*.62+sitePhase.zw);
        float fade=1.-smoothstep(.05,.6,length(fwidth(p)));
        surfaceAlbedo*=.90+.19*soilPatch+.14*(blade-.5)*fade;
      `,
      leaf: `
        // Filtered albedo only. Triangle coverage still controls shadows,
        // contact and CPU visibility; never discard a hit in the shader.
        vec2 p=(vPositionW.xz+vPositionW.y*vec2(.73,-.94))*5.3+sitePhase.xy;
        float rangeAA=length(fwidth(p));
        float bush=siteField(p);
        float blade=siteField(vec2(3.*p.x+p.y,2.*p.y-p.x));
        float groups=(smoothstep(.25,.75,bush)-.5)*(1.-smoothstep(.25,1.45,rangeAA));
        float veins=(blade-.5)*(1.-smoothstep(.08,.78,rangeAA));
        surfaceAlbedo*=vec3(1.)+vec3(1.06,.89,.60)*groups+veins*.84;
      `,
      wood: `
        vec2 p=vec2(vPositionW.x+.8*vPositionW.z,vPositionW.y+.36*vPositionW.z);
        float f=siteField(p*vec2(1.2,15.)+sitePhase.zw+siteField(p+sitePhase.xy)*.8);
        surfaceAlbedo*=1.+.19*(f-.5)*(1.-smoothstep(.02,.3,length(fwidth(p))));
      `,
      water: `
        vec2 p=vPositionW.xz;
        float swell=siteField(p*vec2(.13,.62)+sitePhase.xy);
        float ripple=sin(.83*p.x+2.43*p.y+sitePhase.z+8.*swell);
        float fade=1.-smoothstep(.2,.95,length(fwidth(p)));
        surfaceAlbedo*=.96+.09*swell;
        surfaceAlbedo+=vec3(.017,.028,.023)*smoothstep(.91,.995,ripple)*fade;
      `,
    }[this.stock];
    return { CUSTOM_FRAGMENT_DEFINITIONS: definitions, CUSTOM_FRAGMENT_UPDATE_ALBEDO: shader };
  }
}
