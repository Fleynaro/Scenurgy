import type {Survey,XYZ} from "../../../../../construction/observed-model";
import bake from "./generated.json";

type Box=readonly [number,number,number,number];
const cells:Readonly<Record<string,Readonly<Record<string,number[][][]>>>>=bake.cells;
export const krasavinskayaInnerCourtBounds=bake.bounds as unknown as Readonly<Record<string,Box>>;
export const krasavinskayaInnerCourtEvidence={
 pathsM:bake.pathsM,lawnM2:bake.lawnM2,joinsM:bake.joinsM,uncoveredAxisM:bake.uncoveredAxisM,
 noNewAccess:bake.noNewAccess,returnCaps:bake.returnCaps,
};
const up:XYZ=[0,1,0];
const p=(a:number[],y:number):XYZ=>[a[0]!/1000,y,a[1]!/1000];

/** No access rights, layout edits, vehicles or inferred shortcuts: this draws
 * the archive court strips in one place, preserving separately owned homes. */
export function drawKrasavinskayaInnerCourt(d:Survey,cell?:string):number{
 let count=0;
 for(const [,part] of cell?(cells[cell]?[[cell,cells[cell]!] as const]:[]):Object.entries(cells)){
  for(const [tag,faces] of Object.entries(part)){
   const walk=tag.startsWith("walk-"),ink=walk?"footwayLinkPaving":"roadsideTurf",
    kind=walk?"krasavinskayaInnerCourtWalk":"krasavinskayaInnerCourtLawn",y=walk?.029:.018;
   const id="kondratovo.krasavinskaya.innerCourt."+tag;
   for(const a of faces){d.tri(id,kind,ink,p(a[0]!,y),p(a[1]!,y),p(a[2]!,y),up);count++;}
  }
 }
 return count;
}