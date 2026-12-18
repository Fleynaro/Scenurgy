import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./grounds.generated.json";

type Bounds=readonly [number,number,number,number];
type Layer="walk"|"curb";
const cells=baked.cells as Readonly<Record<string,Partial<Record<Layer,number[][][]>>>>;
const bounds:Record<string,Bounds>={};
for(const [id,p] of Object.entries(cells)){
 const pts=Object.values(p).flat(2),east=pts.map(q=>q[0]!),north=pts.map(q=>q[1]!);
 bounds[id]=[Math.min(...east),Math.min(...north),Math.max(...east),Math.max(...north)];
}
export const northRetailTransverseWalkBounds=Object.freeze(bounds);
export const northRetailTransverseWalkEvidence={source,gapAxis:baked.gapAxis,gapM:baked.gapM,walkM2:baked.walkM2,curbM2:baked.curbM2};

const materials:Record<Layer,readonly [string,Ink,number]>={
 walk:["archiveTransverseWalk","roadWearDry",.034],
 curb:["observedLowWalkEdge","seamConcrete",.061],
};
/** The asphalt and two paler side edges reproduce only the documented gap,
 * not the older sidewalk, lawn, entrances, or the adjacent road. */
export function drawNorthRetailTransverseWalk(s:Survey,cell?:string,_buildings=true,_detail=true):0{
 for(const [id,p] of Object.entries(cells)){
  if(cell!==undefined&&cell!==id)continue;
  for(const kind of ["walk","curb"] as const){
   const [label,ink,h]=materials[kind],at=(p:number[]):XYZ=>[p[0]!,h,p[1]!];
   for(const [a,b,c] of p[kind]??[])s.tri("kondratovo.northRetailTransverseWalk."+id+"."+kind,
    label,ink,at(a!),at(b!),at(c!),[0,1,0]);
  }
 }
 return 0;
}
