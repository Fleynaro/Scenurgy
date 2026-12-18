import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
export {source as nifantovaConnectorEvidence};
type Box=readonly[number,number,number,number];
export const northeastNifantovaCellBounds:Readonly<Record<string,Box>>=Object.freeze(
 Object.fromEntries(Object.entries(source.cellBounds).map(([id,b])=>[id,[b[0]!,b[1]!,b[2]!,b[3]!] as Box])),
);
const up:XYZ=[0,1,0];
const xyz=(p:readonly number[]):XYZ=>[p[0]!,0.035,p[1]!];
const batches:Readonly<Record<string,readonly number[][][]>>=source.cells;
/** Surface only. The retained archive centreline describes how this graph
 * connects; this Models package creates no new simulation routing behavior. */
export function drawNortheastNifantovaConnector(d:Survey,cell?:string):number{
 let count=0;
 for(const id of cell===undefined?Object.keys(batches):[cell]){
  for(const t of batches[id]??[]){
   d.tri("kondratovo.nifantova.7678982."+id,"sourceStreet","roadWingTarmac",
     xyz(t[0]!),xyz(t[1]!),xyz(t[2]!),up);
   count++;
  }
 }
 return count;
}
