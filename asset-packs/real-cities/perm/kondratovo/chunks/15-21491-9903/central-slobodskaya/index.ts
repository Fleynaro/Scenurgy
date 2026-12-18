import {Survey,type XYZ} from "../../../../../construction/observed-model";
import {centralSlobodskayaHouses} from "./houses";
import source from "./source.json";
import {drawSvetlayaCornerApproach,placeSvetlayaCornerFront} from "./svetlaya-corner-front";
import {drawSlobodskayaTimberFence,placeSlobodskayaTimberAnnex} from "./slobodskaya-timber-yard";
import {drawGardenEntryApron,placeGardenEntryFacade} from "./garden-entry-front";
import {placeSlobodskayaOutbuilding} from "./slobodskaya-outbuildings";
import {placeNorthCentralWing} from "./north-central-wing";
import {drawNorthGarageApron,placeNorthCentralGarage} from "./north-central-garages";
import {placeReviewedCentralPublicFront} from "./reviewed-street-front";
export {centralSlobodskayaHouses};
export const centralSlobodskayaSource=source,centralSlobodskayaCells=Object.keys(source.bounds);
export const centralSlobodskayaCellBounds:Readonly<Record<string,readonly number[]>>=source.bounds;
const roads:Readonly<Record<string,number[][][]>>=source.triangles;
const localHouse=(id:string)=>centralSlobodskayaHouses[id as keyof typeof centralSlobodskayaHouses];
const pt=(p:number[]):XYZ=>[p[0]!/1000,.025,p[1]!/1000];

/** One archived owner per building group. Normal gallery cells retain walls
 * even at Far LOD; a standalone overview only emits the original caps.
 * The reviewed-buildings filter never affects public road triangles. */
export function drawCentralSlobodskaya(s:Survey,activeGameCell?:string,overview=false,showArchiveBuildings=true,showReviewedPublicFronts=true){
 let groups=0,sourceHeights=0,footprints=0,roadTriangles=0;
 if(showArchiveBuildings)for(const item of source.owners){
  if(activeGameCell&&item.cell!==activeGameCell)continue;
  const house=localHouse(item.id);
  const r=overview?house.placeOverview(s):showReviewedPublicFronts?(placeSvetlayaCornerFront(s,item.id,house)??placeSlobodskayaTimberAnnex(s,item.id,house)??placeGardenEntryFacade(s,item.id,house)??placeSlobodskayaOutbuilding(s,item.id,house)??placeNorthCentralWing(s,item.id,house)??placeNorthCentralGarage(s,item.id,house)??placeReviewedCentralPublicFront(s,item.id,house)):house.placeBase(s);
  groups++;sourceHeights+=r.sourceHeights;footprints+=r.footprintsOnly;
 }
 for(const [cell,tris] of Object.entries(roads)){
  if(activeGameCell&&cell!==activeGameCell)continue;
  for(const [a,b,c] of tris){
   s.tri("centralSlobodskaya.3495707-16017385."+cell,"continuingPublicRoad","roadWingTarmac",pt(a!),pt(b!),pt(c!),[0,1,0]);
   roadTriangles++;
  }
 }
 if(showArchiveBuildings&&showReviewedPublicFronts){
  drawSvetlayaCornerApproach(s,activeGameCell,overview);
  drawSlobodskayaTimberFence(s,activeGameCell,overview);
  drawGardenEntryApron(s,activeGameCell,overview);
  drawNorthGarageApron(s,activeGameCell,overview);
 }
 return {groups,sourceHeights,footprints,roadTriangles};
}
