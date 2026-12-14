import { Camera } from "@babylonjs/core/Cameras/camera";
import type { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import type { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { Material } from "@babylonjs/core/Materials/material";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import { profile as p, type Shell } from "./scattering-profile";

/** Analytic thin-shell scattering in the inspector's existing PBR pass.
 * The scene supplies a live light, not a baked sun direction. Only convex
 * front faces participate: a sightline is integrated once, never per side. */
export class ScatteringShell extends MaterialPluginBase {
  /** @param material - Isolated optical finish. @param shell - Relative column parameters.
   * @param sun - Stage directional key. @param camera - Live orbit or parallel view. */
  constructor(
    material: PBRMaterial,
    private readonly shell: Shell,
    private readonly sun: DirectionalLight,
    private readonly camera: ArcRotateCamera,
  ) {
    super(material, "ScatteringShell", 198, { SCENURGY_THIN_SHELL: true }, true, true);
    material.transparencyMode = Material.MATERIAL_ALPHABLEND;
    material.disableDepthWrite = true;
    material.backFaceCulling = true;
    material.twoSidedLighting = false;
  }

  /** @returns Fixed-size uniforms. Values and orientations never change the shader key. */
  public override getUniforms() {
    return {
      ubo: [
        { name: "columnShape", size: 2, type: "vec2" },
        { name: "columnSun", size: 3, type: "vec3" },
        { name: "columnPower", size: 3, type: "vec3" },
        { name: "parallelEye", size: 3, type: "vec3" },
      ],
      fragment:
        "uniform vec2 columnShape;\nuniform vec3 columnSun;\nuniform vec3 columnPower;\nuniform vec3 parallelEye;",
    };
  }

  /** @param buffer - Current material UBO. Key rays point *away* from the light.
   * Parallel views have no single eye position; send their constant direction
   * instead. Perspective uses Babylon's per-fragment eye vector. */
  public override bindForSubMesh(buffer: UniformBuffer): void {
    const { direction, diffuse, intensity } = this.sun;
    const power = intensity / 2.4; // Unit gain under the authored studio key.
    buffer.updateFloat2("columnShape", this.shell.thickness, this.shell.density);
    buffer.updateFloat3("columnSun", -direction.x, -direction.y, -direction.z);
    buffer.updateFloat3("columnPower", power * diffuse.r, power * diffuse.g, power * diffuse.b);
    if (this.camera.mode === Camera.ORTHOGRAPHIC_CAMERA) {
      const direction = this.camera.position.subtract(this.camera.target).normalize();
      buffer.updateFloat3("parallelEye", direction.x, direction.y, direction.z);
    } else buffer.updateFloat3("parallelEye", 0, 0, 0);
  }

  /** @param stage - Babylon shader stage.
   * @returns Fragment-only optical closure. The inner-surface secant and upper
   * exponential are continuous at tangency; see scatteringOpacity for derivation.
   * Replace the solid BRDF with tinted incident radiance before tone mapping.
   * A weak angular phase term is bounded, and neither darkness nor a disabled
   * key can create a halo. No screen-space blur, extra texture or ray marching. */
  public override getCustomCode(stage: string): Record<string, string> | null {
    if (stage !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_BEFORE_FOG: `
      vec3 scatterEye=dot(parallelEye,parallelEye)>.5 ? parallelEye : viewDirectionW;
      float scatterMu=max(0.,dot(geometricNormalW,scatterEye));
      float scatterSun=dot(geometricNormalW,columnSun);
      float scatterRadius=1.-columnShape.x;
      float scatterB=sqrt(max(0.,1.-scatterMu*scatterMu));
      float scatterH=columnShape.x/${String(p.scaleHeights)};
      float scatterZ=max(0.,scatterB-scatterRadius)/columnShape.x;
      float scatterMu2=max(0.,1.-(scatterB*scatterB)/(scatterRadius*scatterRadius));
      float scatterSlant=sqrt(scatterH/(scatterH+scatterMu2));
      float scatterPath=scatterSlant*(1.+${String(p.tangentGain)}*scatterSlant*scatterSlant)
                        *exp(-${String(p.scaleHeights)}*scatterZ)
                        *(1.-smoothstep(${String(p.taper)},1.,scatterZ));
      float scatterDay=smoothstep(${String(p.twilight)},${String(p.daylight)},scatterSun)*(.54+.46*max(0.,scatterSun));
      float scatterAlpha=scatterDay*(1.-exp(-${String(p.peak)}*columnShape.y*scatterPath));
      float scatterPhase=dot(columnSun,scatterEye);
      vec3 scatterTint=surfaceAlbedo*columnPower*(1.18+.37*scatterPhase*scatterPhase);
      finalColor=vec4(scatterTint+finalEmissive,scatterAlpha*step(.00001,dot(columnPower,columnPower)));
    `,
    };
  }
}
