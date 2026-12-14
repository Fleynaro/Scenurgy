import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Scene } from "@babylonjs/core/scene";
import type { Vec3 } from "@scenurgy/contracts";
import { StoneDetail } from "../stone-detail";
import type { SurfaceStudy } from "./projection";

type Finish = Exclude<SurfaceStudy, "rock">;
const roughness: Readonly<Record<SurfaceStudy, number>> = {
  timber: 0.58,
  slate: 0.68,
  plaster: 0.94,
  stone: 0.87,
  rock: 0.91,
};

// No owner IDs, addresses or camera transforms in shader source. All products
// use frame metres; two tiles meeting on one plane sample the same material,
// whether the caller supplied local vertices + origin or a frame-space mesh.
const definitions = `
float studyHash(vec2 uv) {
  vec3 v=fract(uv.xyx*vec3(.1031,.11369,.13787));
  v+=dot(v,v.yzx+19.19);
  return fract((v.x+v.y)*v.z);
}
float studyField(vec2 uv) {
  vec2 cell=floor(uv), w=fract(uv);
  w=w*w*(3.-2.*w);
  return mix(mix(studyHash(cell),studyHash(cell+vec2(1.,0.)),w.x),
             mix(studyHash(cell+vec2(0.,1.)),studyHash(cell+vec2(1.)),w.x),w.y);
}
// A joint below one pixel contributes only its area. Do not take derivatives
// through floor/fract: they spike at exactly the seams that need smoothing.
float studyJoint(vec2 tiles, vec2 size, float radius, float pixel) {
  vec2 edge=(.5-abs(fract(tiles)-.5))*size;
  return (1.-smoothstep(0.,radius+pixel,min(edge.x,edge.y)))*min(1.,radius/pixel);
}`;

const plane = `
vec3 reviewPoint=vPositionW;
vec3 reviewAxis=abs(vNormalW);
bool reviewTop=reviewAxis.y>max(reviewAxis.x,reviewAxis.z);
bool reviewSide=reviewAxis.x>reviewAxis.z;
vec2 planeUV=reviewTop ? reviewPoint.xz : (reviewSide ? reviewPoint.zy : reviewPoint.xy);
float px=max(.0001,length(fwidth(planeUV)));
float nearBand=1.-smoothstep(.028,.14,px);
float fineBand=1.-smoothstep(.003,.012,px);
`;

const modulation: Readonly<Record<Finish, string>> = {
  // Long boards and thin fibres run along vertical posts rather than around
  // them. Staggered board ends have a separate, wider scale than the fibres.
  timber: `
  vec2 woodUV=reviewTop ? planeUV : planeUV.yx;
  vec2 stock=vec2(2.24,.172);
  vec2 boardUV=woodUV/stock;
  boardUV.x+=studyHash(vec2(floor(boardUV.y),.53));
  float seam=studyJoint(boardUV,stock,.004,px);
  float plank=studyHash(floor(boardUV));
  float wander=studyField(woodUV*vec2(1.35,4.2));
  float knot=studyField(woodUV*vec2(3.,24.)+1.4*wander);
  float fibre=studyField(woodUV*vec2(8.,96.)+2.55*knot);
  float stain=.97+.19*(wander-.5)
      + nearBand*(.26*(plank-.5)+.42*(knot-.5)-.68*seam)
      + fineBand*.45*(fibre-.5);
  surfaceAlbedo*=clamp(stain,.30,1.37);
  `,
  // Uneven mineral tint across broad limewash, with finer aggregate close up.
  plaster: `
  float cloud=studyField(planeUV*.94);
  float floatMark=studyField(planeUV*vec2(3.2,8.4)+cloud);
  float sand=studyField(planeUV*98.);
  surfaceAlbedo*=1.+.14*(cloud-.5)+.13*(floatMark-.5)*nearBand+.22*(sand-.5)*fineBand;
  `,
  // A face-dependent shift makes different risers readable even when a
  // viewer looks straight at a flight and sees almost none of its treads.
  stone: `
  float depth=reviewTop?reviewPoint.y:(reviewSide?reviewPoint.x:reviewPoint.z);
  vec2 slabUV=planeUV+vec2(depth*.61,-depth*.18);
  float sediment=studyField(slabUV*vec2(3.,9.));
  float pits=studyField(slabUV*78.);
  float wash=studyField(slabUV*1.7);
  // Separate parallel vertical cut planes by their depth through the stone's
  // bedding. This stays continuous across coplanar triangles and owners.
  // No inferred step count, vertical stripes, new edge or changed support.
  float grain=(1.-smoothstep(.01,.18,reviewAxis.y))*sin(7.4*depth+.28*wash);
  float border=0.;
  if(reviewTop){
    vec2 size=vec2(.65,.42);
    vec2 blocks=planeUV/size;
    blocks.x+=.5*mod(floor(blocks.y),2.);
    border=studyJoint(blocks,size,.009,px);
  }
  surfaceAlbedo*=1.+.38*(wash-.5)+nearBand*(.43*(sediment-.5)-.52*border+.19*grain)+.5*fineBand*(pits-.5);
  `,
  // Dark roof slates are colour only. The real roof and its overhang
  // retain every original edge, including the opening under review.
  slate: `
  vec2 scale=vec2(.29,.22);
  vec2 course=planeUV/scale;
  course.x+=.5*mod(floor(course.y),2.);
  float gap=studyJoint(course,scale,.007,px);
  float value=studyHash(floor(course));
  float bloom=studyField(planeUV*21.);
  surfaceAlbedo*=.95+nearBand*(.41*(value-.5)-.66*gap)+.2*fineBand*(bloom-.5);
  `,
};

/** Fixed, linear albedo contribution; no displacement or optical identity.
 * Distinct static defines keep unlike plugins out of one Babylon effect. */
class StudyDetail extends MaterialPluginBase {
  constructor(
    material: PBRMaterial,
    private readonly profile: Finish,
  ) {
    super(
      material,
      "SurfaceStudy",
      100,
      { ["SCEN_STUDY_" + profile.toUpperCase()]: true },
      true,
      true,
      true,
    );
  }
  public override getCustomCode(stage: string): Record<string, string> | null {
    if (stage !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: definitions,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: plane + modulation[this.profile],
    };
  }
}

/** @param profile - Fixed display profile, never a provider or appearance ID.
 * @param tint - The same display RGB swatch as the matte inspection path.
 * @param scene - Owner of this material for the lifetime of the view.
 * @returns One renderer-owned dielectric material per profile and tint. */
export function makeStudy(profile: SurfaceStudy, tint: Vec3, scene: Scene): PBRMaterial {
  const material = new PBRMaterial("review-" + profile, scene);
  material.metallic = 0;
  material.roughness = roughness[profile];
  material.albedoColor = new Color3(...tint).toLinearSpace();
  material.directIntensity = 1.36;
  if (profile === "rock") new StoneDetail(material);
  else new StudyDetail(material, profile);
  return material;
}
