import type {Survey,XYZ} from "../../../../../construction/observed-model";
import data from "./surfaces.generated.json";

import {southwestRoadInk} from "./observed-ground";

type Box=readonly [number,number,number,number];
export const southwestMidStreetBounds=data.bounds as unknown as Readonly<Record<string,Box>>;
export const southwestMidStreetMetrics={axes:data.axes,roadM2:data.roadM2,walkM2:data.walkM2} as const;
const cells=data.cells as Readonly<Record<string,Readonly<Partial<Record<"road"|"walk",readonly number[][][]>>>>>;
/** Class, position and identity are from the archive; widths are standard
 * visualization buffers only. No lane counts or access permissions are inferred. */
export function drawSouthwestMidStreets(s:Survey,cell?:string):number{
 let count=0;
 for(const id of cell===undefined?Object.keys(cells):[cell]){
  const data=cells[id];if(!data)continue;
  for(const kind of ["road","walk"] as const){
   const y=kind==="road"?.027:.052;
   const at=(p:number[]):XYZ=>[p[0]!,y,p[1]!];
   for(const [i,t] of (data[kind]??[]).entries()){
    const [a,b,c]=t;
    if(!a||!b||!c)throw Error("Invalid source pavement triangle");
    s.tri("kondratovo.southwest-mid-streets."+id+"."+kind,kind==="road"?"archivedCarriageway":"archivedWalk",kind==="road"?southwestRoadInk(id,i,t):"seamConcrete",at(a),at(b),at(c),[0,1,0]);
    count++;
   }
  }
 }
 return count;
}
