import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import data from "./link.generated.json";
type Box=readonly [number,number,number,number];
type Triangle=readonly [XZ,XZ,XZ];
const cells=data.cells as unknown as Readonly<Record<string,readonly Triangle[]>>;
export const garazhnayaKamskayaEvidence=data;
export const garazhnayaKamskayaBounds=data.bounds as unknown as Readonly<Record<string,Box>>;

/** Archived public curve, clipped at both exact junctions and cell edges. */
export function drawGarazhnayaKamskaya(d:Survey,cell?:string):number{
 let n=0;
 const v=(p:XZ):XYZ=>[p[0],.027,p[1]];
 for(const [owner,ts] of Object.entries(cells)){
  if(cell!==undefined&&owner!==cell)continue;
  for(const [a,b,c] of ts){
   d.tri("kondratovo.garazhnaya.kamskaya."+owner,"signedWesternPublicCarriageway","roadWingTarmac",v(a),v(b),v(c),[0,1,0]);
   n++;
  }
 }
 return n;
}
