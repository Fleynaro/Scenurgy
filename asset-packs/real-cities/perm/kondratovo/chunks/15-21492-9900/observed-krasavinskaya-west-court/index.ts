import type {Survey,XYZ} from "../../../../../construction/observed-model";
import data from "./generated.json";
type Box=readonly [number,number,number,number];
const cells:Readonly<Record<string,Readonly<Record<string,number[][][]>>>>=data.cells;
export const krasavinskayaWestCourtBounds=data.bounds as unknown as Readonly<Record<string,Box>>;
export const krasavinskayaWestCourtEvidence={
 joinsM:data.joinsM,roadLengthM:data.roadLengthM,pathsM:data.pathsM,vergesM2:data.vergesM2,roadAreaM2:data.roadAreaM2,archiveSeamMaxM:data.archiveSeamMaxM,
};
const up:XYZ=[0,1,0];
const p=(a:number[],y:number):XYZ=>[a[0]!/1000,y,a[1]!/1000];

/** Bake-once 96m street surfaces. One immutable owner per streamed cell;
 * material is physical, not a projected MapToGame image. Far keeps these
 * small ground strips, so the exact junction does not pop out at distance. */
export function drawKrasavinskayaWestCourt(d:Survey,cell?:string):number{
 let count=0;
 for(const [,part] of cell?(cells[cell]?[[cell,cells[cell]!] as const]:[]):Object.entries(cells)){
  for(const [tag,triangles] of Object.entries(part)){
   const r=tag.startsWith("road"),w=tag.startsWith("walk");
   const id="kondratovo.krasavinskaya.westcourtyard."+tag,
     y=r?.027:w?.029:.018,ink=r?"roadWingTarmac":w?"footwayLinkPaving":"roadsideTurf",
     kind=r?"krasavinskayaWestAccessRoad":w?"krasavinskayaWestApproach":"krasavinskayaWestSurveyTurf";
   for(const a of triangles){d.tri(id,kind,ink,p(a[0]!,y),p(a[1]!,y),p(a[2]!,y),up);count++;}
  }
 }
 return count;
}
