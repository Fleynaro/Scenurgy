import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import data from "./loop.generated.json";

type Box=readonly [number,number,number,number];
type Part=readonly [XZ,XZ,XZ];
type Tile=Readonly<Record<"road"|"gravel",readonly Part[]>>;
const cells=data.cells as unknown as Readonly<Record<string,Tile>>;
export const westDetstvaLoopEvidence=data;
export const westDetstvaLoopBounds=data.bounds as unknown as Readonly<Record<string,Box>>;
/** Public, source-signed branch west of the existing Detstva and
 * Vodoprovodnaya bounds. The unresolved 0.1085 m centerline offset is
 * preserved; the real-width carriageway still joins as one surface. */
export function drawWestDetstvaLoop(d:Survey,cell?:string):number{
 let n=0;
 const v=(p:XZ):XYZ=>[p[0],.027,p[1]];
 for(const [owner,t] of Object.entries(cells)){
  if(cell!==undefined&&cell!==owner)continue;
  for(const kind of ["road","gravel"] as const)for(const [a,b,c] of t[kind]){
   const gravel=kind==="gravel";
   d.tri("kondratovo.detstva.west-loop."+owner+"."+kind,gravel?"observedWestDetstvaGravel":"signedWestDetstvaCarriageway",gravel?"vergeDirtTread":"roadWingTarmac",v(a),v(b),v(c),[0,1,0]);
   n++;
  }
 }
 return n;
}
