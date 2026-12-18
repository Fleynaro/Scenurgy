import type {Survey,XYZ,Ink,XZ} from "../../../../../construction/observed-model";
import {deciduousCrown} from "../../../../../construction/multi-stem-deciduous";
import data from "./grounds.generated.json";

type Bounds=readonly [number,number,number,number];
const boxes:Record<string,Bounds>={};
const grounds=data.cells as Readonly<Record<string,Readonly<Record<string,number[][][]>>>>;
function keep(id:string,x:number,z:number){
 const b=boxes[id];boxes[id]=b?[Math.min(b[0],x),Math.min(b[1],z),Math.max(b[2],x),Math.max(b[3],z)]:[x,z,x,z];
}
for(const [id,p] of Object.entries(grounds))for(const tri of Object.values(p).flat())for(const xy of tri)keep(id,xy[0]!,xy[1]!);
const treeOwner=([e,n]:readonly number[])=>`x${Math.floor(e!/96)}-z${Math.floor(n!/96)}`;
for(const q of data.grove){
 const key=treeOwner(q.at),[x,z]=q.at;
 keep(key,x!-q.radius,z!-q.radius);keep(key,x!+q.radius,z!+q.radius);
}
export const southernForestNetworkBounds=Object.freeze(boxes);
export const southernForestNetworkEvidence={
 axes:data.axes,seams:data.seams,bikeFork:data.bikeFork,joins:data.joins,nearUnjoined:data.nearUnjoined,excluded:data.excluded,missingEastPage:data.missingEastPage,
 lengthM:data.lengthsM,areaM2:data.areas,land:data.land,groveCount:data.grove.length,
};
const stem="kondratovo.southernForestNetwork.";
function groveTree(s:Survey,p:typeof data.grove[number],i:number){
 // The source is a woodland polygon, not an inventory of individual trees.
 const [x,z]=p.at as unknown as XZ,h=p.height,r=p.radius;
 const key=stem+"grove"+i;
 s.rod(key+".trunk","firstPassGroveTrunk","bark",[x,.008,z],[x+.07,h*.67,z-.04],.078,.031,s.lod==="near"?6:4);
 const n=s.wholeDistrictPreview&&s.baseFacadeLod!=="near"?1:s.lod==="near"?4:s.lod==="mid"?3:1;
 for(let j=0;j<n;j++){
  const a=i*.97+j*2.39,k=(j===0?.12:.49)*r,y=h*(j===0?.73:.61);
  deciduousCrown(s,key+".leaf"+j,[x+Math.cos(a)*k,y,z+Math.sin(a)*k],
   [r*(j===0?.70:.47),h*(j===0?.25:.17),r*(j===0?.69:.42)],a,
   i%6===0?"canopyFadedOchre":"canopyOlive",true);
 }
}
export function drawSouthernForestNetwork(s:Survey,id?:string,_showBuildings=true,detail=true):0{
 const style:Record<string,readonly [Ink,number]>={
  sourceBike:["roadWingTarmac",.036],sourceParkpath:["vergeDirtTread",.037],
  sourceGreen:["roadsideTurf",.017],
 };
 for(const [cell,p] of Object.entries(grounds)){
  if(id!==undefined&&cell!==id)continue;
  for(const [name,tris] of Object.entries(p)){
   const [ink,y]=style[name]!;
   for(const [a,b,c] of tris){
    const at=(q:number[]):XYZ=>[q[0]!,y,q[1]!];
    s.tri(stem+name+"."+cell,name,ink,at(a!),at(b!),at(c!),[0,1,0]);
   }
  }
 }
 if(detail)for(const [i,p] of data.grove.entries())if(id===undefined||id===treeOwner(p.at))groveTree(s,p,i);
 return 0;
}
