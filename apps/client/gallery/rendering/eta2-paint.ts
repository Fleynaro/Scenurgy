import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import type { MaterialDefines } from "@babylonjs/core/Materials/materialDefines";
import type { GalleryAnalyticPaint } from "@scenurgy/asset-sdk";

// Source-metre analytical paint. Inputs are only validated numeric uniforms;
// neither native image bytes nor shader text can cross the worker boundary.
const helpers=`
varying vec3 vEta;
float eRamp(float x,float b){
 float a=max(.0001,fwidth(x)*.58);
 return smoothstep(b-a,b+a,x);
}
float eBand(float x,float c,float r){
 return (1.-eRamp(abs(x-c),r))*clamp(2.*r/max(.0001,fwidth(x)),0.,1.);
}
float eHash(vec2 u){
 vec3 p=fract(u.xyx*vec3(.1031,.1030,.0973));
 p+=dot(p,p.yzx+33.33);
 return fract((p.x+p.y)*p.z);
}
float eNoise(vec2 p){
 vec2 v=fract(p),i=floor(p);
 v=v*v*(3.-2.*v);
 return mix(mix(eHash(i),eHash(i+vec2(1,0)),v.x),mix(eHash(i+vec2(0,1)),eHash(i+vec2(1,1)),v.x),v.y);
}
float eTick(vec2 d,float count,float coverage){
 float q=atan(d.y,d.x)*count/6.2831853;
 return eBand(fract(q+.5),.5,coverage*.5);
}

// Only the two extracted skin batches receive this field. The cockpit,
// well, glass, bearings, drives and modular resident have their own PBR.
vec3 colorEtaSkin(vec3 p){
 float x=abs(p.x),z=p.z,y=p.y;
 vec3 graphite=etaBase.rgb;
 vec3 enamel=etaColor.rgb;
 float size=etaColor.w;
 float planeY=-.088-.247*(x-.74)-.036*max(0.,z-1.38);
 float top=eRamp(y-planeY,-.016)*(1.-eRamp(y-planeY,.029));
 float deck=eRamp(z,.159)*top;
 // Fork head: diagonal transition into the inner stripe, then a wide
 // solid yellow tip bounded by the forward grey lip and the side wall.
 float flare=clamp((z-2.06)*4.,0.,1.);
 float leading=eRamp(z+.62*x,1.675-.14*(size-1.));
 float taper=eRamp(x,.60-.28*flare-.23*(size-1.));
 float broad=leading*taper;
 float bridge=1.-eRamp(z+.73*x,1.747-.04*(size-1.));
 float line=eBand(x,.450,.094*size)*bridge;
 float aftPoint=eRamp(z+.57*x,1.686-.13*(size-1.))*bridge*eRamp(x,.378);
 float lip=1.-eRamp(z-.54*x,2.553);
 float tip=max(broad,max(line,aftPoint))*lip*deck;
 // Uninterrupted mustard scuff panel just below the cockpit. Constrain
 // it to the triangular side fairings, never the curved canopy frame.
 float sill=eRamp(y-planeY,.013)*(1.-eRamp(z,.218))*eRamp(z,-1.556)*eRamp(x,.357)*(1.-eRamp(x,.739));
 float plate=eRamp(y-planeY,-.352)*(1.-eRamp(y-planeY,-.195))*eRamp(z,-.311)*(1.-eRamp(x,.472));
 float filled=max(tip,max(sill,plate));
 vec3 a=mix(graphite,enamel,filled);
 // The industry stencil follows the wing, not the cockpit's paint axis.
 vec2 d=vec2((x-.719)*1.026,z-1.074);
 float r=length(d);
 float disk=1.-eRamp(r,.153);
 float wheel=max(eBand(r,.141,.008),eBand(r,.112,.008)*eTick(d,6.,.70));
 wheel=max(wheel,(1.-eRamp(r,.076))*eTick(d,6.,.238));
 wheel=max(wheel,1.-eRamp(r,.042));
 a=mix(a,mix(vec3(.169,.173,.172),vec3(.010),wheel),etaOptions.x*disk*top);
 vec2 roundPos=vec2((x-.944)*1.055,z+.856);
 float crest=length(roundPos);
 float inn=max(eBand(crest,.117,.023),eBand(roundPos.x,0.,.018)*eRamp(abs(roundPos.y),.079));
 a=mix(a,mix(enamel*.67,vec3(.126,.033,.022),inn),etaOptions.x*(1.-eRamp(crest,.139))*top);
 float band=eBand(z-.066*x,-1.055,.123)*eRamp(x,1.282)*top;
 float bands=eBand(fract((z-.066*x+1.174)*etaOptions.y/.234),.5,.272);
 a=mix(a,enamel*.92,band*bands*step(.5,etaOptions.y));
 // Broad, low-contrast service panels. Restrict long continuous gaps to
 // the actual paint breaks; no high-contrast brick grid across the hull.
 vec2 q=vec2(x+.23*z+.22*y,z-.15*y);
 vec2 t=q*vec2(1.83,1.28);t.y+=.31*floor(t.x);
 vec2 uv=fract(t);
 float m=min(min(uv.x,1.-uv.x)/1.83,min(uv.y,1.-uv.y)/1.28);
 float cell=eHash(floor(t));
 float aa=max(.0001,max(fwidth(q.x),fwidth(q.y)));
 float seam=(1.-smoothstep(.0008,.0008+aa,m))*min(1.,.005/aa);
 float trim=(1.-smoothstep(.0006,.0006+aa,abs(m-.004)))*min(1.,.0024/aa);
 float hatch=eBand(uv.x,.55,.23)*eBand(uv.y,.075,.026)*step(.64,cell);
 float slits=hatch*eBand(fract(uv.x*23.),.5,.23);
 // Deck streaks use XZ. At steep sill walls sample YZ so edge-on
 // wear cannot turn into mile-long vertical cuts on a small fairing.
 vec3 nrm=abs(normalize(cross(dFdx(p),dFdy(p))));
 vec2 seed=mix(p.yz,p.xz,smoothstep(.31,.79,nrm.y));
 float grain=mix(eNoise(seed*156.),.5,smoothstep(.003,.019,aa));
 float oil=eNoise(seed*6.)*.54+eNoise(seed*13.)*.31+eNoise(seed*31.)*.15;
 float edge=1.-smoothstep(.004,.042,m);
 float flake=smoothstep(.71,.88,grain+edge*.018);
 float stain=smoothstep(.468,.75,oil)*(.36+edge*.51+.36*grain);
 a=mix(a,graphite*.77,etaOptions.w*flake*.37);
 a*=.96+.084*(cell-.5)+etaOptions.w*(.16*(grain-.5)-.47*stain);
 a*=1.-etaOptions.z*(.32*slits+.36*seam-.08*trim);
 return a;
}
float eGrooves(float z,float ribs){
 // Hinge axes are parallel to Z, so chord ribs stay attached to the leaf
 // through deployment, including presets with an initial non-zero angle.
 float outboard=(z+.72)/.793;
 float u=outboard*(ribs+1.);
 return eBand(fract(u+.5),.5,(ribs+1.)*.005)*step(.5,u)*step(u,ribs+.5);
}
vec3 colorEtaFoil(vec3 p){
 vec2 q=vec2(abs(p.x)+.25*p.y,p.z);
 float grain=eNoise(q*108.);
 float dirt=eNoise(q*4.)+.30*eNoise(q*24.);
 float ribs=eGrooves(p.z-etaOptions.z,etaOptions.y);
 vec3 pigment=etaColor.rgb*(.94-.31*smoothstep(.54,.91,dirt)*etaOptions.w+.07*(grain-.5));
 float lip=eBand(p.z-etaOptions.z,-.934,.012)+eBand(p.z-etaOptions.z,.470,.018);
 return mix(pigment,etaBase.rgb,clamp(.49*ribs+lip,0.,1.));
}

`;


