import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";

/** Add two analytic strip lights to coated surfaces in the studio. The stage
 * has direct lights but no environment texture. Keeping the softboxes in
 * reflection space makes the highlights follow curvature when the camera
 * moves. No cube-map uploads, additional surfaces or geometry passes. */
export class ClearFinish extends MaterialPluginBase {
  /** @param material - Stage-owned PBR finish.
   * @param strength - Relative reflected light, zero to one. */
  constructor(
    material: PBRMaterial,
    private readonly strength: number,
  ) {
    super(material, "ClearFinish", 195, {}, true, true);
  }
  /** @returns Per-material scalar. All active strengths use the same shader. */
  public override getUniforms() {
    return {
      ubo: [{ name: "studioCoat", size: 1, type: "float" }],
      fragment: "uniform float studioCoat;",
    };
  }
  /** @param buffer - Active PBR material buffer. */
  public override bindForSubMesh(buffer: UniformBuffer): void {
    buffer.updateFloat("studioCoat", this.strength);
  }
  /** @param stage - Shader target. @returns Linear radiance contribution
   * before tone mapping. Schlick's fifth power approximates the increase in
   * reflected light at grazing angles. A tilted ceiling strip and a horizon
   * card give the eye a stable reference for gentle changes of curvature. */
  public override getCustomCode(stage: string): Record<string, string> | null {
    if (stage !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
      vec3 studioRay=reflect(-viewDirectionW,normalW);
      float edge=1.-clamp(abs(dot(normalW,viewDirectionW)),0.,1.);
      float fresnel=.044+.43*edge*edge*edge*edge*edge;
      float sky=smoothstep(-.08,.16,studioRay.y);
      float sweep=studioRay.y+.13*studioRay.z-.16*studioRay.x;
      float strip=1.-smoothstep(.032,.112,abs(sweep-.57));
      float wall=1.-smoothstep(.01,.078,abs(sweep-.19));
      float grad=smoothstep(-.1,.91,studioRay.y);
      vec3 card=vec3(.76,.86,1.)*sky*(.29+grad*.72)+vec3(1.,.97,.92)*(strip*2.0+wall*1.25);
      finalDiffuse += studioCoat*fresnel*card;
    `,
    };
  }
}
