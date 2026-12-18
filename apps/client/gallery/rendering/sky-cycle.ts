import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";

/** Smooth interpolation with zero velocity at each endpoint.
 * @param t - Normalised time beyond the first endpoint. */
function ease(t: number) {
  const f = Math.max(0, Math.min(1, t));
  return f * f * (3 - 2 * f);
}

/** @param phase - Day to civil twilight to moonlight [0,1].
 * @returns Correlated source and atmosphere coefficients. Airlight operates
 * in linear HDR before tone mapping; the horizon, like the legacy sky, is a
 * display colour. They are intentionally not the same numeric triplet. */
export function skyCycle(phase: number) {
  const warm = ease(phase * 2),
    dark = ease(phase * 2 - 1);
  const at = (a: number, b: number, c: number) => (1 - dark) * (a + (b - a) * warm) + dark * c;
  const mix = (a: Color3, b: Color3, c: Color3) => Color3.Lerp(Color3.Lerp(a, b, warm), c, dark);
  const sun = mix(new Color3(1, 0.92, 0.82), new Color3(1, 0.36, 0.115), new Color3(0.3, 0.49, 1));
  return {
    // The moon replaces the key, rather than adding another shadow pass.
    direction: new Vector3(
      at(0.73, 0.34, -0.63),
      at(-0.52, -0.073, -0.44),
      at(-0.35, -0.88, 0.56),
    ).normalize(),
    tint: sun,
    fill: mix(new Color3(0.75, 0.87, 1), new Color3(0.48, 0.49, 0.98), new Color3(0.25, 0.47, 1)),
    lightScale: at(1, 0.82, 0.246),
    bounce: at(1, 0.43, 0.157),
    horizon: mix(
      new Color3(0.81, 0.855, 0.87),
      new Color3(0.99, 0.53, 0.285),
      new Color3(0.123, 0.188, 0.314),
    ),
    air: mix(
      new Color3(0.56, 0.625, 0.772),
      new Color3(0.57, 0.336, 0.297),
      new Color3(0.099, 0.154, 0.274),
    ),
  };
}

// Directional cloud strata evaluated only by the opt-in sky box. No
// panorama assets, camera-space gradients on meshes, clock or frame loop.
export const cycleSky = `
precision highp float;
varying vec3 ray;
uniform vec3 toward;
uniform vec3 horizonTint;
uniform float phase;
uniform float cloudCover;
float hashCell(vec2 p) {
  vec3 r=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  r+=dot(r,r.yzx+33.33);
  return fract((r.x+r.y)*r.z);
}
float field(vec2 p) {
  vec2 uv=fract(p); uv=uv*uv*(3.-2.*uv);
  vec2 c=floor(p);
  return mix(mix(hashCell(c),hashCell(c+vec2(1.,0.)),uv.x),mix(hashCell(c+vec2(0.,1.)),hashCell(c+1.),uv.x),uv.y);
}
void main(){
  vec3 d=normalize(ray);
  float y=max(d.y,0.);
  float dusk=smoothstep(0.,.5,phase);
  float night=smoothstep(.5,1.,phase);
  vec3 mid=mix(mix(vec3(.25,.53,.79),vec3(.32,.25,.5),dusk),vec3(.012,.025,.083),night);
  vec3 sky=mix(horizonTint,mid,1.-exp(-y*7.));
  vec2 uv=d.xz/(.085+y);
  float clouds=field(uv)*.55+field(uv*2.26)*.26+field(uv*4.57)*.134+field(uv*10.26)*.056;
  float sun=max(0.,dot(d,toward));
  vec3 edge=mix(vec3(.965,.965,.975),vec3(.64,.385,.456),dusk);
  edge=mix(edge,vec3(.125,.169,.29),night);
  float thin=smoothstep(.37,.71,clouds)*smoothstep(.0,.11,y);
  sky=mix(sky,edge,.76*thin);
  vec3 disk=mix(vec3(.98,.82,.56),vec3(1.,.42,.155),dusk);
  sky+=(1.-night)*disk*(.6*pow(sun,37.)+.56*pow(sun,540.)+.62*smoothstep(.99984,.99995,sun))*(1.-.68*thin);
  // Soft stratus shares fixed world-direction noise; it is not a painted backdrop.
  if(cloudCover>0.) {
    float cloudBand=(field(uv*.38+vec2(4.,3.))*.60+clouds*.40-.5);
    float heightShade=smoothstep(.02,.72,y);
    vec3 sheet=mix(vec3(.756,.787,.829),vec3(.69,.722,.773),heightShade)
      +cloudBand*vec3(.125,.13,.142);
    sheet=mix(sheet,mix(vec3(.51,.443,.464),vec3(.095,.12,.171),night),dusk);
    sky=mix(sky,sheet,cloudCover);
  }
  gl_FragColor=vec4(sky,1.);
}`;
