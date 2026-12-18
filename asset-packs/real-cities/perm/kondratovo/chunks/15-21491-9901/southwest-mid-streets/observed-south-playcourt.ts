import type {Survey,XYZ,XZ,Ink} from "../../../../../construction/observed-model";
import {drawObservedSlideTower,drawObservedTwinSwings} from "./playcourt-equipment";
import source from "./observed-south-playcourt.generated.json";

type Bounds=readonly [number,number,number,number];
const patches=source.cells as Readonly<Record<string,Readonly<Record<string,number[][][]>>>>;
const bounds:Record<string,Bounds>={};
const equipmentCell="x7-z9";
const axis=source.propSites.axis as unknown as XZ;
const include=(id:string,[x,z]:readonly number[],r=0)=>{
 const b=bounds[id];bounds[id]=b?[Math.min(b[0],x!-r),Math.min(b[1],z!-r),Math.max(b[2],x!+r),Math.max(b[3],z!+r)]:[x!-r,z!-r,x!+r,z!+r];
};
for(const [id,p] of Object.entries(patches))for(const tri of Object.values(p).flat())for(const xy of tri)include(id,xy);
for(const p of [source.propSites.slide,source.propSites.swing])include(equipmentCell,[p.x,p.z],2.65);
export const southwestObservedPlaycourtBounds=Object.freeze(bounds);
export const southwestObservedPlaycourtEvidence=Object.freeze({
 ...source.metrics,tile:source.tile,playground:source.playground,green:source.green,
 accessRoad:source.accessRoad,approximate:source.approximate,witnesses:source.witnesses,
});
const inks:Record<string,readonly [Ink,number]>={pad:["vergeDirtTread",.047],approach:["footwayLinkPaving",.027],verge:["roadsideTurf",.041]};
export function drawSouthwestObservedPlaycourt(s:Survey,id?:string):number{
 let n=0;
 for(const [cell,p] of Object.entries(patches)){
  if(id!==undefined&&id!==cell)continue;
  for(const [tag,triangles] of Object.entries(p)){
   const [ink,y]=inks[tag]!;
   for(const [a,b,c] of triangles){
    const at=(p:number[]):XYZ=>[p[0]!,y,p[1]!];
    s.tri("kondratovo.vodoprovodnaya.6981965960."+cell+"."+tag,tag,ink,at(a!),at(b!),at(c!),[0,1,0]);
    n++;
   }
  }
 }
 if(id===undefined||id===equipmentCell){
  drawObservedSlideTower(s,source.propSites.slide,axis);
  drawObservedTwinSwings(s,source.propSites.swing,axis);
  n+=2;
 }
 return n;
}
