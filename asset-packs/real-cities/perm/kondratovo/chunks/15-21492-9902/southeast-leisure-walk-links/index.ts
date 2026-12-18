import type {Survey,XYZ} from "../../../../../construction/observed-model";
import data from "./grounds.generated.json";
type Bounds=readonly[number,number,number,number];
const boxes:Record<string,Bounds>={};
const cells=data.cells as Readonly<Record<string,number[][][]>>;
for(const [id,tris] of Object.entries(cells)){
 const p=tris.flat(),x=p.map(q=>q[0]!),z=p.map(q=>q[1]!);
 boxes[id]=[Math.min(...x),Math.min(...z),Math.max(...x),Math.max(...z)];
}
export const southeastLeisureWalkLinksBounds=Object.freeze(boxes);
export const southeastLeisureWalkLinksEvidence={axes:data.axes,joins:data.joins,near:data.near,unmodeledStairs:data.unmodeledStairs,
 lengthM:data.lengthM,areaM2:data.areaM2,widthFallbackM:data.widthFallbackM};
export function drawSoutheastLeisureWalkLinks(s:Survey,id?:string,_showBuildings=true,_detail=true):0{
 const at=(p:number[]):XYZ=>[p[0]!, .041,p[1]!];
 for(const [cell,tris] of Object.entries(cells)){
  if(id!==undefined&&cell!==id)continue;
  for(const [a,b,c] of tris)s.tri("kondratovo.southeastLeisureWalkLinks."+cell,
   "archiveLeisureWalkLink","courtyardPaver",at(a!),at(b!),at(c!),[0,1,0]);
 }
 return 0;
}
