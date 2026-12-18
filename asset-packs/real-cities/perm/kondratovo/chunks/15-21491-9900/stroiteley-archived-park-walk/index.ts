import type {Survey,XZ} from "../../../../../construction/observed-model";
import data from "./walk.generated.json";
type Box=readonly [number,number,number,number];
type Tri=readonly [XZ,XZ,XZ];
const cells=data.cells as unknown as Readonly<Record<string,readonly Tri[]>>;
export const archivedStroiteleyParkWalkEvidence=data;
export const archivedStroiteleyParkWalkBounds=data.bounds as unknown as Readonly<Record<string,Box>>;
/** Park footway between two original page fragments. No drive-lane topology or
 * speculative northern continuation is emitted, and 1147176 remains the same. */
export function drawArchivedStroiteleyParkWalk(d:Survey,cell?:string):number{
 let n=0;
 for(const [id,tris] of Object.entries(cells)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [a,b,c] of tris){
   d.tri("kondratovo.stroiteley.archived-park-walk.858376."+id,"signedParkFootpath","footwayLinkPaving",[a[0],.029,a[1]],[b[0],.029,b[1]],[c[0],.029,c[1]],[0,1,0]);
   n++;
  }
 }
 return n;
}
