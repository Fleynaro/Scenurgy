import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./grounds.generated.json";

type Bounds = readonly [west:number,south:number,east:number,north:number];
type Layer = "road"|"walk";
const cells = baked.cells as Readonly<Record<string,Partial<Record<Layer,number[][][]>>>>;
const bounds:Record<string,Bounds> = {};
for(const [id,tris] of Object.entries(cells)){
 const p=Object.values(tris).flat(2),x=p.map(q=>q[0]!),z=p.map(q=>q[1]!);
 bounds[id]=[Math.min(...x),Math.min(...z),Math.max(...x),Math.max(...z)];
}
const material:Record<Layer,readonly [string,Ink,number]>={
 road:["archiveLocalCourtAccess","roadWingTarmac",.031],
 walk:["archiveCourtFootway","footwayLinkPaving",.051],
};
export const eastCivicCourtBranchesBounds=Object.freeze(bounds);
export const eastCivicCourtBranchesEvidence={
 source,contacts:baked.contacts,lengthM:baked.lengthM,pavingM2:baked.pavingM2,pavingByKind:baked.pavingByKind,
};

/** The surveyed path returns around the existing playground. New ribbon
 * pieces exclude prior pavement; they neither change the court nor fill it. */
export function drawEastCivicCourtBranches(s:Survey,cell?:string,_buildings=true,_detail=true):0{
 for(const [id,faces] of Object.entries(cells)){
  if(cell!==undefined&&cell!==id)continue;
  for(const kind of ["road","walk"] as const){
   const [label,ink,h]=material[kind],at=(p:number[]):XYZ=>[p[0]!,h,p[1]!];
   for(const [a,b,c] of faces[kind]??[])s.tri("kondratovo.eastCivicCourtBranches."+id+"."+kind,
    label,ink,at(a!),at(b!),at(c!),[0,1,0]);
  }
 }
 return 0;
}
