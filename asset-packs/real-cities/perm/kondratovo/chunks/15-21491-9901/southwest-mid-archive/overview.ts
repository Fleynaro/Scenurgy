import type {Survey,XYZ} from "../../../../../construction/observed-model";
import layout from "./overview.generated.json";

/** Small district preview: use the same archive vertices and cap triangles
 * as the detailed buildings, but allocate no walls, door details or card objects.
 * Omit already streamed cells to avoid drawing two coincident top faces. */
export function drawSouthwestMidOverview(s:Survey,omitCells:ReadonlySet<string>=new Set()){
 let count=0;
 for(const {cell,owners} of layout){
  if(omitCells.has(cell))continue;
  for(const {id,roofs} of owners){
   count++;
   for(const {part,h,coords,indices,j} of roofs){
    const tag="archiveSouthwestMid."+id+"."+part+"."+j+(h===null?".plan":".roof");
    const at=(i:number):XYZ=>[coords[i*2]!/100,h??.013,coords[i*2+1]!/100];
    for(let i=0;i<indices.length;i+=3)s.tri(tag,h===null?"archiveFootprint":"archiveRoof",h===null?"stone":"roof",at(indices[i]!),at(indices[i+1]!),at(indices[i+2]!),[0,1,0]);
   }
  }
 }
 return count;
}
