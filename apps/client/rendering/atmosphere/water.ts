import type { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import type { Vec3 } from "@scenurgy/contracts";
import { reflectedSky, type Atmosphere, type SkyFrame } from "@scenurgy/atmosphere-pack";

// Inverse lengths in lattice cells per metre. Pair oblique long swells
// (about 2.2 m x 0.5 m) with cross-wind wavelets (0.5 m x 0.1 m). Do not
// add a handful of pure sine waves: at grazing incidence that turns into
// a very regular checkerboard. Use these same vectors in the CPU reduction
// and shader so that translating a draw cannot tear the phase.
const k = [
  [0.4, -0.22],
  [0.59, 1.86],
  [1.65, -0.81],
  [3.87, 8.44],
] as const;
// Metres per active second in a fully developed wind. The shortest
// ripples advance less than the long swell; this is art-directed motion,
// not a simulation of hydraulic discharge or a wave dispersion solver.
const advance = [0.42, 0.42, 0.18, 0.18] as const;
const bands = [0, 1, 2, 3] as const;

/** A single optical clock per scene. It belongs to the sky, not the lifetime
 * of any particular lake or river tile. All active water finishes borrow it. */
export class WaterLight {
  /** Signed, reduced lattice phases at the logical origin of the displayed window. */
  public readonly phase: [number, number, number, number] = [0, 0, 0, 0];
  /** Dimensionless normal perturbation, not vertex height. */
  public slope = 0;
  /** Lower return, identical to the scene fog in linear light. */
  public horizon: Vec3 = [0, 0, 0];
  /** Broad-sky return above the transition. */
  public upper: Vec3 = [0, 0, 0];
  /** East component of the twilight lobe, pre-weighted for its fourth power. */
  public east = 0;
  /** South component in this same rebased frame. */
  public south = 0;
  private previous: SkyFrame | undefined;
  private readonly drift: [number, number, number, number] = [0, 0, 0, 0];
  /** @param period - Number of cells per side of the seed's own noise texture. */
  public constructor(public readonly period: number) {}

  /** Explicit reset, never an origin shift or a change of wind direction. */
  public rewind(): void {
    this.drift.fill(0);
  }

  /** @param p - The current admitted weather. @param sky - Live field sample.
   * @param origin - Displayed origin in logical metres, not the local eye.
   * @param seconds - Active time only; editing a paused clock does not move ripples.
   * @param wx - Signed wind axis X. @param wz - Signed wind axis Z.
   */
  public project(
    p: Atmosphere,
    sky: SkyFrame,
    origin: Vec3 | undefined,
    seconds: number,
    wx: number,
    wz: number,
  ): void {
    if (this.previous !== sky) {
      this.previous = sky;
      this.horizon = sky.horizon;
      this.upper = reflectedSky(p, sky);
      // Pack the fourth root so the soft twilight lobe needs only multiplies.
      const glow = Math.sqrt(Math.sqrt(p.exposure * sky.twilight));
      this.east = glow * sky.sun[0];
      this.south = glow * sky.sun[2];
    }
    const x = origin?.[0] ?? 0,
      z = origin?.[2] ?? 0;
    // A small residual slope in still air keeps the surface from reading
    // as a polished mirror; 8 m/s reaches half the remaining chop. A
    // saturating response bounds specular break-up even at maximal wind.
    const breeze = p.wind / (p.wind + 8);
    this.slope = 0.014 + 0.102 * breeze;
    for (const i of bands) {
      const [a, b] = k[i];
      // Two bounded, dispersive phase speeds, driven by wind components,
      // not speed multiplied by scene age. Changing bearing cannot teleport
      // a stationary crest, and a distant signed eye never reaches GLSL.
      const drift =
        (this.drift[i] - seconds * advance[i] * breeze * (a * wx + b * wz)) % this.period;
      this.drift[i] = drift;
      this.phase[i] = (((a * x + b * z) % this.period) + drift) / this.period;
    }
  }
}

/** Water-only PBR modifier. It runs before the horizon mask and native fog,
 * so even a grazing view attenuates at the boundary of the displayed ground.
 * Never insert a new surface or alter the normal used by physics or picking. */
export class WaterReflection extends MaterialPluginBase {
  /** @param material - Known water finish, before native shader compilation.
   * @param light - Per-viewport weather and reduced wave phases.
   * @param texture - The canopy's single, already mipmapped RGBA lattice. */
  public constructor(
    material: PBRMaterial,
    private readonly light: WaterLight,
    private readonly texture: RawTexture,
  ) {
    super(
      material,
      "ScenurgyWaterReflection",
      154,
      { SCEN_WATER_REFLECTION: true },
      true,
      true,
      true,
    );
  }
  /** @param samplers - Register one sampler, borrowing the existing texture. */
  public override getSamplers(samplers: string[]): void {
    samplers.push("scWaterLattice");
  }
  /** @returns Fourteen scalars shared by every visible batch, no extra texture. */
  public override getUniforms() {
    return {
      ubo: [
        { name: "scRipples", size: 4, type: "vec4" },
        { name: "scWind", size: 2, type: "vec2" },
        { name: "scBank", size: 4, type: "vec4" },
        { name: "scUpper", size: 4, type: "vec4" },
      ],
      fragment:
        "uniform vec4 scRipples; uniform vec2 scWind; uniform vec4 scBank; uniform vec4 scUpper;",
    };
  }
  /** @param buffer - The existing material UBO; no per-tile allocations. */
  public override bindForSubMesh(buffer: UniformBuffer): void {
    const w = this.light;
    buffer.setTexture("scWaterLattice", this.texture);
    buffer.updateFloat4("scRipples", ...w.phase);
    buffer.updateFloat2("scWind", 1 / w.period, w.slope);
    buffer.updateFloat4("scBank", ...w.horizon, w.east);
    buffer.updateFloat4("scUpper", ...w.upper, w.south);
  }
  /** @param stage - Native shader stage. @returns Filtered surface slopes
   * before light evaluation, and linear sky radiance before extinction. */
  public override getCustomCode(stage: string): Record<string, string> | null {
    if (stage !== "fragment") return null;
    const wave = k
      .map(([a, b]) => "dot(vPositionW.xz,vec2(" + a.toFixed(2) + "," + b.toFixed(2) + "))")
      .join(",");
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: "uniform sampler2D scWaterLattice;",
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        // Feather steep side faces out between Y projections .30 and
        // .84. The existing trilinear pyramid filters unresolved bands
        // to the mean, without a second reflection target or noise map.
        float scOpen = smoothstep(0.30,0.84,geometricNormalW.y);
        vec4 scUV = vec4(${wave})*scWind.x + scRipples;
        vec4 scLong = texture2D(scWaterLattice,scUV.xy)-0.5;
        // Warp fine ripples by the independent broad channels. A 0.056
        // texture cycle shifts a wavelet by at most ~1.8 cells in either
        // direction. Integer combinations retain periodicity over a wrap.
        vec2 scChopUV = scUV.zw + 0.056*scLong.zw;
        vec4 scChop = texture2D(scWaterLattice,scChopUV)-0.5;
        vec2 scFineUV = mat2(3.0,1.0,-1.0,2.0)*scChopUV + 0.028*scChop.xy;
        vec2 scCap = texture2D(scWaterLattice,scFineUV).zw-0.5;
        // Bilinear averages of centred 8-bit noise have about 0.19 RMS.
        // Feed the strongest term to the middle band to keep highlights
        // legible at arm's length without speckling the distant bank.
        vec2 scSlope = 1.31*scLong.xy + 1.86*scChop.zw + 1.24*scCap;
        normalW = normalize(normalW + scOpen*scWind.y*vec3(scSlope.x,0.0,scSlope.y));
      `,
      CUSTOM_FRAGMENT_BEFORE_FOG: `
        // Air/water F0 ~ ((1.333-1)/(1.333+1))^2. Only the broad sky
        // occupies this lobe: the two direct emitters use the native PBR.
        float scMu = clamp(dot(normalW,viewDirectionW),0.0,1.0);
        float scQ = 1.0-scMu;
        float scFresnel = 0.0204 + 0.9796*scQ*scQ*scQ*scQ*scQ;
        vec3 scRay = 2.0*scMu*normalW-viewDirectionW;
        vec3 scAmbient = mix(scBank.rgb,scUpper.rgb,smoothstep(0.0,0.44,scRay.y));
        float scFacing = max(0.0,dot(scRay.xz,vec2(scBank.w,scUpper.w)));
        scFacing *= scFacing;
        // Keep a broad, dim fraction of the canopy's low solar lobe
        // (sin(elevation) 0.07 through 0.47). End the reflection at the
        // surface plane rather than shining into an underwater observer.
        scAmbient += vec3(0.39,0.092,0.008)*scFacing*scFacing
          *smoothstep(0.0,0.07,scRay.y)*(1.0-smoothstep(0.07,0.47,scRay.y));
        finalColor.rgb = mix(finalColor.rgb,scAmbient,scFresnel*scOpen*smoothstep(0.0,0.03,viewDirectionW.y));
      `,
    };
  }
}
