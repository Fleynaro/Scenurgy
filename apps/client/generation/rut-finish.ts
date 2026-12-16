import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import type { Scene } from "@babylonjs/core/scene";

/** Local water sheen on the existing opaque rut draw. The silt bed, tyre
 * plane and boundary remain authored geometry. No extra sampler, reflection
 * camera or draw; the broad reflection is of the sky, not nearby objects. */
export class RutFinish extends MaterialPluginBase {
  /** @param material - Native puddle finish (not shared with asphalt or sea).
   * @param scene - Ready viewer stage with its current horizon colour.
   * @param night - Current unlit fraction. @param hd - Add fine ripples. */
  constructor(
    material: PBRMaterial,
    private readonly scene: Scene,
    private readonly night: () => number,
    private hd: boolean,
  ) {
    super(material, "RutFinish", 155, { SCENURGY_RUT_LIQUID: true }, true, true);
  }

  setQuality(hd: boolean) {
    this.hd = hd;
  }

  override getUniforms() {
    return {
      ubo: [
        { name: "scRutSky", size: 4, type: "vec4" },
        { name: "scRutHd", size: 1, type: "float" },
      ],
      fragment: "uniform vec4 scRutSky; uniform float scRutHd;",
    };
  }

  override bindForSubMesh(buffer: UniformBuffer) {
    const { r, g, b } = this.scene.clearColor;
    // Current authored horizon (display space); keep sky return dark at night.
    buffer.updateFloat4("scRutSky", r * r, g * g, b * b, 0.065 + 0.935 * (1 - this.night()));
    buffer.updateFloat("scRutHd", Number(this.hd));
  }

  override getCustomCode(stage: string): Record<string, string> | null {
    if (stage !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        // World-metric shallow ripples only affect normals. Integer phase
        // over a 128 m page keeps their phase at stream-origin changes.
        vec2 rutQ = vPositionW.xz * 0.0490873852;
        float rutPixel = max(length(dFdx(vPositionW.xz)),length(dFdy(vPositionW.xz)));
        vec2 rutRoll = sin(mat2(459.,-198.,163.,326.) * rutQ);
        vec2 rutSlopes = .051*rutRoll*(1.-smoothstep(.022,.098,rutPixel));
        if (scRutHd > .5 && rutPixel < .028) {
          vec2 rutFine = sin(mat2(-1277.,1749.,1483.,838.)*rutQ + .94*rutRoll.yx);
          rutSlopes += .022*rutFine*(1.-smoothstep(.007,.028,rutPixel));
        }
        normalW = normalize(normalW + vec3(rutSlopes.x,0.,rutSlopes.y));
      `,
      CUSTOM_FRAGMENT_BEFORE_FOG: `
        // Dielectric water (n≈1.333): direct light remains the PBR path,
        // while a broad upper hemisphere grows at grazing angles.
        float rutMu = clamp(dot(normalW,viewDirectionW),0.,1.);
        float rutGrazing = 1.-rutMu;
        float rutF = .0204 + .9796 * pow(rutGrazing,5.);
        vec3 rutRay = reflect(-viewDirectionW,normalW);
        vec3 rutSky = scRutSky.rgb * mix(vec3(1.33),vec3(.73,.91,1.12),
                           smoothstep(0.,.8,rutRay.y));
        finalColor.rgb = mix(finalColor.rgb, scRutSky.w*rutSky,
                          rutF*smoothstep(0.,.04,viewDirectionW.y));
      `,
    };
  }
}
