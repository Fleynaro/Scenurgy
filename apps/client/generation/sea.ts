import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";

/** Optical marine grain. A static shore silhouette stays faithful to the sampled
 * depth, collision and picking. Waves only disturb the light return; no extra
 * surfaces, screen copies or per-page textures. */
export class MarineFinish extends MaterialPluginBase {
  private clock = -1;
  private time = 0;

  /** @param material - Uncompiled shared PBR finish attached to this scene.
   * @param night - Sky darkness in [0,1]. @param hd - Resolve additional capillary waves. */
  constructor(
    material: PBRMaterial,
    private readonly night: () => number,
    private hd: boolean,
  ) {
    super(material, "MarineFinish", 154, { SCENURGY_MARINE: true }, true, true);
  }
  /** @param hd - Live material tier independent of terrain LOD. */
  setQuality(hd: boolean) {
    this.hd = hd;
  }
  /** @returns Shared phase, sky exposure and detail level, sampled once per draw. */
  override getUniforms() {
    return { ubo: [{ name: "scSea", size: 3, type: "vec3" }], fragment: "uniform vec3 scSea;" };
  }
  /** @param buffer - Shared material; a frame must not change phase mid-sheet.
   * Wrap only after an integer number of cycles for every wave direction. */
  override bindForSubMesh(buffer: UniformBuffer) {
    const frame = this._material.getScene().getFrameId();
    if (frame !== this.clock) {
      this.clock = frame;
      this.time = 2 * Math.PI * ((performance.now() % 64000) / 64000);
    }
    buffer.updateFloat3("scSea", this.time, 1 - 0.94 * this.night(), Number(this.hd));
  }
  /** @param stage - Babylon shader phase.
   * @returns Filtered optical normals in the same 128 m lattice as origin
   * rebasing. Each oblique wave advances an integer number of cycles per
   * page. Fine octaves fade before they can sparkle at flight distance. */
  override getCustomCode(stage: string): Record<string, string> | null {
    if (stage !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        vec2 tidePhase = vPositionW.xz * 0.0490873852;
        float tidePixel = max(length(dFdx(vPositionW.xz)),length(dFdy(vPositionW.xz)));
        // Bend the long swells around two slower, oblique wave trains.
        // Otherwise a high view exposes continuous straight, regular stripes.
        // All phase terms are integral: origin shifts and time wrap stay exact.
        vec2 seaPulse = sin(mat2(3.,4.,-5.,2.)*tidePhase + scSea.x * vec2(-3.,2.));
        vec2 seaSwell = sin(mat2(11.,-7.,4.,21.)*tidePhase
                           + 1.28*seaPulse.yx + .47*seaPulse + scSea.x * vec2(-6.,11.));
        vec2 seaChop = sin(mat2(56.,39.,-23.,66.)*tidePhase + 1.45*seaSwell + scSea.x*vec2(20.,-22.));
        vec2 seaSlopes = (.008*seaPulse + seaSwell*(.025+.011*seaPulse.yx))*(1.-smoothstep(.8,3.,tidePixel))
          + .062*seaChop*(1.-smoothstep(.26,.94,tidePixel));
        if (scSea.z > .5 && tidePixel < .29) {
          vec2 seaFine = sin(mat2(193.,-110.,57.,378.)*tidePhase + 1.29*seaChop.yx
                          + 1.3*seaSwell.xx + scSea.x*vec2(-41.,52.));
          seaSlopes += .058*seaFine*(1.-smoothstep(.05,.29,tidePixel));
        }
        normalW = normalize(normalW + vec3(seaSlopes.x,0.,seaSlopes.y));
        // Shallow-water pigment carries the breaker zone independently of
        // view distance. Let the wash fall apart into irregular short crests.
        float seaSurf = smoothstep(.058,.22,surfaceAlbedo.r);
        float seaRibbon = surfaceAlbedo.r + .008 * seaChop.x + .013 * seaSwell.y;
        // Optical wash recedes over the true submerged bed. Do not move
        // the survey's zero contour or render above dry land.
        float seaFoam = 1.-smoothstep(.002,.024,abs(seaRibbon-.185));
        alpha *= 1.-smoothstep(.189,.221,seaRibbon);
        float seaWash = .16 + .68*smoothstep(.3,1.42,seaSwell.x + .53*seaChop.y + seaSlopes.x*3.);
        surfaceAlbedo = mix(surfaceAlbedo,vec3(.78,.85,.84),seaSurf*seaWash);
      `,
      CUSTOM_FRAGMENT_BEFORE_FOG: `
        float seaMu = clamp(dot(normalW,viewDirectionW),0.,1.);
        vec3 seaReflect = reflect(-viewDirectionW,normalW);
        float seaReturn = .0204 + .9796*pow(1.-seaMu,5.);
        vec3 seaSky = mix(vec3(.64,.8,.89),vec3(.155,.367,.591),smoothstep(0.,.75,seaReflect.y));
        finalColor.rgb = mix(finalColor.rgb,scSea.y*seaSky,seaReturn*smoothstep(0.,.04,viewDirectionW.y));
        finalColor.rgb=mix(finalColor.rgb,scSea.y*vec3(.9,.95,.91),
                           seaFoam*(.61+.21*seaChop.y)*(1.-smoothstep(.25,1.,tidePixel)));
      `,
    };
  }
}
