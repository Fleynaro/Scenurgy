import type {XYZ,XZ,Ink} from "../../../../../construction/observed-model";
import type {RoughFootprint,RoughProfile} from "../../../construction/rough-owner";
import {exterior} from "./exterior";
/** The two street views reveal the break in the silver roof and a dark gable.
 * The fence conceals the wall; its unmeasured eave/ridge split is a display
 * assumption inside the original absolute six-metre roof envelope. */
export function photoTwo(source:RoughFootprint,profile:RoughProfile){
 return exterior(source,profile,(s,shift)=>{
  const ring=source.parts[0]!.polys[0]!.rings[0]!;
  // Original ordered rectangle: two cross sections at the western and eastern gable.
  const P=ring.map(p=>[p[0]/100-shift[0],p[1]/100-shift[1]] as XZ);
  const h=[3.05,4.49,6,4.49,3.05],t=[0,.145,.50,.855,1];
  function section(left:XZ,right:XZ){return t.map((f,i)=>[left[0]+f*(right[0]-left[0]),h[i]!,left[1]+f*(right[1]-left[1])] as XYZ);}
  const start=section(P[0]!,P[3]!),end=section(P[1]!,P[2]!);
  for(let j=0;j<4;j++)s.quad("nc2.roof."+j,"foldedRoof","fadedZincRoof",start[j]!,end[j]!,end[j+1]!,start[j+1]!,[0,1,0]);
  for(const [i,sec] of [start,end].entries()){
   const across=sec[4]!.map((n,j)=>n-sec[0]![j]!);const normal:XYZ=[across[2]!*(i===0?1:-1),0,-across[0]!*(i===0?1:-1)];
   for(let j=1;j<4;j++)s.tri("nc2.gable."+i,"timberGable","shopWalnut",sec[0]!,sec[j]!,sec[j+1]!,normal);
  }
  if(s.lod!=="far"){
   const blend=(a:XYZ,b:XYZ,f:number):XYZ=>[a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1])+.015,a[2]+f*(b[2]-a[2])];
   const step=s.lod==="near"?20:8;for(let i=1;i<step;i++)for(let j=0;j<4;j++)s.rod("nc2.fold."+i+"."+j,"roofSeam","zinc",blend(start[j]!,end[j]!,i/step),blend(start[j+1]!,end[j+1]!,i/step),.014,.014,4);
   const sec=end,u:P2=vec(sec[0]!,sec[4]!),n:P2=[u[1],-u[0]],mid=sec[2]!;
   const pane=(id:string,finish:Ink,half:number,y0:number,y1:number,offset:number)=>{
    const at=(v:number,y:number):XYZ=>[mid[0]+u[0]*v+n[0]*offset,y,mid[2]+u[1]*v+n[1]*offset];
    s.quad("nc2.east."+id,"atticWindow",finish,at(-half,y0),at(half,y0),at(half,y1),at(-half,y1),[n[0],0,n[1]]);};
   // Looking from the public south-east station, one cream-framed single attic window is visible.
   const dir=vec(start[2]!,end[2]!); if(n[0]*dir[0]+n[1]*dir[1]<0){n[0]*=-1;n[1]*=-1;}
   pane("frame","frame",.58,3.46,4.83,.012);pane("glass","smokeGlass",.48,3.56,4.73,.02);
  }
  return {facadeEvidence:"paired street views: grey broken-pitch gable; covered walls provisional",reviewedStreetCameras:2,slopedRoofFaces:4,maxHeightM:6};
 },3.05);}
type P2=[number,number];
const vec=(a:XYZ,b:XYZ):P2=>{const x=b[0]-a[0],z=b[2]-a[2],d=Math.hypot(x,z);return [x/d,z/d];};