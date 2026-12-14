import { sectionFinish } from "./section-finish";
import { laminateTools, laminateFinish } from "./laminate";
import type { MaterialDefines } from "@babylonjs/core/Materials/materialDefines";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import type { GalleryDetail } from "@scenurgy/asset-sdk";

/** Small-scale, dry surface detail. This uses the material's existing PBR pass.
 * A two-component fibre chart follows a combed surface. Grain and fabric
 * instead use immutable XYZ in metres, avoiding seams and texture swimming
 * when the client applies sparse morphs to the dynamic position stream.
 * Strength is a uniform, so adjusting it never generates new shader text. */
export class Microstructure extends MaterialPluginBase {
  /** Babylon probes the injection points from its base constructor before
   * assigning the derived instance fields. All patterns use the same hooks. */
  private readonly detail?: GalleryDetail;
  /** @param material - Viewer-owned PBR instance.
   * @param detail - Bounded presentation controls, independent of collision and opacity.
   * @param hd - Resolve finer yarn, fur pile or torn metal in the inspection tier. */
  constructor(
    material: PBRMaterial,
    detail: GalleryDetail,
    private hd = false,
  ) {
    // Babylon rebuilds the material's define list when a second finish
    // registers. Only the last plugin keeps its automatic class define.
    // Explicit flags are collected from every plugin on each rebuild.
    const defines = {
      ["SCENURGY_DETAIL_" + detail.kind.toUpperCase()]: true,
      ...(detail.nap !== undefined && { SCENURGY_PILE: true }),
      ...((detail.kind === "weave" || detail.nap !== undefined) && { SCENURGY_BUNDLE_HD: false }),
      ...(detail.kind === "laminate" && { SCENURGY_LAMINATE_HD: false }),
    };
    super(material, "Microstructure_" + detail.kind, 192, defines, true, true);
    this.detail = detail;
  }

  /** @param hd - Recompile only finishes with fine detail on a tier transition. */
  public setQuality(hd: boolean) {
    if (
      this.hd === hd ||
      (this.detail?.kind !== "weave" &&
        this.detail?.kind !== "laminate" &&
        this.detail?.nap === undefined)
    )
      return;
    this.hd = hd;
    this.markAllDefinesAsDirty();
  }

  /** @param defines - Share one extra program per quality-aware finish, not per strength. */
  public override prepareDefines(defines: MaterialDefines) {
    if (this.detail?.kind === "weave" || this.detail?.nap !== undefined)
      defines.SCENURGY_BUNDLE_HD = this.hd;
    if (this.detail?.kind === "laminate") defines.SCENURGY_LAMINATE_HD = this.hd;
  }

  /** @returns A distinct Babylon effect define per GLSL program. The base
   * constructor queries it before field initializers run, so use the supplied
   * plugin name. Otherwise the first material compiled can shade every cut. */
  public override getClassName(): string {
    return this.name;
  }

  /** @param attributes - Babylon effect's input list. Only opted-in draws need a datum. */
  public override getAttributes(attributes: string[]): void {
    attributes.push("detailCoord");
  }

  /** @returns Strength plus optional fibre length in the material UBO. */
  public override getUniforms() {
    return {
      ubo: [
        { name: "detailAmount", type: "float", size: 1 },
        ...(this.detail?.nap !== undefined ? [{ name: "detailNap", type: "float", size: 1 }] : []),
      ],
      fragment:
        "uniform float detailAmount;" +
        (this.detail?.nap !== undefined ? "\nuniform float detailNap;" : ""),
    };
  }

  /** @param buffer - Material UBO for the active submesh. */
  public override bindForSubMesh(buffer: UniformBuffer): void {
    buffer.updateFloat("detailAmount", this.detail?.strength ?? 0);
    if (this.detail?.nap !== undefined) buffer.updateFloat("detailNap", this.detail.nap);
  }

