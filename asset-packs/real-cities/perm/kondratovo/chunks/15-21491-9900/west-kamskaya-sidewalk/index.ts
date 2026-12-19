import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import houseFront from "./house-front.generated.json";
import data from "./sidewalk.generated.json";

type Box=readonly [number,number,number,number];
type Triangle=readonly [XZ,XZ,XZ];
type Layer=Readonly<{id:string;kind:"walk"|"lawn";triangles:readonly Triangle[]}>;
const receipts=[data,houseFront];
const perCell=new Map<string,(Layer & {section:string})[]>();
const bounds:Record<string,Box>={};
for(const [i,p] of receipts.entries()){
 for(const [cell,f] of Object.entries(p.cells as unknown as Readonly<Record<string,readonly Layer[]>>)){
  const old=perCell.get(cell)??[];
  perCell.set(cell,[...old,...f.map(layer=>({...layer,section:i?".house-front":""}))]);
 }
 for(const [cell,[x,z,X,Z]] of Object.entries(p.bounds as unknown as Readonly<Record<string,Box>>)){
  const a=bounds[cell];
  bounds[cell]=a?[Math.min(a[0],x),Math.min(a[1],z),Math.max(a[2],X),Math.max(a[3],Z)]:[x,z,X,Z];
 }
}
export const kamskayaSidewalkEvidence=data;
export const kamskayaHouseFrontEvidence=houseFront;
export const kamskayaSidewalkBounds:Readonly<Record<string,Box>>=Object.freeze(bounds);

/** Draw the observed public sidewalk, flush with the previous zebra approach
 * and interrupted by the existing Kirova asphalt at its true intersection. */
export function drawKamskayaSidewalk(d:Survey,cell?:string):number{
 let n=0;
 for(const [owner,fs] of perCell){
  if(cell!==undefined&&owner!==cell)continue;
  for(const f of fs){
   const walk=f.kind==="walk",v=([x,z]:XZ):XYZ=>[x,walk?.029:.018,z];
   for(const [a,b,c] of f.triangles){
    d.tri("kondratovo.kamskaya.observed-sidewalk"+f.section+"."+f.id+"."+owner,walk?"signedWesternKamskayaSidewalk":"signedWesternKamskayaLawn",walk?"footwayLinkPaving":"roadsideTurf",v(a),v(b),v(c),[0,1,0]);
    n++;
   }
  }
 }
 return n;
}