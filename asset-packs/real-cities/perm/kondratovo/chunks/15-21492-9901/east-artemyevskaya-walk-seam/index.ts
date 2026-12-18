import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./grounds.generated.json";

type Bounds = readonly [west:number,south:number,east:number,north:number];
const cells = baked.cells as Readonly<Record<string, number[][][]>>;
const bounds:Record<string,Bounds> = {};
for(const [id,tris] of Object.entries(cells)){
 const x=tris.flat().map(p=>p[0]!),z=tris.flat().map(p=>p[1]!);
 bounds[id]=[Math.min(...x),Math.min(...z),Math.max(...x),Math.max(...z)];
}
export const eastArtemyevskayaWalkSeamBounds=Object.freeze(bounds);
export const eastArtemyevskayaWalkSeamEvidence={
 source,axes:baked.axes,contacts:baked.contacts,lengthM:baked.lengthM,pavingM2:baked.pavingM2,
};

/** Draw only the archived public approaches, clipped to previously rendered
 * pavement and the documented 27 m building footprint. */
export function drawEastArtemyevskayaWalkSeam(s:Survey,cell?:string,_buildings=true,_detail=true):0{
 const at=(p:number[]):XYZ=>[p[0]!, .051, p[1]!];
 for(const [id,faces] of Object.entries(cells)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [a,b,c] of faces)s.tri("kondratovo.eastArtemyevskayaWalkSeam."+id,
   "archiveArtemyevskayaLink","footwayLinkPaving",at(a!),at(b!),at(c!),[0,1,0]);
 }
 return 0;
}
