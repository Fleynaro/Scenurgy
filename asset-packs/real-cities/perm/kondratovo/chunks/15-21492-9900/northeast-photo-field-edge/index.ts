import type {Survey,XYZ,XZ,Ink} from "../../../../../construction/observed-model";
import {crown} from "../../../../../construction/street-plants";
import field from "./source.json";
import baked from "./generated.json";

export const northPhotoFieldBounds=baked.bounds;
export const northPhotoFieldMetrics=baked.metrics;
export const northPhotoFieldEvidence=field;
const name="kondratovo.mulyanka.photoFieldEdge";
const up:XYZ=[0,1,0];
const mid=(a:XZ,b:XZ):XZ=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
const point=(p:XZ,y:number):XYZ=>[p[0],y,p[1]];
const nUp=(a:XYZ,b:XYZ,c:XYZ):XYZ=>{
 const u:XYZ=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v:XYZ=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
 const x=u[1]*v[2]-u[2]*v[1],y=u[2]*v[0]-u[0]*v[2],z=u[0]*v[1]-u[1]*v[0];
 return y>=0?[x,y,z]:[-x,-y,-z];
};

export function drawNorthFieldRoof(s:Survey,key:string,owner:string,footprint:readonly XZ[],originalTop:number):number|undefined{
 const e=field.upperFront;
 if(owner!==e.owner||footprint.length!==4||originalTop!==e.ridgeHeightM)return;
 // The original flat height remains the maximum. Photos show the upper white
 // triangle over the fence; they never establish the color of the hidden walls.
 const wall=originalTop-e.riseEstimateM,k=e.frontEdge,a=footprint[k]!,b=footprint[(k+1)%4]!,
  c=footprint[(k+2)%4]!,d=footprint[(k+3)%4]!;
 const a0=point(a,wall),b0=point(b,wall),c0=point(c,wall),d0=point(d,wall);
 const r0=point(mid(a,b),originalTop),r1=point(mid(c,d),originalTop);
 s.quad(key+".observedRoof.0","observedUpperGableRoof","weatheredAnthraciteRoof",a0,d0,r1,r0,nUp(a0,d0,r1));
 s.quad(key+".observedRoof.1","observedUpperGableRoof","weatheredAnthraciteRoof",b0,c0,r1,r0,nUp(b0,c0,r1));
 const wind=Math.sign(footprint.reduce((sum,p,i)=>{const q=footprint[(i+1)%4]!;return sum+p[0]*q[1]-p[1]*q[0];},0));
 const out=(a:XZ,b:XZ):XYZ=>{const x=b[0]-a[0],z=b[1]-a[1],l=Math.hypot(x,z);return [wind*z/l,0,-wind*x/l];};
 const normal=out(a,b);
 s.tri(key+".frontGable","observedPaleUpperFront","chalk",a0,b0,r0,normal);
 s.tri(key+".unseenGable","archiveNeutralUpperVolume","baseGray",c0,d0,r1,out(c,d));
 const x=(a[0]+b[0])*.5,z=(a[1]+b[1])*.5,dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),
  p=(u:number,h:number,n:number):XYZ=>[x+dx/l*u+normal[0]*n,h,z+dz/l*u+normal[2]*n];
 if(s.baseFacadeLod!=="far"){
  s.quad(key+".atticTrim","observedUpperAtticTrim","civicFoundation",
   p(-.252,wall+.20,.014),p(.252,wall+.20,.014),p(.252,wall+.69,.014),p(-.252,wall+.69,.014),normal);
 }
 s.quad(key+".atticOpening","observedUpperAtticOpening","glass2",p(-.18,wall+.25,.023),p(.18,wall+.25,.023),
  p(.18,wall+.65,.023),p(-.18,wall+.65,.023),normal);
 return wall;
}

type Band="green"|"gravel";
const bands:Record<Band,[Ink,number,string]>={
 green:["roadsideTurf",.018,"observedPublicGrassShoulder"],gravel:["vergeDirtTread",.022,"observedPublicGravelShoulder"],
};
export function drawNorthPhotoFieldGround(s:Survey,cell?:string):void{
 for(const [id,tile] of Object.entries(baked.tiles)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [type,ts] of Object.entries(tile) as [Band,number[][][]][]){
   const [ink,h,tag]=bands[type],p=(a:readonly number[]):XYZ=>[a[0]!/1000,h,a[1]!/1000];
   for(const [a,b,c] of ts)s.tri(name+"."+type+"."+id,tag,ink,p(a!),p(b!),p(c!),up);
  }
 }
 for(const [id,bushes] of Object.entries(baked.growth)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [x,z,r,i] of bushes){
   // Approximate masses from the actual overgrown shoulder, not claimed
   // individual trees. Keep the drawn crown inside the baked safety envelope.
   const count=s.baseFacadeLod==="near"?3:s.baseFacadeLod==="mid"?2:1;
   for(let j=0;j<count;j++){
    const a=2.15*j+i!*1.7,t=r!*(count===1?0:.32),cx=x!+t*Math.cos(a),cz=z!+t*Math.sin(a),ry=r!*(.70+.14*Math.sin(i!+j));
    crown(s,name+".shrubs."+i+"."+j,j%2?"canopyCool":"canopyOlive",[cx,ry-.015,cz],r!*.70,ry,r!*.68,i!*9+j,true);
   }
  }
 }
}
