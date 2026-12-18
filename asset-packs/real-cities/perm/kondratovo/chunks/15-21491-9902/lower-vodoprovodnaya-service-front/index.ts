import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {lowerVodoprovodnayaRedFront as red} from "./g6457019532";
import {lowerVodoprovodnayaOchreFront as ochre} from "./g6457155362";

const ownerCell="x6-z5";
export const lowerVodoprovodnayaServiceFrontCards=[red.card,ochre.card] as const;
export const lowerVodoprovodnayaServiceFrontBounds={ [ownerCell]:[620,505,666,557] as const};
export const lowerVodoprovodnayaServiceFrontEvidence={
 // Original mapped centerline knots in ENU; retain connection to the recorded
 // road 7678982 at its first point, stop at the edge of the photographed apron.
 driveway:{id:"18979912",tile:"15/21491/9902",sourceIndex:131,widthM:3.60,
  axis:[[620.750,529.969],[623.924,527.113],[631.541,521.719],[648.999,507.123]] as readonly XZ[]},
 // Public footway is already built elsewhere. Offset the new barrier from it
 // rather than adding a second parallel path or closing the mapped approaches.
 existingWalk:{id:"1681789",origin:[623.924,527.113] as XZ,through:[677.591,576.988] as XZ,widthM:1.55},
 guard:{fromM:10.70,toM:33.60,offsetM:1.48,bays:8},
} as const;
const frame=(a:XZ,b:XZ)=>{
 const dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz);
 const u:XZ=[dx/L,dz/L],n:XZ=[u[1],-u[0]];return {u,n,L};
};
function driveway(s:Survey){
 const {axis,widthM}=lowerVodoprovodnayaServiceFrontEvidence.driveway,w=widthM/2;
 const normals=axis.slice(0,-1).map((a,i)=>frame(a,axis[i+1]!).n);
 // Miter the positive/negative rails at each recorded direction change instead
 // of layering rectangular slabs. Avoid visible holes and coplanar overlaps.
 const edges=axis.map((p,i)=>{
  const left=normals[i-1]??normals[i]!,right=normals[i]??left,
   mx=left[0]+right[0],mz=left[1]+right[1],d=mx*right[0]+mz*right[1];
  return (sgn:number):XYZ=>[p[0]+sgn*w*mx/d,.023,p[1]+sgn*w*mz/d];
 });
 for(let i=1;i<edges.length;i++){
  const a=edges[i-1]!,b=edges[i]!;
  s.quad("kondratovo.lowerVodoService.18979912."+i,"observedGravelApproach","vergeDirtTread",a(-1),a(1),b(1),b(-1),[0,1,0]);
 }
}
function guard(s:Survey){
 const {existingWalk:{origin,through},guard:g}=lowerVodoprovodnayaServiceFrontEvidence,{u,n}=frame(origin,through);
 const at=(d:number,y:number):XYZ=>[origin[0]+u[0]*d+n[0]*g.offsetM,y,origin[1]+u[1]*d+n[1]*g.offsetM];
 const size=(g.toM-g.fromM)/g.bays;
 const emit=(key:string,finish:"panelConcrete"|"shutterJoint"|"shutterBuff",d:number,y:number,w:number,h:number,t:number)=>
  s.box("kondratovo.lowerVodoService.guard."+key,"observedRoadsideGuard",finish,at(d,y),u,n,w,h,t);
 for(let i=0;i<g.bays;i++){
  const l=g.fromM+i*size,r=l+size,c=(l+r)/2;
  emit("base"+i,"panelConcrete",c,.123,size-.035,.246,.21);
  emit("infill"+i,"shutterBuff",c,.385,size-.08,.46,.045);
  emit("upperRail"+i,"shutterJoint",c,.843,size,.048,.045);
  emit("lowerRail"+i,"shutterJoint",c,.605,size,.041,.045);
  emit("post"+i,"shutterJoint",l,.472,.050,.790,.057);
  if(s.lod!=="far"){
   // Only the dark upper channels read as diagonal braces at street elevation.
   const dir=i%2===0;
   s.rod("kondratovo.lowerVodoService.guard.brace"+i,"observedRoadsideGuard","shutterJoint",
    at(l+.029,dir?.628:.82),at(r-.029,dir?.82:.628),.015,.015,s.lod==="near"?5:3);
  }
 }
 emit("postEnd","shutterJoint",g.toM,.472,.050,.790,.057);
}
/** Only the grassy/gravel apron between fence and visible open area. This is
 * an approximate panorama-derived ground treatment, not a mapped parcel. */
function brokenVerge(s:Survey){
 const {origin,through}=lowerVodoprovodnayaServiceFrontEvidence.existingWalk,{u,n}=frame(origin,through);
 const runs=[
  [10.7,2.4,3.8],[14.5,2.16,7.5],[19.1,2.0,9.55],
  [24.9,1.98,10.45],[30.4,1.98,8.35],[34.5,2.12,5.75],[37.2,2.75,3.33],
 ] as const;
 const positions=runs.map(([d,start,end])=>{
  const at=(t:number):XYZ=>[origin[0]+u[0]*d+n[0]*t,.014,origin[1]+u[1]*d+n[1]*t];
  const split=start+(end-start)*.68;return [at(start),at(split),at(end)] as const;
 });
 for(let i=1;i<positions.length;i++){
  const a=positions[i-1]!,b=positions[i]!;
  s.quad("kondratovo.lowerVodoService.verge.turf"+i,"observedGrassShoulder","roadsideTurf",a[0],a[1],b[1],b[0],[0,1,0]);
  s.quad("kondratovo.lowerVodoService.verge.earth"+i,"observedGravelShoulder","vergeDirtTread",a[1],a[2],b[2],b[1],[0,1,0]);
 }
}

/** Layer can be drawn without detailed buildings on the overview path. */
export function drawLowerVodoprovodnayaServiceFront(s:Survey,cell?:string,showBuildings=true,detail=true):number{
 if(cell!==undefined&&cell!==ownerCell)return 0;
 driveway(s);brokenVerge(s);guard(s);
 if(!showBuildings)return 0;
 red.place(s,detail?"panorama":"archive");
 ochre.place(s,detail?"panorama":"archive");
 return 2;
}
