import {Survey,type XYZ} from "../../../../../construction/observed-model";
import {sportivnayaNikolskayaHouses} from "./houses";
import source from "./source.json";
import {placeSlobodyNikolskayaCorner} from "./slobody-corner-fronts";
export {sportivnayaNikolskayaHouses};
export const sportivnayaNikolskayaSource=source,sportivnayaNikolskayaCells=Object.keys(source.bounds);
export const sportivnayaNikolskayaCellBounds:Readonly<Record<string,readonly number[]>>=source.bounds;
const roads:Readonly<Record<string,number[][][]>>=source.triangles;
const localHouse=(id:string)=>sportivnayaNikolskayaHouses[id as keyof typeof sportivnayaNikolskayaHouses];
const pt=(p:number[]):XYZ=>[p[0]!/1000,.025,p[1]!/1000];

/** One archived owner per building group. Normal gallery cells retain walls
 * even at Far LOD; a standalone overview only emits the original caps.
 * The reviewed-buildings filter never affects public road triangles. */
export function drawSportivnayaNikolskaya(s:Survey,activeGameCell?:string,overview=false,showArchiveBuildings=true,showObservedCorners=true){
 let groups=0,sourceHeights=0,footprints=0,roadTriangles=0;
 if(showArchiveBuildings)for(const item of source.owners){
  if(activeGameCell&&item.cell!==activeGameCell)continue;
  const house=localHouse(item.id);
  const r=overview?house.placeOverview(s):showObservedCorners?placeSlobodyNikolskayaCorner(s,item.id,house):house.placeBase(s);
  groups++;sourceHeights+=r.sourceHeights;footprints+=r.footprintsOnly;
 }
 for(const [cell,tris] of Object.entries(roads)){
  if(activeGameCell&&cell!==activeGameCell)continue;
  for(const [a,b,c] of tris){
   s.tri("sportivnayaNikolskaya.16017385-16164372-20325004."+cell,"continuingPublicRoad","roadWingTarmac",pt(a!),pt(b!),pt(c!),[0,1,0]);
   roadTriangles++;
  }
 }
 return {groups,sourceHeights,footprints,roadTriangles};
}
