import type {Survey,XYZ} from "../../../../../construction/observed-model";
import bake from "./generated.json";

type Box=readonly [number,number,number,number];
const cells:Readonly<Record<string,Readonly<Record<string,number[][][]>>>>=bake.cells;
export const krasavinskayaWestWalkBounds=bake.bounds as unknown as Readonly<Record<string,Box>>;
export const krasavinskayaWestWalkEvidence={
 pathM:bake.pathM,lawnM2:bake.lawnM2,joins:bake.joins,uncoveredAxisM:bake.uncoveredAxisM,noNewAccess:bake.noNewAccess,
};
const up:XYZ=[0,1,0];
const p=(a:number[],y:number):XYZ=>[a[0]!/1000,y,a[1]!/1000];

/** Three signed short paths join long existing parallel walks. They are
 * footpaths between lawn strips, not marked crossings on a vehicle road. */
export function drawKrasavinskayaWestWalks(d:Survey,cell?:string):number{
 let count=0;
 for(const [,part] of cell?(cells[cell]?[[cell,cells[cell]!] as const]:[]):Object.entries(cells)){
  for(const [tag,faces] of Object.entries(part)){
   const walk=tag.startsWith("walk-"),ink=walk?"footwayLinkPaving":"roadsideTurf",
    kind=walk?"krasavinskayaWestCrossLink":"krasavinskayaWestLawn",y=walk?.029:.018;
   const id="kondratovo.krasavinskaya.westCrossLink."+tag;
   for(const a of faces){d.tri(id,kind,ink,p(a[0]!,y),p(a[1]!,y),p(a[2]!,y),up);count++;}
  }
 }
 return count;
}