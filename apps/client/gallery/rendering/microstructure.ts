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
   * @param hd - Enable the extra yarn band only for woven fabrics. */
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
      ...(detail.kind === "weave" && { SCENURGY_BUNDLE_HD: false }),
    };
    super(material, "Microstructure_" + detail.kind, 192, defines, true, true);
    this.detail = detail;
  }

  /** @param hd - Recompile only the weave program on a tier transition. */
  public setQuality(hd: boolean) {
    if (this.hd === hd || this.detail?.kind !== "weave") return;
    this.hd = hd;
    this.markAllDefinesAsDirty();
  }
  /** @param defines - Share a single extra program across all woven swatches. */
  public override prepareDefines(defines: MaterialDefines) {
    if (this.detail?.kind === "weave") defines.SCENURGY_BUNDLE_HD = this.hd;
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

  /** @returns One scalar in the scene's material UBO, or the standalone WebGL equivalent. */
  public override getUniforms() {
    return {
      ubo: [{ name: "detailAmount", type: "float", size: 1 }],
      fragment: "uniform float detailAmount;",
    };
  }

  /** @param buffer - Material UBO for the active submesh. */
  public override bindForSubMesh(buffer: UniformBuffer): void {
    buffer.updateFloat("detailAmount", this.detail?.strength ?? 0);
  }

  /** @param stage - Babylon shader stage.
   * @returns A statically selected, derivative-filtered pattern. No texture
   * fetches, per-frame JS or secondary geometry pass. The normal perturbation
   * uses screen derivatives of a scalar height. Projecting out the normal
   * component restricts it to the tangent plane even near silhouettes. */
  public override getCustomCode(stage: string): Record<string, string> | null {
    // A size-2 WebGL attribute expands to (u,v,0) when read as vec3.
    const vary = "varying vec3 detailPoint;";
    if (stage === "vertex")
      return {
        CUSTOM_VERTEX_DEFINITIONS: vary + "\nattribute vec3 detailCoord;",
        CUSTOM_VERTEX_UPDATE_POSITION: "detailPoint=detailCoord;",
      };
    if (stage !== "fragment") return null;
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
`;

/** Frequencies are art-directed in millimetres for the coarse relief.
 * As the pixel footprint grows, fade each band before it aliases. The last
 * channel is a shallow slope field, so a close-up catches moving light. */
const pattern: Record<GalleryDetail["kind"], string> = {
  // A single continuous material field in bind-space repeat units. No
  // face normal, atlas boundary or view can reset the course of a strand.
  // Cohesion at a corner matters more than matching one cut silhouette.
  laminate: `
    vec3 qCore=detailPoint;
    float pxCore=max(length(dFdx(qCore)),length(dFdy(qCore)));
    float broadCore=1.-smoothstep(.18,.82,pxCore);
    float fineCore=1.-smoothstep(.032,.155,pxCore);
    float gritFade=1.-smoothstep(.015,.067,pxCore);
    // Skew the domain before sampling. Long runs follow a common sheared
    // field, while the matrix between them buckles at two finer scales.
    vec3 basisCore=vec3(dot(qCore,vec3(.87,.27,-.41)),dot(qCore,vec3(-.38,.89,.19)),dot(qCore,vec3(.45,-.08,.83)));
    vec3 bendCore=vec3(detailNoise(basisCore*.59),detailNoise(basisCore*.43+41.7),detailNoise(basisCore*.68-3.6));
    vec3 core=basisCore+.63*bendCore+.071*sin(basisCore.yzx*3.47+basisCore.zxy*1.14);
    float bodyCore=detailNoise(core*vec3(.86,1.37,.41));
    float seamsCore=detailNoise(core.zxy*vec3(1.58,2.88,2.46)+2.2);
    float gritCore=detailNoise(qCore*10.3);
    float shredCore=smoothstep(.022,.33,gritCore+seamsCore);
    // Crushed lamellae between the two intertwined conduit runs. More
    // steel peels through where these anisotropic ridges bunch together.
    float ridgeCore=detailNoise(vec3(.91*core.x,6.13*(core.y+.21*core.z),1.49*core.z));
    float chipCore=smoothstep(.0,.11,ridgeCore+.17*bodyCore);
    float rimCore=1.-smoothstep(.01,.065,abs(ridgeCore));
    float pipeAxis=core.x+.36*core.z+.15*core.y+.068*sin(6.1*core.y+.79*core.z);
    float pipeCore=abs(sin(pipeAxis*2.19));
    float pipeSkin=1.-smoothstep(.116,.162,pipeCore);
    float pipeGate=smoothstep(-.1,.26,bendCore.z+.48*bodyCore-.29*seamsCore);
    float crimpCore=1.-smoothstep(.09,.23,abs(sin(9.8*core.z+8.4*core.y+1.6*bendCore.y)));
    float sleeve=crimpCore*(1.-smoothstep(.17,.244,pipeCore))*pipeGate;
    // Three-to-five filament bundles. Warp the whole family first, then
    // split individual strands; the curves can cross without resetting
    // at a panel boundary. Copper appears in sparse long exposed runs.
    float sheetCore=core.z-.23*core.x+.28*core.y+.31*bendCore.x;
    float bundleCore=sin(1.77*sheetCore+.41*sin(core.y*3.27+1.04*core.x));
    float wireSkin=(1.-smoothstep(.208,.253,abs(bundleCore)))*smoothstep(-.19,.17,bendCore.y-.37*bodyCore);
    float twistCore=sin(bundleCore*28.9+.33*sin(6.8*core.x+core.y*5.4));
    float fibresCore=1.-smoothstep(.63,.98,abs(twistCore));
    float copperCore=smoothstep(.041,.283,bodyCore+.68*bendCore.x);
    vec3 metalCore=mix(vec3(.64,.69,.71),vec3(1.68,1.44,1.22),.45+bodyCore);
    metalCore*=.81+.41*bodyCore+fineCore*(.85*seamsCore+.34*chipCore+.28*rimCore)+gritFade*(.44*gritCore+.32*shredCore);
    metalCore=mix(metalCore,vec3(2.26,2.53,2.76)*(.86+bodyCore+.29*ridgeCore),pipeSkin*pipeGate*fineCore);
    metalCore=mix(metalCore,vec3(3.64,3.54,3.18),sleeve*gritFade);
    vec3 cableCore=mix(vec3(1.85,2.08,2.3),vec3(4.05,1.79,.85),copperCore);
    metalCore=mix(metalCore,cableCore*(.69+gritFade*(1.02*fibresCore-.39)),wireSkin*fineCore);
    vec3 broadSlope=detailBand(.084*bodyCore);
    vec3 fineSlope=detailBand(.046*seamsCore+.014*chipCore+.012*rimCore+.075*max(0.,1.-43.*pipeCore*pipeCore)*pipeGate+.024*wireSkin);
    vec3 gritSlope=detailBand(.007*gritCore+.008*shredCore+.016*wireSkin*fibresCore+.027*sleeve);
    vec2 detailGradient=(broadSlope.yz*broadCore+fineSlope.yz*fineCore+gritSlope.yz*gritFade)/max(.008,pxCore);
    detailGradient=clamp(detailGradient,vec2(-.76),vec2(.76));
    surfaceAlbedo*=mix(vec3(1.),metalCore,detailAmount*broadCore);
  `,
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
    float across=flow.x+.086*sin(flow.y*1.24+flow.x*1.73)+.033*sin(flow.y*2.6-flow.x*2.4);
    float pixelFlow=fwidth(across);
    vec3 filament=detailBand(detailNoise(vec3(across*8.1,flow.y*.27,17.)))*(1.-smoothstep(.08,.41,pixelFlow));
    vec3 bundle=detailBand(detailNoise(vec3(across*2.17,flow.y*.18,8.)))*(1.-smoothstep(.29,.96,pixelFlow));
    vec2 detailGradient=.36*filament.yz+.18*bundle.yz;
    surfaceAlbedo*=max(.16,1.+detailAmount*(1.47*filament.x+.85*bundle.x));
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
