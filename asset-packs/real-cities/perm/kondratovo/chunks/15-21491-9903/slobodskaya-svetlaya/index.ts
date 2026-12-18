import {Survey,type XYZ} from "../../../../../construction/observed-model";
import {slobodskayaSvetlayaHouses} from "./houses";
import source from "./source.json";
import {placeLowerSlobodskayaFront} from "./lower-street-front";
export {slobodskayaSvetlayaHouses};
export const slobodskayaSvetlayaSource=source,slobodskayaSvetlayaCells=Object.keys(source.bounds);
export const slobodskayaSvetlayaCellBounds:Readonly<Record<string,readonly number[]>>=source.bounds;
const roads:Readonly<Record<string,number[][][]>>=source.triangles;
const localHouse=(id:string)=>slobodskayaSvetlayaHouses[id as keyof typeof slobodskayaSvetlayaHouses];
const pt=(p:number[]):XYZ=>[p[0]!/1000,.025,p[1]!/1000];

/** One archived owner per building group. Normal gallery cells retain walls
 * even at Far LOD; a standalone overview only emits the original caps.
 * The reviewed-buildings filter never affects public road triangles. */
export function drawSlobodskayaSvetlaya(s:Survey,activeGameCell?:string,overview=false,showArchiveBuildings=true,showObservedFronts=true){
 let groups=0,sourceHeights=0,footprints=0,roadTriangles=0;
 if(showArchiveBuildings)for(const item of source.owners){
  if(activeGameCell&&item.cell!==activeGameCell)continue;
  const house=localHouse(item.id);
  const r=overview?house.placeOverview(s):showObservedFronts?placeLowerSlobodskayaFront(s,item.id,house):house.placeBase(s);
  groups++;sourceHeights+=r.sourceHeights;footprints+=r.footprintsOnly;
 }
 for(const [cell,tris] of Object.entries(roads)){
  if(activeGameCell&&cell!==activeGameCell)continue;
  for(const [a,b,c] of tris){
   s.tri("slobodskayaSvetlaya.16017385-12000279."+cell,"continuingPublicRoad","roadWingTarmac",pt(a!),pt(b!),pt(c!),[0,1,0]);
   roadTriangles++;
  }
 }
 return {groups,sourceHeights,footprints,roadTriangles};
}
