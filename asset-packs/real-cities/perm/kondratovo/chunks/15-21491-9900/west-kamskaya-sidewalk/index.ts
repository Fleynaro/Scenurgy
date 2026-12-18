import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import data from "./sidewalk.generated.json";

type Box=readonly [number,number,number,number];
type Triangle=readonly [XZ,XZ,XZ];
type Layer=Readonly<{id:string;kind:"walk"|"lawn";triangles:readonly Triangle[]}>;
const cells=data.cells as unknown as Readonly<Record<string,readonly Layer[]>>;
export const kamskayaSidewalkEvidence=data;
export const kamskayaSidewalkBounds=data.bounds as unknown as Readonly<Record<string,Box>>;

/** The visible sidewalk up to the older forecourt and distinct source turf
 * edges. Reuse the zebra approach's material and level for a flush join. */
export function drawKamskayaSidewalk(d:Survey,cell?:string):number{
 let n=0;
 for(const [owner,fs] of Object.entries(cells)){
  if(cell!==undefined&&owner!==cell)continue;
  for(const f of fs){
   const walk=f.kind==="walk",v=([x,z]:XZ):XYZ=>[x,walk?.029:.018,z];
   for(const [a,b,c] of f.triangles){
    d.tri("kondratovo.kamskaya.observed-sidewalk."+f.id+"."+owner,walk?"signedWesternKamskayaSidewalk":"signedWesternKamskayaLawn",walk?"footwayLinkPaving":"roadsideTurf",v(a),v(b),v(c),[0,1,0]);
    n++;
   }
  }
 }
 return n;
}
