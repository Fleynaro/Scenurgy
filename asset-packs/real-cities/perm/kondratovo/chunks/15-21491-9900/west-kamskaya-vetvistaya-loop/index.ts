import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import data from "./link.generated.json";

type Box=readonly [number,number,number,number];
type Triangle=readonly [XZ,XZ,XZ];
const cells=data.cells as unknown as Readonly<Record<string,readonly Triangle[]>>;
export const vetvistayaPublicLoopEvidence=data;
export const vetvistayaPublicLoopBounds=data.bounds as unknown as Readonly<Record<string,Box>>;

/** These public side streets use a plain aggregate track; only the two street
 * mouths were visible, not the finish across the whole archivable route. */
export function drawVetvistayaPublicLoop(d:Survey,cell?:string):number{
 let n=0;
 const v=([x,z]:XZ):XYZ=>[x,.027,z];
 for(const [owner,ts] of Object.entries(cells)){
  if(cell!==undefined&&owner!==cell)continue;
  for(const [a,b,c] of ts){
   d.tri("kondratovo.vetvistaya-yagodnaya.public-loop."+owner,"signedWesternKamskayaSideStreet","vergeDirtTread",v(a),v(b),v(c),[0,1,0]);
   n++;
  }
 }
 return n;
}