/** Fixed procedural skin per native material. No scene-global plugin registration. */
export class Eta2Paint extends MaterialPluginBase {
 /** @param material - One preview PBR finish. @param paint - Checked immutable numeric domain. */
 constructor(material:PBRMaterial,private readonly paint:GalleryAnalyticPaint) {
   super(material,"Eta.PrivatePaint",90,{ETA_WING_MASK:true},true,true);
 }
 override getClassName():string {return "EtaLivery";}
 /** @param defines - Local PBR effect configuration, not a global material switch. */
 override prepareDefines(defines:MaterialDefines):void {Object.assign(defines,{ETA_WING_MASK:true});}
 override getUniforms() {return {
   ubo:["etaBase","etaColor","etaOptions"].map(name=>({name,size:4,type:"vec4"})),
   fragment:"uniform vec4 etaBase;\nuniform vec4 etaColor;\nuniform vec4 etaOptions;"
 };}
 /** @param b - Material's exact uniform block. */
 override bindForSubMesh(b:UniformBuffer):void {
   b.updateFloat4("etaBase",...this.paint.base);
   b.updateFloat4("etaColor",...this.paint.enamel);
   b.updateFloat4("etaOptions",...this.paint.controls);
 }
 /** @param stage - Babylon shader stage. @returns Concise analytic injection points. */
 override getCustomCode(stage:string):Record<string,string> {
  if(stage==="vertex")return {CUSTOM_VERTEX_DEFINITIONS:"varying vec3 vEta;",
   CUSTOM_VERTEX_MAIN_BEGIN:"vEta=position;"};
  return {CUSTOM_FRAGMENT_DEFINITIONS:helpers,
   CUSTOM_FRAGMENT_BEFORE_LIGHTS:"\nsurfaceAlbedo=etaOptions.x>1.5?colorEtaFoil(vEta/etaBase.w):colorEtaSkin(vEta/etaBase.w);\n"};
 }
}

