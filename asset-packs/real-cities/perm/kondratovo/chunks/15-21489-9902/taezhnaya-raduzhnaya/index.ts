import {Survey,type XYZ} from "../../../../../construction/observed-model";
import {taezhnayaRaduzhnayaHouses} from "./houses";
import source from "./source.json";
export {taezhnayaRaduzhnayaHouses};
export const taezhnayaRaduzhnayaSource=source,taezhnayaRaduzhnayaCells=Object.keys(source.bounds);
export const taezhnayaRaduzhnayaCellBounds:Readonly<Record<string,readonly number[]>>=source.bounds;
const roads:Readonly<Record<string,number[][][]>>=source.triangles;
const localHouse=(id:string)=>taezhnayaRaduzhnayaHouses[id as keyof typeof taezhnayaRaduzhnayaHouses];
const pt=(p:number[]):XYZ=>[p[0]!/1000,.025,p[1]!/1000];

/** Exact source positions in the shared ENU datum; no facades or inferred source heights.
 * The road surface is cut at game-cell edges; each entire house has one owner cell. */
export function drawTaezhnayaRaduzhnaya(s:Survey,activeGameCell?:string,overview=false,showArchiveShells=true){
 let groups=0,sourceHeights=0,footprints=0,roadTriangles=0;
 if(showArchiveShells)for(const item of source.owners){
  if(activeGameCell&&item.cell!==activeGameCell)continue;
  const owner=localHouse(item.id); const r=overview?owner.placeOverview(s):owner.place(s,"archive");
  groups++;sourceHeights+=r.sourceHeights;footprints+=r.footprintsOnly;
 }
 for(const [cell,tris] of Object.entries(roads)){
  if(activeGameCell&&cell!==activeGameCell)continue;
  for(const [a,b,c] of tris){
   s.tri("taezhnayaRaduzhnaya.11852078."+cell,"continuingPublicRoad","roadWingTarmac",pt(a!),pt(b!),pt(c!),[0,1,0]);
   roadTriangles++;
  }
 }
 return {groups,sourceHeights,footprints,roadTriangles};
}
