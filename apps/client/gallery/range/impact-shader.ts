/** Each column in the three small uniform arrays describes one event, not
 * each ember. Inactive billboards degenerate outside the clip volume, so a
 * recycled slot cannot spend fill-rate or leave a stale flash in a new shot. */
export const burstSlots = 4;

/** Position.xy stores a unit quad, z its layer. UV selects a slot and local
 * particle ordinal. All motion is analytic in age: there is no catch-up loop
 * and the same impact looks identical after a missed animation frame. */
export const impactVertex = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 view, projection;
uniform vec4 origins[${String(burstSlots)}];
uniform vec4 directions[${String(burstSlots)}];
uniform vec4 clocks[${String(burstSlots)}];
varying vec2 q;
varying vec4 state;
varying vec2 tint;

// A hash in a bounded range also works on embedded GPUs without integer noise.
vec3 hash3(vec3 p){
  p=fract(p*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yxz+33.33);
  return fract((p.xxy+p.yxx)*p.zyx);
}
void main(){
  int slot=int(uv.x);
  vec4 clock=clocks[slot];
  gl_Position=vec4(2.,2.,2.,1.);
  if(clock.x<0.) return;
  vec4 origin=origins[slot];
  vec3 normal=directions[slot].xyz;
  float kind=position.z;
  float index=uv.y;
  vec3 noise=hash3(vec3(index+1.,kind+2.,clock.z));
  vec3 scatter=hash3(noise+vec3(1.01,.42,.7));
  float life=.295;
  float delay=0.;
  if(kind<.5){
    // Overlapping, independently cooling vapour lobes. The centre starts on
    // contact, while later lobes emerge from under the leading pressure front.
    life=1.1+noise.x*.76;
    if(index>.5) delay=.13*noise.z;
  } else if(kind<1.5){
    // A few slowly extinguishing flecks remain after the bright trails.
    life=index<28. ? .36+noise.x*.54 : .94+noise.x*1.12;
    delay=.061*scatter.y;
  }
  float t=(clock.x-delay)/life;
  if(t<0. || t>=1.) return;
  float radius=origin.w;
  vec3 v=normalize(scatter*2.-1.+vec3(.0001));
  v+=normal*(.3+max(0.,-dot(v,normal)));
  // Pulses push a narrow plume away from the surface. They read differently
  // from the wide burst even if the viewer cannot distinguish the colours.
  if(clock.w>.5) v=v*.72+normal*.84;
  vec3 centre=origin.xyz + normal*(.14*radius);
  vec2 corner=position.xy;
  vec2 offset=corner;
  if(kind<.5){
    float a=noise.y*6.28 + (scatter.x-.5)*1.9*t;
    vec2 spin=vec2(cos(a),sin(a));
    float f=index<.5 ? .12 : .43+noise.y*.75;
    centre+=radius*v*f*(.15+1.35*(1.-exp(-2.8*t)));
    float breadth=(index<.5 ? 1.2 : .44+scatter.z*.45);
    float swell=.24+1.21*(1.-exp(-6.*t))+.3*t;
    offset=mat2(spin.x,spin.y,-spin.y,spin.x)*corner*breadth*swell;
  } else if(kind<1.5){
    // Spark streaks follow projected translation. A head-on streak contracts
    // to a point instead of snapping to a random orientation.
    vec2 dir=(view*vec4(v,0.)).xy;
    float speed=length(dir);
    vec2 along=speed>.001 ? dir/speed : vec2(1.,0.);
    float travel=(index<28. ? 2.3 : 1.2) * (.68+1.8*noise.y);
    centre+=radius*v*travel*(t*(1.65-.65*t)+.042);
    float breadth=(.011+.021*noise.z)*(1.-.45*t);
    float trail=(index<28. ? .085 : .025)*travel*speed*(1.-t);
    offset=along*corner.x*(breadth+trail)+vec2(-along.y,along.x)*corner.y*breadth;
  } else {
    offset*=(clock.w>.5 ? vec2(2.28,.75) : vec2(1.57,1.48))*(.74+t);
  }
  vec4 eye=view*vec4(centre,1.);
  // Prevent large, close puffs from covering the lens when flying through
  // a fading cloud, and bound overlapping translucent fill in that case.
  float fade=smoothstep(.3,2.6,abs(eye.z)/radius);
  if(fade<.002) return;
  eye.xy+=offset*radius*sqrt(fade);
  gl_Position=projection*eye;
  q=corner;
  state=vec4(kind,t,noise.y,noise.z);
  tint=vec2(clock.w,fade*(.58+.42*clock.y));
}`;

/** One premultiplied draw combines absorbing vapour and radiant edges. The
 * RGB is authored display emission for these temporary particles, not a
 * colour grade or a light texture on the surviving object's material. */
export const impactFragment = `
precision highp float;
uniform sampler2D eddies;
varying vec2 q;
varying vec4 state;
varying vec2 tint;
void main(){
  float rr=dot(q,q);
  if(rr>=1.) discard;
  float t=state.y;
  float cool=tint.x;
  vec3 heat=mix(vec3(1.,.25,.035),vec3(.046,.45,1.),cool);
  vec3 hot=mix(vec3(1.,.8,.38),vec3(.49,.87,1.),cool);
  vec3 colour;
  float alpha;
  if(state.x<.5){
    // Each octave moves at a different rate so the ragged gas edge rolls
    // outward instead of scaling like a photograph on a flat sprite.
    vec2 p=state.zw+.065*q;
    vec2 roll=t*vec2(.032,-.057);
    float fog=texture2D(eddies,p+roll).r*.51
      +texture2D(eddies,2.27*p-roll).g*.27
      +texture2D(eddies,5.03*p+2.24*roll).b*.15
      +texture2D(eddies,10.6*p-3.*roll).a*.07;
    float edge=1.-rr;
    float density=smoothstep(.08,.92,edge+fog*.96-.56)*edge;
    float glow=1.-smoothstep(.075,.49,t+.24*(fog-.42)+.045*rr);
    vec3 soot=mix(vec3(.088,.082,.079),vec3(.37,.36,.36),fog);
    vec3 plasma=mix(heat,hot,smoothstep(.29,.93,1.-fog-.54*t));
    float body=density*(1.-smoothstep(.24,1.,t));
    alpha=body*(.55+.18*glow);
    colour=soot*alpha*(1.-glow) + plasma*glow*body*(1.3+state.z*.47);
  } else if(state.x<1.5){
    float head=smoothstep(-1.,.73,q.x);
    float streak=(1.-rr)*(1.-rr)*(.12+1.14*head);
    float energy=streak*(1.-smoothstep(.22,1.,t));
    colour=mix(heat,hot,1.-t)*energy*(1.92+state.z);
    alpha=energy*.18;
  } else {
    float decay=(1.-t)*(1.-t);
    float aureole=exp2(-5.*rr)*(1.-rr);
    float white=exp2(-34.*rr);
    colour=(hot*aureole+vec3(1.)*white*1.8)*decay;
    alpha=white*decay*.3;
  }
  gl_FragColor=vec4(colour,alpha)*tint.y;
}`;
