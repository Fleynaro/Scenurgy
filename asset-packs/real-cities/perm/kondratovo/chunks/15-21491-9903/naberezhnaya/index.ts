import {Survey,type XYZ} from "../../../../../construction/observed-model";
import {naberezhnayaHouses} from "./houses";
import source from "./source.json";
export {naberezhnayaHouses};
export const naberezhnayaSource=source;
export const naberezhnayaCells=Object.keys(source.bounds);
export const naberezhnayaCellBounds:Readonly<Record<string,readonly number[]>>=source.bounds;
const roads:Readonly<Record<string,number[][][]>>=source.triangles;
const local=(id:string)=>naberezhnayaHouses[id as keyof typeof naberezhnayaHouses];
const pt=(p:number[]):XYZ=>[p[0]!/1000,.025,p[1]!/1000];

/** Exact source owner footprints and measured archive heights. No façade is
 * claimed photo-reviewed. The shared first-pass surface treatment is only a
 * schematic appearance; cap-only overview and reviewed-only filtering still work. */
export function drawNaberezhnaya(s:Survey,activeGameCell?:string,overview=false,showArchiveBuildings=true){
 let groups=0,sourceHeights=0,footprints=0,roadTriangles=0;
 if(showArchiveBuildings)for(const item of source.owners){
  if(activeGameCell&&item.cell!==activeGameCell)continue;
  const h=local(item.id);
  const r=overview?h.placeOverview(s):h.placeBase(s);
  groups++;sourceHeights+=r.sourceHeights;footprints+=r.footprintsOnly;
 }
 for(const [cell,tris] of Object.entries(roads)){
  if(activeGameCell&&cell!==activeGameCell)continue;
  for(const [a,b,c] of tris){
   s.tri("naberezhnaya.11976381."+cell,"continuingPublicRoad","roadWingTarmac",pt(a!),pt(b!),pt(c!),[0,1,0]);
   roadTriangles++;
  }
 }
 return {groups,sourceHeights,footprints,roadTriangles};
}
