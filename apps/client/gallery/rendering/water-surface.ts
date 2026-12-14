import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { MaterialDefines } from "@babylonjs/core/Materials/materialDefines";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import type { WaterClock } from "./water";

/** Wet surfaces retain normal PBR lighting. Their directional phase and
 * contact rings depend on the observer clock; no animation texture, mesh
 * upload or CPU particle pool. Low tiers drop the capillary octave. */
export class WaterSurface extends MaterialPluginBase {
  /** @param material - Per-domain water stock.
   * @param state - Pump and transport state owned by this instance.
   * @param airborne - Separate program for the airborne arc.
   * @param fine - Enable short waves and extra stream modulation in HD. */
  constructor(
    material: PBRMaterial,
    private readonly state: WaterClock,
    airborne: boolean,
    private fine: boolean,
  ) {
    super(
      material,
      "WaterSurface",
      191,
      { SCENURGY_WATER: true, SCENURGY_SPRAY: airborne, SCENURGY_FINE_WATER: false },
      true,
      true,
    );
  }
  override getClassName() {
    return "WaterSurface";
  }
  setQuality(fine: boolean) {
    if (fine !== this.fine) {
      this.fine = fine;
      this.markAllDefinesAsDirty();
    }
  }
  override prepareDefines(defines: MaterialDefines) {
    defines.SCENURGY_FINE_WATER = this.fine;
  }
  override getUniforms() {
    const names = ["liquidTime", "liquidRing", "liquidFlow", "waterHead", "waterTail"];
    return {
      ubo: names.map((name) => ({ name, size: 4, type: "vec4" })),
      fragment: names.map((n) => "uniform vec4 " + n + ";").join("\n"),
    };
  }
  /** @param b - Babylon's existing PBR uniform buffer, not an extra draw. */
  override bindForSubMesh(b: UniformBuffer) {
    const { phase, azimuth, pressure, field } = this.state;
    const s = field.spray;
    b.updateFloat4("liquidTime", phase, azimuth * Math.PI * 2, s?.parts.length ?? 0, s?.level ?? 0);
    b.updateFloat4("liquidRing", s?.centre[0] ?? 0, s?.centre[1] ?? 0, s?.start ?? 0, s?.end ?? 1);
    b.updateFloat4(
      "liquidFlow",
      field.current?.[0] ?? 0,
      field.current?.[1] ?? 0,
      s?.travel ?? 1,
      0,
    );
    b.updateFloat4(
      "waterHead",
      Number(pressure[0]),
      Number(pressure[1]),
      Number(pressure[2]),
      Number(pressure[3]),
    );
    b.updateFloat4(
      "waterTail",
      Number(pressure[4]),
      Number(pressure[5]),
      Number(pressure[6]),
      Number(pressure[7]),
    );
  }
  /** @param stage - Shader stage. Changes live normal, colour and opacity
   * before lighting, never paints a reflection or a baked incident light. */
  override getCustomCode(stage: string) {
    if (stage !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
      vec2 wp=vPositionW.xz-liquidRing.xy;
      float wt=liquidTime.x;
      float wfoam=0.0;
      #ifdef SCENURGY_SPRAY
        // A ballistic stream has constant horizontal velocity; the radial
        // coordinate, unlike altitude, increases on both sides of its apex.
        float u=clamp((length(wp)-liquidRing.z)/(liquidRing.w-liquidRing.z),0.,1.);
        float f=7.*u;
        float ww=f<1.?mix(waterHead.x,waterHead.y,f):
          (f<2.?mix(waterHead.y,waterHead.z,f-1.):
          (f<3.?mix(waterHead.z,waterHead.w,f-2.):
          (f<4.?mix(waterHead.w,waterTail.x,f-3.):
          (f<5.?mix(waterTail.x,waterTail.y,f-4.):
          (f<6.?mix(waterTail.y,waterTail.z,f-5.):mix(waterTail.z,waterTail.w,f-6.))))));
        if(ww<.0001) discard;
        float age=wt-u*liquidFlow.z;
        float seed=dot(normalize(wp+vec2(.00001)),vec2(12.4,17.8));
        float stripe=sin(age*31.+seed)+.5*sin(19.*age+.5*seed);
        #ifdef SCENURGY_FINE_WATER
          stripe+=.35*sin(83.*age+seed);
        #endif
        wfoam=smoothstep(.26,1.52,stripe)*(.34+.55*u);
        alpha=clamp((.51+.12*stripe+.24*wfoam)*sqrt(ww),0.,1.);
        normalW=normalize(normalW+vec3(.07*stripe,.12*sin(31.*age),.09*stripe));
      #else
        vec2 adv=wp-wt*liquidFlow.xy;
        vec2 tilt=vec2(sin(dot(adv,vec2(9.,5.))+2.*wt),cos(dot(adv,vec2(-6.,14.))-3.*wt))*.047;
        #ifdef SCENURGY_FINE_WATER
          tilt+=.027*vec2(sin(dot(adv,vec2(39.,-21.))+6.*wt),cos(dot(adv,vec2(24.,33.))-7.*wt));
        #endif
        // Fold azimuth into a single cell; cost doesn't grow with outlet count.
        if(liquidTime.z>0. && abs(vPositionW.y-liquidTime.w)<.003){
          float sector=6.28318530718/liquidTime.z;
          float a=atan(wp.y,wp.x+.000001)-liquidTime.y;
          float nearest=liquidTime.y+sector*floor(a/sector+.5);
          vec2 delta=wp-liquidRing.w*vec2(cos(nearest),sin(nearest));
          float size=clamp(.115*liquidRing.w,.06,.24);
          float d=length(delta)/size;
          float fall=waterTail.w*(1.-smoothstep(.22,2.5,d));
          float ring=sin(11.*d-12.*wt);
          tilt+=fall*ring*delta/(.0001+length(delta))*.23;
          wfoam=fall*(.83*(1.-smoothstep(.1,.75,d))+.32*smoothstep(.28,1.,ring));
        }
        normalW=normalize(normalW+vec3(tilt.x,0.,tilt.y));
      #endif
      surfaceAlbedo=mix(surfaceAlbedo,vec3(.69,.84,.86),clamp(wfoam,0.,.96));
      `,
    };
  }
}