  /** @param stage - Babylon shader stage.
   * @returns A statically selected, derivative-filtered pattern. No texture
   * fetches, per-frame JS or secondary geometry pass. The normal perturbation
   * uses screen derivatives of a scalar height. Projecting out the normal
   * component restricts it to the tangent plane even near silhouettes. */
  public override getCustomCode(stage: string): Record<string, string> | null {
    // A size-2 WebGL attribute expands to (u,v,0) when read as vec3.
    const datum = this.detail?.kind === "section" ? "vec4" : "vec3";
    const vary = `varying ${datum} detailPoint;`;
    if (stage === "vertex")
      return {
        CUSTOM_VERTEX_DEFINITIONS: vary + `\nattribute ${datum} detailCoord;`,
        CUSTOM_VERTEX_UPDATE_POSITION: "detailPoint=detailCoord;",
      };
    if (stage !== "fragment") return null;
    if (this.detail?.kind === "section") {
      return {
        CUSTOM_FRAGMENT_DEFINITIONS: vary + noise + laminateTools,
        CUSTOM_FRAGMENT_BEFORE_LIGHTS: sectionFinish,
      };
    }
    if (this.detail?.kind === "laminate") {
      return {
        CUSTOM_FRAGMENT_DEFINITIONS: vary + noise + laminateTools,
        CUSTOM_FRAGMENT_BEFORE_LIGHTS: laminateFinish,
      };
    }
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: vary + noise,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS:
        pattern[this.detail?.kind ?? "grain"] +
        `
        vec3 dxDetail=normalize(dFdx(vPositionW)+vec3(1.e-9));
        vec3 dyDetail=normalize(dFdy(vPositionW)+vec3(1.e-9));
        vec3 slopeDetail=dxDetail*detailGradient.x+dyDetail*detailGradient.y;
        normalW=normalize(normalW-detailAmount*(slopeDetail-normalW*dot(normalW,slopeDetail)));
      `,
    };
  }
}

// Dot-scrambled fractional products decorrelate adjacent integer cells
// without periodic trigonometric precision loss high above the local origin.
// The cubic blend has zero slope at either end of a lattice interval.
const noise = `
float detailHash(vec3 p) {
  p=fract(p*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float detailNoise(vec3 p) {
  vec3 i=floor(p);
  vec3 f=fract(p);
  f=f*f*(3.-2.*f);
  vec3 x=vec3(1.,0.,0.), y=x.yxz, z=x.yzx;
  return mix(mix(mix(detailHash(i),detailHash(i+x),f.x),mix(detailHash(i+y),detailHash(i+x+y),f.x),f.y),
             mix(mix(detailHash(i+z),detailHash(i+x+z),f.x),mix(detailHash(i+y+z),detailHash(i+x+y+z),f.x),f.y),f.z)-.5;
}
// Pack pigment and its first screen derivatives BEFORE filtering. The
// footprint already depends on dFdx/dFdy or fwidth. Differentiating a
// faded height would require undefined higher derivatives in GLSL ES.
// The same scalar fade attenuates colour and both slopes at this pixel.
vec3 detailBand(float value) {
  return vec3(value,dFdx(value),dFdy(value));
}
#ifdef SCENURGY_PILE
// A true 2D field: four hash samples instead of eight for a 3D slice.
float detailPatch(vec2 p, float layer) {
  vec3 i=vec3(floor(p),layer);
  vec2 f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(detailHash(i),detailHash(i+vec3(1.,0.,0.)),f.x),
             mix(detailHash(i+vec3(0.,1.,0.)),detailHash(i+vec3(1.,1.,0.)),f.x),f.y)-.5;
}
vec3 pileBand(vec2 uv,float layer) {
  vec2 span=fwidth(uv);
  return detailBand(detailPatch(uv,layer))*(1.-smoothstep(.35,1.45,max(span.x,span.y)));
}
#endif
`;

/** Frequencies are art-directed in millimetres for the coarse relief.
 * As the pixel footprint grows, fade each band before it aliases. The last
 * channel is a shallow slope field, so a close-up catches moving light. */
