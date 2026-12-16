import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { MaterialDefines } from "@babylonjs/core/Materials/materialDefines";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { GalleryTextureQuality } from "@scenurgy/asset-sdk";
import type { ProjectedMesh } from "@scenurgy/generation-pack";
import { highDetail } from "../gallery/rendering/quality";

// The active window origin moves by 128 m. Use integer lattice bases and
// wrap the four HASH INDICES, not the filtered sample or its derivatives.
// Independent side-by-side plots now sample the same grain at the seam.
// The worker still owns geology, slope, green cover, drainage and frost.
const field = `
#ifdef SCENURGY_EARTH
float earthRoughness=0.;
float earthHash(vec2 k) {
  vec3 q=fract(mod(k,128.).xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
// Return scalar pigment and its first derivative along each horizontal
// world axis. All axes have equal length, even when the basis is rotated.
vec3 earthBand(vec2 p, vec2 axis, float pixel) {
  float freq=length(axis), span=pixel*freq;
  if (span>=1.25) return vec3(0.);
  vec2 crossAxis=vec2(-axis.y,axis.x);
  vec2 g=vec2(dot(axis,p),dot(crossAxis,p));
  vec2 k=floor(g), u=fract(g), t=u*u*(3.-2.*u);
  float a=earthHash(k), b=earthHash(k+vec2(1.,0.));
  float c=earthHash(k+vec2(0.,1.)), d=earthHash(k+vec2(1.,1.));
  float h=mix(mix(a,b,t.x),mix(c,d,t.x),t.y)-.5;
  vec2 dh=6.*u*(1.-u)*vec2(mix(b-a,d-c,t.y),mix(c-a,d-b,t.x));
  return vec3(h,(dh.x*axis+dh.y*crossAxis)/freq)*(1.-smoothstep(.33,1.25,span));
}
#endif
`;

const response = `
#ifdef SCENURGY_EARTH
  vec2 earthEx=dFdx(vPositionW.xz), earthEz=dFdy(vPositionW.xz);
  float groundPixel=max(.46*max(length(earthEx),length(earthEz)),sqrt(abs(earthEx.x*earthEz.y-earthEx.y*earthEz.x)));
  vec2 fieldXZ=mod(vPositionW.xz,128.);
  vec3 loose=earthBand(fieldXZ,vec2(4.,-3.),groundPixel);
  vec3 crumbs=earthBand(fieldXZ,vec2(11.,16.),groundPixel);
  vec3 chips=earthBand(fieldXZ,vec2(-34.,47.),groundPixel);
  vec3 earthPatch=.18*loose+.30*crumbs+.35*chips;
  #ifdef SCENURGY_EARTH_FINE
    earthPatch+=.31*earthBand(fieldXZ,vec2(138.,59.),groundPixel);
  #endif
  // Flat grass is a continuation of the neighbouring soil, not a piece
  // of green concrete. Soften only the vertical skirt of this shallow
  // grass cap. Never alter a street curb, cut wall or actual steep rock.
  #ifdef SCENURGY_SOD
    float rim=1.-smoothstep(.04,.78,abs(normalW.y));
    normalW=normalize(mix(normalW,vec3(0.,1.,0.),.95*rim));
  #endif
  vec3 gritNormal=vec3(earthPatch.y,0.,earthPatch.z);
  normalW=normalize(normalW-.56*(gritNormal-normalW*dot(gritNormal,normalW)));
  // Pigment and specular spread vary independently. A negligible hue
  // shift on snow avoids green speckles after a seasonal transition.
  float earthTurf=clamp((surfaceAlbedo.g-surfaceAlbedo.r)*7.,0.,1.);
  vec3 pigment=vec3(.85*earthPatch.x)+earthTurf*vec3(.14,-.035,-.08)*loose.x;
  surfaceAlbedo=clamp(surfaceAlbedo*(vec3(1.)+pigment),vec3(0.),vec3(1.));
  earthRoughness=.115*crumbs.x-.075*loose.x+.046*chips.x;
#endif
`;

/** Renderer-only metric relief, no extra maps, meshes or draw passes.
 * A shader permutation is shared by all admitted surfaces per tier. */
export class EarthFinish extends MaterialPluginBase {
  /** @param material - The existing opaque terrain or lawn PBR pass.
   * @param kind - Only native, non-terraced garden caps can opt into sod.
   * @param tier - Independent of the geometric LOD. */
  constructor(
    material: PBRMaterial,
    private readonly kind: NonNullable<ProjectedMesh["groundProfile"]>,
    private tier: GalleryTextureQuality,
  ) {
    super(material, "EarthFinish", 193, {
      SCENURGY_EARTH_PLUGIN: true,
      SCENURGY_EARTH: false,
      SCENURGY_SOD: false,
      SCENURGY_EARTH_FINE: false,
    }, true, true);
  }

  /** @param tier - Retain uploaded geometry and albedo on tier changes. */
  setQuality(tier: GalleryTextureQuality) {
    if (this.tier === tier) return;
    this.tier = tier;
    this.markAllDefinesAsDirty();
  }

  public override getClassName() { return "EarthFinish"; }

  /** @param d - Eco and renderers without derivatives keep the old pass. */
  public override prepareDefines(d: MaterialDefines) {
    d.SCENURGY_EARTH = this.tier !== "eco";
    d.SCENURGY_SOD = this.kind === "sod" && this.tier !== "eco";
    d.SCENURGY_EARTH_FINE = highDetail(this.tier);
  }

  /** @param stage - PBR hook. No vertex displacement or view-space noise. */
  public override getCustomCode(stage: string): Record<string, string> | null {
    if (stage !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: field,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: response,
      CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS: `
#ifdef SCENURGY_EARTH
  metallicRoughness.g=clamp(metallicRoughness.g+earthRoughness,.05,1.);
#endif
`,
    };
  }
}
