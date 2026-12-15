import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector4 } from "@babylonjs/core/Maths/math.vector";
import type { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";

/** Optional, domain-neutral inputs for the existing analytic horizon. Values
 * are intrinsic display RGB (packed RRGGBB), scale is in texture repetitions,
 * and all other scalar controls are unitless fractions. The renderer neither
 * imports a pack nor branches on object names. */
export interface OrbitLook {
  readonly low: number;
  readonly high: number;
  readonly cloud: number;
  readonly atmosphere: number;
  readonly glow: number;
  readonly scale: number;
  readonly threshold: number;
  readonly relief: number;
  readonly cloudCover: number;
  readonly settlements: number;
  readonly fissures: number;
  readonly shallows: number;
  readonly rings: number;
}

/** @param rgb - Intrinsic 24-bit colour. @returns The existing sky pass writes
 * display values directly, so do not apply an additional gamma transform. */
function pigment(rgb: number): Color3 {
  return Color3.FromInts((rgb >>> 16) & 255, (rgb >>> 8) & 255, rgb & 255);
}

const surfaceUniforms = [
  "lowPigment",
  "highPigment",
  "cloudPigment",
  "rimPigment",
  "accent",
  "terrain",
  "activity",
];

/** The cube is centred on the eye by the hosting viewer. Interpolate the local
 * ray, NOT a UV on the screen: stars stay put as the user orbits or pans. */
const vertexSource = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 ray;
void main(){
  ray=position;
  gl_Position=worldViewProjection*vec4(position,1.);
}`;

/** One pass, no alpha blend, no post-process. A jittered set of stars lives on
 * the six cube faces. Their point-spread width uses the pixel footprint instead
 * of a fixed texture resolution. Screen derivatives are evaluated on the
 * continuous ray before the face choice to avoid bright edge discontinuities. */
const fragmentSource = `
precision highp float;
varying vec3 ray;
#ifdef ORBIT
uniform sampler2D lattice;
uniform vec3 keyDirection;
uniform vec3 keyColour;
uniform float power;
#ifdef ORBIT_SURFACE
uniform vec3 lowPigment;
uniform vec3 highPigment;
uniform vec3 cloudPigment;
uniform vec3 rimPigment;
uniform vec3 accent;
uniform vec4 terrain;  // repetition, land threshold, ridge weight, cloud cover
uniform vec4 activity; // city light, fissures, shallow water, rings
#endif
#endif

vec3 jitter(vec3 p){
  p=fract(p*vec3(.1031,.11369,.13787));
  p+=dot(p,p.yxz+19.19);
  return fract((p.xxy+p.yxx)*p.zyx);
}
vec3 stars(vec3 d,float pixel){
  vec3 a=abs(d);
  vec3 face=a.x>max(a.y,a.z)?d.yzx:(a.y>a.z?d.zxy:d);
  // Different hemispheres use independent cell IDs. Keep the offset far
  // enough inside each cell that a bright point cannot straddle a face.
  vec2 grid=face.xy*(108./abs(face.z));
  vec3 h=jitter(vec3(floor(grid),sign(face.z)*11.));
  vec2 delta=(fract(grid)-.5)-(h.xy-.5)*.68;
  float hot=smoothstep(.987,1.,h.z);
  float radius=clamp(pixel*108./abs(face.z),.025,.21)*(.56+.46*hot);
  float rr=dot(delta,delta)/(radius*radius);
  float point=exp2(-1.8*rr)+hot*.075*exp2(-.13*rr);
  float lum=smoothstep(.89,1.,h.z)*(.48+.61*hot);
  return vec3(.012,.021,.042)+mix(vec3(.68,.82,1.),vec3(1.,.88,.73),h.y)*point*lum;
}
#ifdef ORBIT
// The companion has no World identity or geometry. Shoot an angular ray at
// a sphere one unit away. discriminant = cos(angle)^2 - cos(limb)^2.
// This is a backdrop only: no surface colour or lighting enters the asset.
vec3 orbital(vec3 d,vec3 sky,float pixel){
  #ifdef ORBIT_SURFACE
  // A +Z departure sees the edge in its lower third, not behind the camera.
  // Keep the horizon fixed in world space even as a pilot banks or free-looks.
  vec3 centre=normalize(vec3(-.28,-.91,.255));
  #else
  vec3 centre=normalize(vec3(.235,-.96,-.12));
  #endif
  float axis=dot(d,centre);
  float edge=axis-.47;
  float t=axis-sqrt(max(0.,edge*(axis+.47)));
  vec3 n=normalize(max(0.,t)*d-centre);
  // Tile an intrinsic, mip-filtered moisture field in the local tangent
  // projection. Its surface normals and daylight follow the REAL key.
  vec2 uv=n.xz*1.65+n.y*vec2(.43,-.78);
  #ifdef ORBIT_SURFACE
  uv*=terrain.x;
  #endif
  vec2 warp=texture2D(lattice,uv*.21).rg-.5;
  uv+=warp*.041;
  float band=texture2D(lattice,uv).r*.46+
             texture2D(lattice,uv*2.17).g*.30+
             texture2D(lattice,uv*4.63).b*.16+
             texture2D(lattice,uv*9.01).a*.08;
  float day=max(0.,-dot(n,keyDirection));
  vec3 incident=keyColour*sqrt(clamp(day*power,0.,2.));
  float haze=exp2(-abs(edge)*27.);
  float rim=exp2(-abs(edge)*174.);
  #ifdef ORBIT_SURFACE
  // Two extra taps of the same mipmapped lattice separate broad geology
  // from clouds. Curl the coastline using the low-frequency moisture field;
  // a smooth shelf on only the water side keeps islands sharply legible.
  vec4 plate=texture2D(lattice,uv*.137+warp*.068);
  vec4 drift=texture2D(lattice,uv*.43+warp*.119+vec2(.37,.71));
  float h=dot(vec3(plate.r,drift.g,band),vec3(.5,.32,.18));
  float coast=h-terrain.y;
  float shelf=(1.-smoothstep(.005,.087,abs(coast+.038)))*activity.z;
  float strata=1.-abs(2.*fract(h*6.+.4*band)-1.);
  float rock=mix(smoothstep(-.18,.18,coast),strata,.44*terrain.z);
  vec3 ground=mix(lowPigment,highPigment,rock);
  ground=mix(ground,accent,shelf*(1.-smoothstep(-.02,.026,coast)));
  float moisture=.25*plate.b+.35*drift.r+.4*band;
  float cloud=terrain.w*smoothstep(.41,.68,moisture);

  // A continuous ray-space footprint fades detail before the grazing limb
  // undersamples it. No per-district texture or frame-varying random seed.
  float footprint=max(length(dFdx(uv)),length(dFdy(uv)));
  float visible=1.-smoothstep(.007,.029,footprint);
  float lights=0.;
  if(activity.x>0.){
    // Existing low-frequency fields form wide, irregular bands of urban
    // density. Their gradients also bend the finer districts out of rows.
    float population=smoothstep(.33,.69,.64*plate.g+.36*drift.a);
    vec2 district=uv*6.6+vec2(drift.b+plate.g-1.,plate.a+drift.r-1.)*1.42;
    vec2 cell=floor(district);
    vec3 centreJitter=jitter(vec3(cell,.41));
    vec3 shape=jitter(vec3(cell,5.17));
    vec2 local=fract(district)-.5;
    vec2 offset=local-(centreJitter.xy-.5)*.41;
    vec2 turn=shape.xy-.5;
    vec2 bearing=turn*inversesqrt(max(.000001,dot(turn,turn)));
    vec2 ellipse=vec2(dot(offset,bearing),dot(offset,vec2(-bearing.y,bearing.x)));
    ellipse.y*=mix(1.05,1.88,shape.y);
    float radius=length(ellipse);
    float size=mix(.14,.38,centreJitter.z);
    float aa=clamp(footprint*3.5,.004,.041);
    float stroke=(1.-smoothstep(max(0.,.009-aa),.009+aa,abs(radius-size)))*min(1.,.013/aa);
    // Show oblique arc segments, not concentric outlines or grid axes.
    // Fade through cell boundaries and interrupt short spans with moisture.
    float segment=smoothstep(-.44,.18,ellipse.x/max(radius,.001));
    float cellFade=1.-smoothstep(.37,.49,max(abs(local.x),abs(local.y)));
    float gaps=smoothstep(.26,.61,.64*band+.36*drift.g);
    float districtLight=stroke*segment*cellFade*gaps*smoothstep(.23,.68,shape.z);
    float network=abs(.55*plate.a+.34*drift.b+.11*band-.52);
    float ribbons=exp2(-network*112.)*smoothstep(.34,.65,drift.r);
    float background=.082*population+.055*population*band;
    float city=(.82*districtLight+.28*ribbons)*mix(.28,1.,population);
    lights=activity.x*(background+city*visible)*(1.-smoothstep(.05,.87,day)*.87);
  }
  float seam=abs(plate.a*.58+drift.b*.29+band*.13-.5);
  float lava=activity.y*(.56*exp2(-seam*38.)+.88*exp2(-seam*145.)*visible);
  vec3 emission=accent*(lights+lava)*(1.-cloud);

  vec3 surface=mix(ground,cloudPigment,cloud);
  vec3 lower=surface*(incident+vec3(.046,.062,.085))+emission;
  vec3 scatter=incident*rimPigment*(.48*haze+.8*rim);
  #else
  float cloud=smoothstep(.43,.78,band);
  vec3 surface=mix(vec3(.045,.117,.225),vec3(.284,.397,.51),cloud);
  vec3 lower=surface*(incident+vec3(.046,.062,.085));
  vec3 scatter=incident*(vec3(.058,.185,.34)*haze+vec3(.33,.49,.62)*rim);
  #endif
  vec3 result=mix(sky,lower,smoothstep(-pixel,pixel,edge))+scatter;
  #ifdef ORBIT_SURFACE
  // Intersect a tilted plane through the sphere centre. Its normal points
  // away from the eye, so a non-positive denominator is a miss. Reject
  // far-side rings hidden by the solid limb. Ring radii are in units of the
  // centre distance and strictly outside the disc (sphere radius ~.883).
  if(activity.w>0.){
    vec3 plane=normalize(vec3(-.255,-.48,.87));
    float denom=dot(d,plane);
    float along=dot(centre,plane)/max(.001,denom);
    float radius=length(along*d-centre);
    float aa=max(.001,fwidth(radius));
    float density=smoothstep(.97-aa,.98+aa,radius)*(1.-smoothstep(1.04-aa,1.05+aa,radius));
    float fine=1.-smoothstep(.002,.01,aa);
    density*=.70+fine*(.11*sin(410.*radius)+.09*sin(870.*radius));
    density*=smoothstep(.001,.005,abs(radius-1.019));
    float visibleRing=step(.001,denom)*(1.-step(0.,edge)*step(t,along));
    vec3 sand=mix(highPigment,cloudPigment,.42);
    vec3 lit=sand*(vec3(.08)+keyColour*sqrt(abs(dot(plane,keyDirection))*power));
    result=mix(result,lit,density*visibleRing*activity.w);
  }
  #endif
  return result;
}
#endif
void main(){
  vec3 d=normalize(ray);
  float pixel=max(.00001,length(dFdy(d)));
  vec3 sky=stars(d,pixel);
  #ifdef ORBIT
    sky=orbital(d,sky,pixel);
  #endif
  gl_FragColor=vec4(sky,1.);
}`;

/** @param scene - Live Models scene. @returns A 64² tile of independent
 * scalar values, not a picture or a lightmap. All mip-filtered taps
 * sample this same allocation (21,844 bytes including the mip chain). */
function moisture(scene: Scene): RawTexture {
  const bytes = new Uint8Array(64 * 64 * 4);
  // Stable unsigned LCG; use the high byte rather than short-period low bits.
  let state = 0x527a12cf;
  for (let i = 0; i < bytes.length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    bytes[i] = state >>> 24;
  }
  const tile = RawTexture.CreateRGBATexture(
    bytes,
    64,
    64,
    scene,
    true,
    false,
    RawTexture.TRILINEAR_SAMPLINGMODE,
  );
  tile.name = "Orbit moisture";
  tile.wrapU = tile.wrapV = RawTexture.WRAP_ADDRESSMODE;
  return tile;
}

/** Construct a single, unpickable inspection sky. Coordinates are dimensionless;
 * all eight corners have radius one, so the host can scale to its far clip.
 * @param scene - Gallery scene that owns the mesh.
 * @param orbit - Add an illustrative atmospheric limb; off for deep space.
 * @param key - Live directional source. Without one, only stars are drawn.
 * @param look - Optional intrinsic terrain stops. Ignored outside the orbit pass.
 * @returns Caller-owned backdrop. Dispose via mesh.dispose(false, true); no
 * other observers, render loops, network resources or secondary scenes. */
export function createStars(
  scene: Scene,
  orbit = false,
  key?: DirectionalLight,
  look?: OrbitLook,
): Mesh {
  const limb = orbit && !!key;
  const mesh = new Mesh("Gallery stars", scene);
  const shell = new VertexData();
  const a = 1 / Math.sqrt(3);
  shell.positions = [
    -a,
    -a,
    -a,
    a,
    -a,
    -a,
    a,
    a,
    -a,
    -a,
    a,
    -a,
    -a,
    -a,
    a,
    a,
    -a,
    a,
    a,
    a,
    a,
    -a,
    a,
    a,
  ];
  shell.indices = [
    0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 3, 7, 0, 7, 4, 1, 5, 6, 1, 6, 2, 0, 4, 5, 0, 5, 1, 3, 2,
    6, 3, 6, 7,
  ];
  shell.applyToMesh(mesh);
  const material = new ShaderMaterial(
    "Inspection sky",
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ["position"],
      uniforms: [
        "worldViewProjection",
        ...(limb ? ["keyDirection", "keyColour", "power"] : []),
        ...(limb && look ? surfaceUniforms : []),
      ],
      defines: limb ? ["#define ORBIT", ...(look ? ["#define ORBIT_SURFACE"] : [])] : [],
      samplers: limb ? ["lattice"] : [],
      // Test against opaque work first, but don't put a depth barrier in front
      // of transparent canopies or windows. No shader discard or blending.
      needAlphaTesting: true,
    },
  );
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.fogEnabled = false;
  mesh.applyFog = false;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.material = material;
  if (limb) {
    material.setTexture("lattice", moisture(scene));
    // Surface controls are constant for the sky lease. Only the key needs
    // rebinding each frame. All presets share one compiled shader variant.
    if (look) {
      material
        .setColor3("lowPigment", pigment(look.low))
        .setColor3("highPigment", pigment(look.high))
        .setColor3("cloudPigment", pigment(look.cloud))
        .setColor3("rimPigment", pigment(look.atmosphere))
        .setColor3("accent", pigment(look.glow))
        .setVector4("terrain", new Vector4(look.scale, look.threshold, look.relief, look.cloudCover))
        .setVector4(
          "activity",
          new Vector4(look.settlements, look.fissures, look.shallows, look.rings),
        );
    }
    // Babylon directions follow emitted rays. The shader negates them to
    // obtain surface-to-light. 2.4 is the stage's nominal Studio key.
    mesh.onBeforeBindObservable.add(() => {
      material
        .setVector3("keyDirection", key.direction)
        .setColor3("keyColour", key.diffuse)
        .setFloat("power", key.isEnabled() ? key.intensity / 2.4 : 0);
    });
  }
  return mesh;
}