const pattern: Record<Exclude<GalleryDetail["kind"], "laminate" | "section">, string> = {
  // About 1 mm of fine grain over 3 and 9 mm pigment variations.
  // The green channel varies most to suggest local warmth in a dielectric.
  grain: `
    vec3 detailMM=detailPoint*1000.;
    float detailSpan=max(length(dFdx(detailMM)),length(dFdy(detailMM)));
    vec3 pores=detailBand(detailNoise(detailMM*1.27))*(1.-smoothstep(.54,1.95,detailSpan));
    vec3 smallPatch=detailBand(detailNoise(detailMM*.36))*(1.-smoothstep(1.3,4.7,detailSpan));
    float broadPatch=detailNoise(detailMM*.113)*(1.-smoothstep(4.,13.,detailSpan));
    vec2 detailGradient=.18*pores.yz+.08*smallPatch.yz;
    surfaceAlbedo*=1.+detailAmount*(vec3(.38*pores.x+.16*smallPatch.x)
       +vec3(.04,.23,.18)*(broadPatch+.6*smallPatch.x));
  `,
  // The sampler's U direction crosses a bundle. V follows growth. Each
  // sampled interval contains several fine fibres and a wider tonal band.
  // The two neighbouring sine phases bend the lines without moving roots.
  fibres: `
    vec2 flow=detailPoint.xy;
    #ifdef SCENURGY_PILE
      // A clipped pelt is not a comb or a feather. Break long contour lines
      // into short, overlapping locks with independent root directions.
      // Resolve millimetres in the bind chart, never screen pixels.
      // Nap stretches only the length, preserving the fine cross-section.
      vec2 pile=flow*vec2(1000.,mix(975.,295.,detailNap));
      float drift=detailPatch(pile*vec2(.044,.039),9.);
      float crossPile=pile.x+3.8*drift+.10*pile.y;
      vec2 lay=vec2(crossPile*.184,pile.y*.085);
      vec3 tuft=pileBand(lay,5.);
      vec2 detailGradient=.088*tuft.yz;
      float tint=.19*tuft.x;
      #ifdef SCENURGY_BUNDLE_HD
        // Offset shorter tips and longer guards in opposite directions.
        // Each scale disappears independently as its growth chart recedes.
        float curl=detailPatch(vec2(crossPile*.099,pile.y*.084),12.);
        vec2 guard=vec2((crossPile+1.45*curl)*.67,pile.y*.103);
        vec2 tip=vec2((crossPile-1.4*curl-.18*pile.y)*1.68,pile.y*.165);
        vec3 guards=pileBand(guard,19.);
        vec3 tips=pileBand(tip,37.);
        // A sparse tapered guard edge catches light even over darker
        // underfur. Fade the thin line sooner than the surrounding bundle.
        vec2 strand=vec2((crossPile+.91*curl)*.44,pile.y*.066);
        vec2 root=fract(strand)-.5;
        float variant=detailHash(vec3(floor(strand),65.))-.5;
        float distanceToShaft=abs(root.x-variant*(.25+.29*root.y));
        float taper=(1.-smoothstep(.04,.21-.15*root.y,distanceToShaft))
                     *(1.-smoothstep(.15,.49,abs(root.y)));
        vec2 width=fwidth(strand);
        vec3 shaft=detailBand(taper*variant)*(1.-smoothstep(.12,.58,max(width.x,width.y)));
        detailGradient+=.22*guards.yz+.24*tips.yz+.31*shaft.yz;
        tint+=.51*guards.x+.61*tips.x+.76*shaft.x;
      #endif
      surfaceAlbedo*=max(.2,1.+detailAmount*tint);
    #else
    float across=flow.x+.086*sin(flow.y*1.24+flow.x*1.73)+.033*sin(flow.y*2.6-flow.x*2.4);
    float pixelFlow=fwidth(across);
    vec3 filament=detailBand(detailNoise(vec3(across*8.1,flow.y*.27,17.)))*(1.-smoothstep(.08,.41,pixelFlow));
    vec3 bundle=detailBand(detailNoise(vec3(across*2.17,flow.y*.18,8.)))*(1.-smoothstep(.29,.96,pixelFlow));
    vec2 detailGradient=.36*filament.yz+.18*bundle.yz;
    surfaceAlbedo*=max(.16,1.+detailAmount*(1.47*filament.x+.85*bundle.x));
    #endif
  `,
  // Crossed slightly oblique threads avoid a projection seam on a sleeve.
  // The longer 4 mm mottling survives after the approximately 1 mm weave fades.
  weave: `
    vec3 textileMM=detailPoint*1000.;
    float footprint=max(length(dFdx(textileMM)),length(dFdy(textileMM)));
    vec3 thread=detailBand(sin(dot(textileMM,vec3(4.,.7,2.7)))*sin(dot(textileMM,vec3(-.5,4.2,.84))))
      *(1.-smoothstep(.25,1.1,footprint));
    vec3 tuft=detailBand(detailNoise(textileMM*.26))*(1.-smoothstep(1.5,6.,footprint));
    vec2 detailGradient=.07*thread.yz+.12*tuft.yz;
    surfaceAlbedo*=1.+detailAmount*(.18*thread.x+.37*tuft.x);
    #ifdef SCENURGY_BUNDLE_HD
      // A broad interlaced yarn remains individually resolvable after the
      // finer thread vanishes. Alternate the high strand at each crossing.
      // Filter both axes against their own screen-space frequency: on a
      // sloped seat the weft can remain in focus after the warp has faded.
      vec2 weavePhase=vec2(dot(textileMM,vec3(1.74,.22,1.14)),dot(textileMM,vec3(-.31,1.83,.68)));
      vec2 weaveWidth=max(abs(dFdx(weavePhase)),abs(dFdy(weavePhase)));
      vec2 visibleYarn=1.-smoothstep(vec2(1.3),vec2(3.1),weaveWidth);
      vec2 yarn=cos(weavePhase);
      vec3 warp=detailBand(yarn.x)*visibleYarn.x;
      vec3 weft=detailBand(yarn.y)*visibleYarn.y;
      vec3 knot=detailBand(yarn.x*yarn.y)*(1.-smoothstep(1.4,3.1,weaveWidth.x+weaveWidth.y));
      vec3 cloth=.47*warp+.42*weft+.31*knot;
      detailGradient+=.145*cloth.yz;
      surfaceAlbedo*=1.+detailAmount*.25*cloth.x;
    #endif
  `,
};

