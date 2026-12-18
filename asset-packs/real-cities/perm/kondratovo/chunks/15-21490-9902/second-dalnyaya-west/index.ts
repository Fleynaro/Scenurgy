import {Survey,type XYZ} from "../../../../../construction/observed-model";
import {secondDalnyayaHouses} from "./houses";
import source from "./source.json";
export {secondDalnyayaHouses};
export const secondDalnyayaSource=source,secondDalnyayaCells=Object.keys(source.bounds);
export const secondDalnyayaCellBounds:Readonly<Record<string,readonly number[]>>=source.bounds;
const roads:Readonly<Record<string,number[][][]>>=source.triangles;
const localHouse=(id:string)=>secondDalnyayaHouses[id as keyof typeof secondDalnyayaHouses];
const pt=(p:number[]):XYZ=>[p[0]!/1000,.025,p[1]!/1000];
/** All three LODs retain the source silhouettes. The ordinary cells use approximate details; overview uses caps.
 * Geometry is in the existing east/up/north frame, exactly as with the historic Model.
 * A complete house belongs to one game cell. Road patches are cut on game boundaries. */
export function drawSecondDalnyayaWest(s:Survey,activeGameCell?:string,overview=false,showArchiveShells=true){
 let groups=0,sourceHeights=0,footprints=0,roadTriangles=0;
 if(showArchiveShells)for(const item of source.owners){if(activeGameCell&&item.cell!==activeGameCell)continue;
  const owner=localHouse(item.id); const r=overview?owner.placeOverview(s):owner.placeBase(s);groups++;sourceHeights+=r.sourceHeights;footprints+=r.footprintsOnly;
 }
 for(const [cell,tris] of Object.entries(roads)){
  if(activeGameCell&&cell!==activeGameCell)continue;
  for(const [a,b,c] of tris){s.tri("secondDalnyayaWest.12000272."+cell,"continuingPublicRoad","roadWingTarmac",pt(a!),pt(b!),pt(c!),[0,1,0]);roadTriangles++;}
 }
 return {groups,sourceHeights,footprints,roadTriangles};
}
