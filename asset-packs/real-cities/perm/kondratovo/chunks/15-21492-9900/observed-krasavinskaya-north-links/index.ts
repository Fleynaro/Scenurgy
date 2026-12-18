import type {Survey,XYZ} from "../../../../../construction/observed-model";
import data from "./generated.json";

type Box=readonly [number,number,number,number];
const cells:Readonly<Record<string,Readonly<Record<string,number[][][]>>>>=data.cells;
export const krasavinskayaNorthLinksBounds=data.bounds as unknown as Readonly<Record<string,Box>>;
export const krasavinskayaNorthLinksEvidence={
 joinsM:data.joinsM,roadM:data.roadM,pathM:data.pathM,vegM2:data.lawnM2,
 parkMouthReused:data.parkMouthReused,uncoveredAxisM:data.uncoveredAxisM,archiveGapM:data.archiveGapM,
};
const up:XYZ=[0,1,0];
const p=(a:number[],y:number):XYZ=>[a[0]!/1000,y,a[1]!/1000];

/** Render archive-class street ribbons and surveyed verge surfaces from their
 * exact machine-cell polygons; outdoor walking links never become drive lanes. */
export function drawKrasavinskayaNorthLinks(d:Survey,cell?:string):number{
 let count=0;
 for(const [,part] of cell?(cells[cell]?[[cell,cells[cell]!] as const]:[]):Object.entries(cells)){
  for(const [tag,faces] of Object.entries(part)){
   const r=tag.startsWith("road"),w=tag.startsWith("walk"),worn=r&&tag!=="road-15275246",
     ink=worn?"vergeDirtTread":r?"roadWingTarmac":w?"footwayLinkPaving":"roadsideTurf",
     kind=r?"krasavinskayaNorthLinkDrive":w?"krasavinskayaNorthLinkWalk":"krasavinskayaNorthLinkVerge",
     y=r?.027:w?.029:.018;
   const id="kondratovo.krasavinskaya.northLink."+tag;
   for(const a of faces){d.tri(id,kind,ink,p(a[0]!,y),p(a[1]!,y),p(a[2]!,y),up);count++;}
  }
 }
 return count;
}
