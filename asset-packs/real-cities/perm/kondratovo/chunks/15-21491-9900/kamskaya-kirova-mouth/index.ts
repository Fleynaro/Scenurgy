import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import data from "./link.generated.json";

type Box=readonly [number,number,number,number];
type Triangle=readonly [XZ,XZ,XZ];
const cells=data.cells as unknown as Readonly<Record<string,readonly Triangle[]>>;
export const kamskayaKirovaEvidence=data;
export const kamskayaKirovaBounds=data.bounds as unknown as Readonly<Record<string,Box>>;

/** Paved public Kirova approach seen in three views. The small connector
 * is only the archive page seam, not a substitute for an unobserved road. */
export function drawKamskayaKirova(d:Survey,cell?:string):number{
 let n=0;
 const v=([x,z]:XZ):XYZ=>[x,.027,z];
 for(const [owner,ts] of Object.entries(cells)){
  if(cell!==undefined&&owner!==cell)continue;
  for(const [a,b,c] of ts){
   d.tri("kondratovo.kamskaya.kirova-public-mouth."+owner,"signedKirovaPublicRoad","pavement",v(a),v(b),v(c),[0,1,0]);
   n++;
  }
 }
 return n;
}
