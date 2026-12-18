import {drawWestConnectorCorner} from "./west-connector-corner";
import {drawWestConnectorVerge} from "./west-connector-verge";
import {drawOchreSlobodskayaHome,ochreSlobodskayaHome} from "./g1580384754-observed";
import {Survey,type XYZ} from "../../../../../construction/observed-model";
import {naberezhnayaWestLinkHouses} from "./houses";
import source from "./source.json";
export {naberezhnayaWestLinkHouses};
export const naberezhnayaWestLinkSource=source;
export const naberezhnayaWestLinkCells=Object.keys(source.bounds);
export const naberezhnayaWestLinkCellBounds:Readonly<Record<string,readonly number[]>>=source.bounds;
const roads:Readonly<Record<string,number[][][]>>=source.triangles;
const local=(id:string)=>naberezhnayaWestLinkHouses[id as keyof typeof naberezhnayaWestLinkHouses];
const pt=(p:number[]):XYZ=>[p[0]!/1000,.025,p[1]!/1000];
/** Join the two published junction skins along the existing source street.
 * Repaired visual continuity is not an assertion of traffic/access permission. */
export function drawNaberezhnayaWestLink(s:Survey,activeGameCell?:string,overview=false,showArchiveBuildings=true){
 let groups=0,sourceHeights=0,footprints=0,roadTriangles=0;
 for(const item of source.owners){
  if(activeGameCell&&item.cell!==activeGameCell)continue;
  const reviewed=!overview&&item.id===ochreSlobodskayaHome.sourceGroup;
  if(!showArchiveBuildings&&!reviewed)continue;
  const h=local(item.id),r=reviewed?drawOchreSlobodskayaHome(s):overview?h.placeOverview(s):h.placeBase(s);
  groups++;sourceHeights+=r.sourceHeights;footprints+=r.footprintsOnly;
 }
 for(const [cell,tris] of Object.entries(roads)){
  if(activeGameCell&&cell!==activeGameCell)continue;
  for(const [a,b,c] of tris){
   s.tri("naberezhnayaWestLink.12000278."+cell,"continuingPublicRoad","roadWingTarmac",pt(a!),pt(b!),pt(c!),[0,1,0]);
   roadTriangles++;
  }
 }
 drawWestConnectorVerge(s,activeGameCell,overview);
 drawWestConnectorCorner(s,activeGameCell,overview);
 return {groups,sourceHeights,footprints,roadTriangles};
}
