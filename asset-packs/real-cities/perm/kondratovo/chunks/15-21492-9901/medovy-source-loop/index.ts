import type {Survey,XYZ,Ink} from "../../../../../construction/observed-model";
import data from "./ground.generated.json";
type Box=readonly [number,number,number,number];
const boxes:Record<string,Box>={};
const cells=data.cells as Readonly<Record<string,Readonly<Record<string,number[][][]>>>>;
for(const [id,p] of Object.entries(cells))for(const tri of Object.values(p).flat())for(const [x,z] of tri){
 const b=boxes[id];boxes[id]=b?[Math.min(b[0],x!),Math.min(b[1],z!),Math.max(b[2],x!),Math.max(b[3],z!)]:[x!,z!,x!,z!];
}
export const medovySourceLoopBounds=Object.freeze(boxes);
export const medovySourceLoopEvidence={roads:data.roads,walk:data.walk,streetJoins:data.streetJoins,localSurfaces:data.localSurfaces,
 meters:data.areaM2,witnesses:data.witnesses};
/** Road chain and parked-area footprint belong to the ground layer, not a
 * second building owner's model. Use the same exact pavement in overview. */
export function drawMedovySourceLoop(s:Survey,id?:string):number{
 let n=0;
 const styles:Record<string,readonly [Ink,number]>={access:["roadWingTarmac",.024],walk:["footwayLinkPaving",.041],
  pavedLot:["pavement",.023],mappedLawn:["roadsideTurf",.018]};
 for(const [cell,p] of Object.entries(cells)){
  if(id!==undefined&&cell!==id)continue;
  for(const [k,tris] of Object.entries(p)){
   const [finish,y]=styles[k]!;
   for(const [a,b,c] of tris){
    const at=(p:number[]):XYZ=>[p[0]!,y,p[1]!];
    s.tri("kondratovo.medovySourceLoop."+k+"."+cell,k,finish,at(a!),at(b!),at(c!),[0,1,0]);
    n++;
   }
  }
 }
 return n;
}
