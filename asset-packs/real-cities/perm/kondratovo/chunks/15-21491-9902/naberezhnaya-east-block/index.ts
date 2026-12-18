import {Survey,type XYZ} from "../../../../../construction/observed-model";
import {naberezhnayaEastBlockHouses} from "./houses";
import source from "./source.json";

export {naberezhnayaEastBlockHouses};
export const naberezhnayaEastBlockSource=source;
export const naberezhnayaEastBlockCells=Object.keys(source.bounds);
export const naberezhnayaEastBlockCellBounds:Readonly<Record<string,readonly number[]>>=source.bounds;

const roads:Readonly<Record<string,number[][][]>>=source.triangles;
const local=(id:string)=>naberezhnayaEastBlockHouses[id as keyof typeof naberezhnayaEastBlockHouses];
const pt=(p:number[]):XYZ=>[p[0]!/1000,.025,p[1]!/1000];

/** Original local street and separately owned archive volumes in one eastern block.
 * Keep the road even if the viewer is set to show only reviewed buildings. */
export function drawNaberezhnayaEastBlock(s:Survey,activeGameCell?:string,overview=false,showArchiveBuildings=true){
 let groups=0,sourceHeights=0,footprints=0,roadTriangles=0;
 if(showArchiveBuildings)for(const item of source.owners){
  if(activeGameCell&&item.cell!==activeGameCell)continue;
  const h=local(item.id),r=overview?h.placeOverview(s):h.placeBase(s);
  groups++;sourceHeights+=r.sourceHeights;footprints+=r.footprintsOnly;
 }
 for(const [cell,tris] of Object.entries(roads)){
  if(activeGameCell&&cell!==activeGameCell)continue;
  for(const [a,b,c] of tris){
   s.tri("naberezhnayaEastBlock.2563726."+cell,"continuingPublicRoad","roadWingTarmac",pt(a!),pt(b!),pt(c!),[0,1,0]);
   roadTriangles++;
  }
 }
 return {groups,sourceHeights,footprints,roadTriangles};
}