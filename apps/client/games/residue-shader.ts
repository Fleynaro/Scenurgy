/** Eight simultaneous events; only 24 float4 uniforms change with a frame.
 * Each slot draws a maximum of eight wisps, three flames and one soft core. */
export const slots = 8;

/** The direction is a local vent axis, not "up". Fragments disperse along
 * independent inertial paths; no atmospheric column or camera-facing ring.
 * Every centre depends only on source pose, event seed and simulated age. */
export const residueVertex = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 view,projection;
uniform vec4 centres[${String(slots)}],flows[${String(slots)}],ages[${String(slots)}];
varying vec2 q;
varying vec4 state;
varying vec4 layer;

vec3 variation(vec3 v){
  v=fract(v*vec3(.1031,.11369,.13787));
  v+=dot(v,v.yzx+19.19);
  return fract((v.xxy+v.yxx)*v.zyx);
}
void main(){
  int slot=int(uv.x);
  vec4 clock=ages[slot];
  gl_Position=vec4(2.,2.,2.,1.);
  if(clock.x<0.) return;
  vec4 source=centres[slot], flow=flows[slot];
  float kind=position.z, j=uv.y;
  bool quiet=clock.z<0.;
  if(quiet && (kind>.5 || j>2.5))return;
  vec3 a=variation(vec3(j+1.,kind+1.,flow.w));
  vec3 b=variation(vec3(flow.w,kind+5.,j+9.));
  float delay=j<.5?0.:.15*b.y;
  float life=(clock.x-delay*.18)/(.76+.24*a.y);
  float heat=clock.y-delay;
  if(life<0. || life>=1. || (kind>.5 && (heat<0. || heat>=1.)))return;

  vec3 spray=normalize(b*2.-1.+vec3(.0001));
  spray+=flow.xyz*(.46+max(0.,-dot(spray,flow.xyz)));
  vec3 anchor=source.xyz+flow.xyz*source.w*.16;
  float angle=a.x*6.2831853+(b.z-.5)*life*2.4;
  vec2 axis=vec2(cos(angle),sin(angle));
  vec2 corner=position.xy;
  float radius;
  float fade=1.;
  if(kind<.5){
    // Two sheltered wisps linger near the contact. The others carry a
    // torn edge outwards, so old residue leaves the underlying cut visible.
    float push=j<1.5?.21:.48+.91*a.z;
    if(quiet){
      // Narrow exhaust from a puncture: move along its local normal, then
      // spread sideways instead of an atmospheric up-vector or a fireball.
      anchor+=source.w*(flow.xyz*(.14+6.2*life)+spray*(.18+2.1*life)*push);
    } else {
      anchor+=source.w*spray*push*(.08+1.09*(1.-exp(-6.*life))+.82*life);
    }
    radius=(j<1.5?1.02:.58+.38*b.y)*(.16+1.05*(1.-exp(-12.*life))+.93*life);
    fade=(j<.5?1.:smoothstep(0.,.057,life))*(1.-smoothstep(.36,1.,life));
    corner.y*=.71+.33*a.y;
  } else if(kind<1.5){
    anchor+=source.w*spray*(j<.5?.06:(.16+.52*a.z)*(1.-exp(-4.*heat)));
    radius=(j<.5?1.13:.73+.23*b.y)*(.36+.91*(1.-exp(-9.*heat))+.25*heat);
    fade=(j<.5?1.:smoothstep(0.,.08,heat))*(1.-smoothstep(.26,1.,heat));
  } else {
    if(heat>=.65)return;
    radius=1.26+.87*heat;
    fade=1.-smoothstep(.0,.65,heat);
  }
  vec4 eye=view*vec4(anchor,1.);
  // Limit the actual projected fill area (not world size) on a close pass.
  // Shrinking and fading before the near plane avoids a full-screen flash.
  float footprint=radius*source.w*max(abs(projection[1][1]),abs(projection[0][0]))/max(.001,abs(eye.z));
  fade*=1.-smoothstep(.43,1.2,footprint);
  if(fade<.002)return;
  radius*=min(1.,.52/max(.001,footprint));
  eye.xy+=source.w*radius*mat2(axis.x,axis.y,-axis.y,axis.x)*corner;
  gl_Position=projection*eye;
  q=position.xy;
  state=vec4(a.xy,life,clamp(heat,0.,1.));
  layer=vec4(kind,fade,clock.z,clock.w);
}`;

/** Premultiplied radiance and extinction share one pass. Four filtered
 * samples pull the edge apart at different scales. All texture channels
 * are scalar noise: neither the surface nor the puff has baked lighting. */
export const residueFragment = `
precision highp float;
uniform sampler2D eddies;
varying vec2 q;
varying vec4 state;
varying vec4 layer;
void main(){
  float rr=dot(q,q);
  if(rr>=1.)discard;
  float heat=state.w;
  float edge=1.-rr;
  vec3 rgb;
  float alpha;
  if(layer.x>1.5){
    float hot=exp2(-19.*rr);
    rgb=(vec3(1.,.39,.073)*exp2(-4.8*rr)+vec3(1.,.87,.64)*hot)*edge;
    alpha=hot*.37;
  }else{
    vec2 p=state.xy+q*(.069+.04*state.z);
    vec2 roll=vec2(.011,-.008)*layer.w;
    float n=texture2D(eddies,p+roll).r*.52+
      texture2D(eddies,2.13*p-1.2*roll).g*.27+
      texture2D(eddies,4.41*p+roll*1.47).b*.14+
      texture2D(eddies,9.28*p-roll*1.6).a*.07;
    float folds=clamp((n-.5)*2.3+.5,.0,1.);
    float body=smoothstep(.14,.84,edge*.72+folds*.68-.17)*edge;
    if(layer.x<.5){
      // A luminous, ragged edge cools into blue-grey vapour against black,
      // yet stays dense enough to veil a bright surface as the view turns.
      float ash=smoothstep(.1,.95,heat);
      vec3 soot=mix(vec3(.095,.105,.13),vec3(.43,.49,.57),folds);
      vec3 ember=vec3(.94,.24,.032)*smoothstep(.24,.84,folds);
      alpha=body*(.61+.06*layer.z);
      if(layer.z<0.){
        // No heat in these drifting wisps; the independent light is depth
        // tested behind the hull lip. Keep blue-grey smoke readable in orbit.
        alpha=body*.49;
        rgb=soot*alpha;
      }else{
        rgb=mix(soot*.41+ember,soot,ash)*alpha;
      }
    }else{
      float glow=smoothstep(.13,.87,folds+.21*edge-.38*heat);
      vec3 radiant=mix(vec3(.73,.063,.012),vec3(1.3,.47,.066),glow);
      radiant+=vec3(.32,.49,.46)*smoothstep(.79,1.,glow)*(1.-heat);
      rgb=radiant*body*(.87+.16*layer.z);
      alpha=body*.38;
    }
  }
  gl_FragColor=vec4(rgb,alpha)*layer.y;
}`;