/** Derivative-filtered grain for static, opaque tile stocks. It is optional
 * even for HD: decoration is a material decision, not something inferred
 * from a name, colour, texture size or lighting. The material define excludes
 * the calculations entirely from economy and standard programs. */
export class StockGrain extends MaterialPluginBase {
  /** @param material - The same PBR draw that samples the provider's pigment.
   * @param amount - Independent authored pigment and slope scale in [0,1].
   * @param enabled - Whether the user has requested HD on a capable device. */
  constructor(
    material: PBRMaterial,
    private readonly amount: number,
    private enabled: boolean,
  ) {
    super(
      material,
      "StockGrain",
      193,
      { SCENURGY_STOCK: true, SCENURGY_STOCK_HD: false },
      true,
      true,
    );
  }
  /** @param hd - Recompile only on a quality transition, never on camera movement. */
  setQuality(hd: boolean) {
    if (hd === this.enabled) return;
    this.enabled = hd;
    this.markAllDefinesAsDirty();
  }
  /** @param defines - Babylon material key. No program per provider or strength. */
  public override prepareDefines(defines: MaterialDefines) {
    defines.SCENURGY_STOCK_HD = this.enabled;
  }
  /** @returns The uniform scalar, included in the same material UBO. */
  public override getUniforms() {
    return {
      ubo: [{ name: "stockGrain", size: 1, type: "float" }],
      fragment: "uniform float stockGrain;",
    };
  }
  /** @param buffer - Bound material, shared across matching draw ranges. */
  public override bindForSubMesh(buffer: UniformBuffer): void {
    buffer.updateFloat("stockGrain", this.amount);
  }
  /** @param stage - Babylon stage. @returns A filtered 3D noise octave at
   * 18 mm and a second at 4 mm. Statistics depend on real position rather
   * than texels, mesh triangulation, UV seams, or a screen-space overlay.
   * Only applied to unskinned stationary geometry in this local scene. */
  public override getCustomCode(stage: string): Record<string, string> | null {
    if (stage !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: "#ifdef SCENURGY_STOCK_HD\n" + noise + "\n#endif\n",
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
      #ifdef SCENURGY_STOCK_HD
        vec3 dxStock=dFdx(vPositionW),dyStock=dFdy(vPositionW);
        float pixelStock=max(length(dxStock),length(dyStock));
        vec3 fleck=detailBand(detailNoise(vPositionW*55.56))*(1.-smoothstep(.006,.021,pixelStock));
        vec3 tooth=detailBand(detailNoise(vPositionW*250.))*(1.-smoothstep(.0012,.005,pixelStock));
        surfaceAlbedo*=1.+stockGrain*(.26*fleck.x+.35*tooth.x);
        vec2 gradStock=.12*fleck.yz+.17*tooth.yz;
        vec3 slopeStock=normalize(dxStock+vec3(1.e-9))*gradStock.x+normalize(dyStock+vec3(1.e-9))*gradStock.y;
        normalW=normalize(normalW-stockGrain*(slopeStock-normalW*dot(slopeStock,normalW)));
      #endif
      `,
    };
  }
}
