import type {Survey,XYZ,Ink} from "../../../../../construction/observed-model";
import {lowerCourtNorthOwner} from "./g1724529380";
import {lowerCourtEastOwner} from "./g1580377494";
import {lowerCourtSmallEnclosure} from "./g6707668714";
import north from "./g1724529380.json";
import east from "./g1580377494.json";
import small from "./g6707668714.json";
import data from "./court.generated.json";

type Bounds=readonly [number,number,number,number];
const rows=[
 {cell:"x2-z3",owner:lowerCourtNorthOwner,source:north},
 {cell:"x3-z2",owner:lowerCourtEastOwner,source:east},
 {cell:"x3-z3",owner:lowerCourtSmallEnclosure,source:small},
] as const;
const bounds:Record<string,Bounds>={};
const keep=(id:string,[x,z]:readonly number[],r=0)=>{
 const b=bounds[id];bounds[id]=b?[Math.min(b[0],x!-r),Math.min(b[1],z!-r),Math.max(b[2],x!+r),Math.max(b[3],z!+r)]:[x!-r,z!-r,x!+r,z!+r];
};
const grounds=data.cells as Readonly<Record<string,Readonly<Record<string,number[][][]>>>>;
for(const [id,p] of Object.entries(grounds))for(const tri of Object.values(p).flat())for(const xy of tri)keep(id,xy);
for(const {cell,source} of rows)for(const part of source.parts)for(const shape of part.polys)for(const ring of shape.rings)for(const p of ring)keep(cell,[p[0]!/100,p[1]!/100],1.29);
export const lowerVodoprovodnayaCourtBounds=Object.freeze(bounds);
export const lowerVodoprovodnayaCourtCards=rows.map(({owner})=>owner.card);
export const lowerVodoprovodnayaCourtEvidence=Object.freeze({
 ...data.roadSources,green:data.green,entrances:data.anchors,approximateApproachM2:data.walkAreaM2,widthFallbackM:data.widthFallbackM,
});
/** Independent immutable source owners and outdoor shared geometry. The overview
 * can bypass entire archive building bodies and keeps the connected road/ground. */
export function drawLowerVodoprovodnayaCourt(s:Survey,id?:string,mode:"archive"|"panorama"="panorama",showBuildings=true):number{
 let n=0;
 if(showBuildings)for(const {cell,owner} of rows)if(id===undefined||id===cell){owner.place(s,mode);n++;}
 const palette:Record<string,readonly [Ink,number]>={road:["roadWingTarmac",.027],entryWalk:["footwayLinkPaving",.047],green:["roadsideTurf",.037]};
 for(const [cell,p] of Object.entries(grounds)){
  if(id!==undefined&&id!==cell)continue;
  for(const [kind,ts] of Object.entries(p)){
   const [ink,y]=palette[kind]!;
   for(const [a,b,c] of ts){
    const at=(p:number[]):XYZ=>[p[0]!,y,p[1]!];
    s.tri("kondratovo.lower-vodoprovodnaya."+cell+"."+kind,kind,ink,at(a!),at(b!),at(c!),[0,1,0]);
    n++;
   }
  }
 }
 return n;
}
