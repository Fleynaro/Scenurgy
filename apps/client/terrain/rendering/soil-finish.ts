import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import { FinishFrame, wrapFinishCell } from "../../rendering/finish-frame";

/** One normalized byte vector on the actual display bank. No displaced
 * silhouettes, generated water, foliage masks or surrogate contact normals. */
export const soilAttribute = "scSoil";

/** Both the shader and its frame belong to a single optional presentation.
 * Only a successfully published origin changes the phase. The high quality
 * program has three noise evaluations, compact two. Both are texture-free. */
export class SoilFinish extends MaterialPluginBase {
  readonly frame = new FinishFrame();
  /** @param ground - Dedicated opaque PBR ground for signed owners only.
   * @param compact - Remove the finest, six-centimetre aggregate on small screens. */
  constructor(
    ground: PBRMaterial,
    private readonly compact: boolean,
  ) {
    super(
      ground,
      "ScenurgySoil",
      117,
      { SCEN_SOIL: true, SCEN_SOIL_COMPACT: compact },
      true,
      true,
      true,
    );
  }
  /** @param attributes - Attributes of this material's effect, not of water or cave materials. */
  public override getAttributes(attributes: string[]): void {
    attributes.push(soilAttribute);
  }
  /** @returns Period-reduced projection offsets, not global Float32 positions. */
  public override getUniforms() {
    return {
      ubo: [
        { name: "scLoam", size: 4, type: "vec4" },
        { name: "scGravel", size: 2, type: "vec2" },
      ],
      fragment: "uniform vec4 scLoam; uniform vec2 scGravel;",
    };
  }
  /** @param buffer - Shared by all banks in the active window. */
  public override bindForSubMesh(buffer: UniformBuffer): void {
    const { earth, vein } = this.frame;
    buffer.updateFloat4("scLoam", earth.x, earth.y, earth.z, earth.w);
    buffer.updateFloat2("scGravel", vein.x, vein.y);
  }

  /** @param stage - GLSL stage. @returns Colour and a bounded tangent
   * lighting perturbation. The four corner samples are reused for both the
   * interpolant and its analytic Hermite derivatives. No finite differences
   * across triangles or tile meshes; fwidth only filters sub-pixel detail. */
  public override getCustomCode(stage: string): Record<string, string> | null {
    if (stage === "vertex")
      return {
        CUSTOM_VERTEX_DEFINITIONS: `attribute vec4 ${soilAttribute}; varying vec4 scStation;`,
        CUSTOM_VERTEX_MAIN_BEGIN: `scStation=${soilAttribute};`,
      };
    if (stage !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        varying vec4 scStation;
        float scRoughGround;
        float scEarthHash(vec2 v) {
          ${wrapFinishCell}
          vec3 a = fract(v.xyx * vec3(.14387,.1291,.17621));
          a += dot(a,a.yzx + 29.31);
          return fract((a.x + a.z)*a.y);
        }
        vec3 scAggregate(vec2 p) {
          vec2 id=floor(p), t=fract(p);
          vec2 f=t*t*(3.0-2.0*t), g=6.0*t*(1.0-t);
          float a=scEarthHash(id), b=scEarthHash(id+vec2(1.,0.));
          float c=scEarthHash(id+vec2(0.,1.)), d=scEarthHash(id+vec2(1.));
          float low=mix(a,b,f.x), high=mix(c,d,f.x);
          vec2 rate=fwidth(p);
          float weight=1.0-smoothstep(0.37,1.04,max(rate.x,rate.y));
          return weight*vec3(mix(low,high,f.y)-0.5,mix(b-a,d-c,f.y)*g.x,(high-low)*g.y);
        }
      `,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        // Sample the signed vertex climate, not a colour classification.
        float scIce = (1.0 - smoothstep(.08,.25,scStation.x)) * smoothstep(.25,.82,normalW.y);
        float scSand = smoothstep(.42,.73,scStation.x) * (1.0 - smoothstep(.16,.32,scStation.y));
        float scWet = scStation.z*(1.0-scIce);
        float scRock = 1.0 - smoothstep(.57,.93,normalW.y);
        float scWeight = scStation.w;
        // Oblique sampling keeps steep slopes textured. The low band bends
        // the small clasts instead of exposing repeated, aligned unit grids.
        // Keep the warp mild: before footprint filtering, each component
        // of the Hermite derivative is at most 1.5. Thus a clast phase
        // moves <= 6.14 cells/m along either projection axis, and each
        // grit phase <= 17+.45*1.5*(5.3+2*.90*.62*1.5) < 22 cells/m.
        vec2 scRise = vec2(.39,-.52);
        vec2 scSection = vPositionW.xz + scRise*vPositionW.y;
        vec3 scBank = scAggregate(scSection*.62+scLoam.zw);
        vec3 scClast = scAggregate(scSection*5.3+scLoam.xy+scBank.x*vec2(.75,-.9));
        ${
          this.compact
            ? "vec3 scDust=vec3(0.);"
            : "vec3 scDust=scAggregate(scSection*17.+scGravel+scClast.x*vec2(-.45,.37));"
        }
        // Let fine aggregate contribute to mineral pigment and to the
        // microfacet lobe, not a second high-frequency geometric slope.
        // Dry compaction stays matte; damp unfrozen soil is smoother.
        float scVar = .53*scBank.x + .51*scClast.x + .23*scDust.x;
        float scDamp = scWet*(1.0-scRock);
        scRoughGround = clamp(.94-.27*scDamp+.10*scDust.x,.60,.99);
        vec3 scTint = mix(vec3(.85,1.,.69),vec3(1.,.81,.48),scSand);
        scTint = mix(scTint,vec3(.66,.80,.95),scWet);
        scTint = mix(scTint,vec3(1.03),scRock);
        scTint = mix(scTint,vec3(.28,.24,.18),scIce);
        // Hemispherical fill can already bring clean snow (B=0.88)
        // to display white before grain or grazing highlights. Reserve
        // headroom on its diffuse lobe only, before microstructure. A
        // scalar shoulder keeps the cold hue and vanishes on retained
        // contacts, warm mineral soil or material darker than 0.48.
        float scBright=max(max(surfaceAlbedo.r,surfaceAlbedo.g),surfaceAlbedo.b);
        float scExcess=max(0.,scBright-.48);
        float scReserve=scExcess*scExcess/(.30+scExcess);
        surfaceAlbedo *= 1. - scWeight*scIce*scReserve/max(.48,scBright);
        surfaceAlbedo = min(vec3(1.), surfaceAlbedo*clamp(1.+scWeight*scTint*scVar,.37,1.58));
        // A bounded texture slope in the tangent plane changes illumination,
        // never the geometric normal, water test, hit position or depth.
        vec2 scPitch = .038*scBank.yz + .093*scClast.yz;
        scPitch *= scWeight * (1.+.49*scRock) * (1.-.48*scWet-.55*scIce);
        vec3 scSlope = vec3(scPitch.x,dot(scPitch,scRise),scPitch.y);
        scSlope -= normalW*dot(normalW,scSlope);
        normalW = normalize(normalW-scSlope);
      `,
      CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS: `
        metallicRoughness.g=mix(metallicRoughness.g,scRoughGround,scStation.w);
      `,
    };
  }
}
