import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
export {source as krasavinskayaNetworkEvidence};
type Box=readonly[number,number,number,number];
export const northeastKrasavinskayaNetworkCellBounds:Readonly<Record<string,Box>>=Object.freeze(
 Object.fromEntries(Object.entries(source.cellBounds).map(([id,b])=>[id,[b[0]!,b[1]!,b[2]!,b[3]!] as Box])),
);
type Kind="drive"|"walk";
const up:XYZ=[0,1,0];
const batches:Readonly<Record<string,Readonly<Record<Kind,readonly number[][][]>>>>=source.cells;
function xyz(p:readonly number[],kind:Kind):XYZ{return [p[0]!,kind==="drive"?.0301:.032,p[1]!];}
/** Fill only the internal holes between already imported geometries. This is
 * a surface pass and does not create access rights, route rules or new nodes. */
export function drawNortheastKrasavinskayaNetworkGaps(d:Survey,cell?:string):number{
 let count=0;
 for(const id of cell===undefined?Object.keys(batches):[cell]){
  const batch=batches[id];if(!batch)continue;
  for(const kind of ["drive","walk"] as const)for(const t of batch[kind]){
   d.tri("kondratovo.krasavinskaya.gaps."+kind+"."+id,"sourceNetworkLink",
     kind==="drive"?"roadWingTarmac":"footwayLinkPaving",xyz(t[0]!,kind),xyz(t[1]!,kind),xyz(t[2]!,kind),up);
   count++;
  }
 }
 return count;
}
