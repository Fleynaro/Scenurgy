import type {Survey,XYZ} from "../../../../../construction/observed-model";
import data from "./generated.json";

type Box=readonly [number,number,number,number];
const cells:Readonly<Record<string,Readonly<Record<string,number[][][]>>>>=data.cells;
export const krasavinskayaWalkLawnBounds=data.bounds as unknown as Readonly<Record<string,Box>>;
export const krasavinskayaWalkLawnEvidence={
 stripM:data.stripM,lawnM2:data.lawnM2,nativeReceiverGapM:data.nativeReceiverGapM,
 axisClipDiscrepancyM:data.axisClipDiscrepancyM,southGapM:data.southGapM,
 noNewAccess:data.noNewAccess,uncoveredAxisM:data.uncoveredAxisM,sourceCap:data.sourceCap,receiver:data.receiver,
};
const up:XYZ=[0,1,0];
const p=(a:number[],y:number):XYZ=>[a[0]!/1000,y,a[1]!/1000];

/** One signed pedestrian connection at the existing native .032m pavement
 * level; the lawns have independent material and cannot be drive lanes. */
export function drawKrasavinskayaWalkLawn(d:Survey,cell?:string):number{
 let count=0;
 for(const [,part] of cell?(cells[cell]?[[cell,cells[cell]!] as const]:[]):Object.entries(cells)){
  for(const [tag,faces] of Object.entries(part)){
   const w=tag==="south-walk",ink=w?"footwayLinkPaving":"roadsideTurf",
    kind=w?"krasavinskayaSourceWalk":"krasavinskayaSourceLawn",y=w?.032:.018;
   const id="kondratovo.krasavinskaya.southwalk."+tag;
   for(const a of faces){d.tri(id,kind,ink,p(a[0]!,y),p(a[1]!,y),p(a[2]!,y),up);count++;}
  }
 }
 return count;
}