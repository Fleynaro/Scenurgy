import type { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";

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
  vec3 centre=normalize(vec3(.235,-.96,-.12));
  float axis=dot(d,centre);
  float edge=axis-.47;
  float t=axis-sqrt(max(0.,edge*(axis+.47)));
  vec3 n=normalize(max(0.,t)*d-centre);
  // Tile an intrinsic, mip-filtered moisture field in the local tangent
  // projection. Its surface normals and daylight follow the REAL key.
  vec2 uv=n.xz*1.65+n.y*vec2(.43,-.78);
  vec2 warp=texture2D(lattice,uv*.21).rg-.5;
  uv+=warp*.041;
  float band=texture2D(lattice,uv).r*.46+
             texture2D(lattice,uv*2.17).g*.30+
             texture2D(lattice,uv*4.63).b*.16+
             texture2D(lattice,uv*9.01).a*.08;
  float cloud=smoothstep(.43,.78,band);
  float day=max(0.,-dot(n,keyDirection));
  vec3 incident=keyColour*sqrt(clamp(day*power,0.,2.));
  vec3 surface=mix(vec3(.045,.117,.225),vec3(.284,.397,.51),cloud);
  vec3 lower=surface*(incident+vec3(.046,.062,.085));
  float haze=exp2(-abs(edge)*27.);
  float rim=exp2(-abs(edge)*174.);
  vec3 scatter=incident*(vec3(.058,.185,.34)*haze+vec3(.33,.49,.62)*rim);
  return mix(sky,lower,smoothstep(-pixel,pixel,edge))+scatter;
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
 * scalar values, not a picture or a lightmap. All five mip-filtered taps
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
 * @returns Caller-owned backdrop. Dispose via mesh.dispose(false, true); no
 * other observers, render loops, network resources or secondary scenes. */
export function createStars(scene: Scene, orbit = false, key?: DirectionalLight): Mesh {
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
      uniforms: ["worldViewProjection", ...(limb ? ["keyDirection", "keyColour", "power"] : [])],
      defines: limb ? ["#define ORBIT"] : [],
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
