import {Survey,type XYZ} from "../../../../../construction/observed-model";
import {northNaberezhnayaHouses as archiveHouses} from "./houses";
import {naberezhnaya902,placeNaberezhnaya902} from "./review-1580377784";
import source from "./source.json";
export const northNaberezhnayaHouses={...archiveHouses,"1580377784":naberezhnaya902};
export const northNaberezhnayaSource=source;
export const northNaberezhnayaCells=Object.keys(source.bounds);
export const northNaberezhnayaCellBounds:Readonly<Record<string,readonly number[]>>=source.bounds;
const roads:Readonly<Record<string,number[][][]>>=source.triangles;
const local=(id:string)=>northNaberezhnayaHouses[id as keyof typeof northNaberezhnayaHouses];
const pt=(p:number[]):XYZ=>[p[0]!/1000,.025,p[1]!/1000];

/** Exact source owner roofs/footprint references and correctly joined local
 * street centerlines. Only the single explicitly reviewed owner uses exterior evidence. */
export function drawNorthNaberezhnaya(s:Survey,activeGameCell?:string,overview=false,showArchiveBuildings=true){
 let groups=0,sourceHeights=0,footprints=0,roadTriangles=0;
 for(const item of source.owners){
  if(activeGameCell&&item.cell!==activeGameCell)continue;
  const reviewed=item.id==="1580377784";
  if(!reviewed&&!showArchiveBuildings)continue;
  const h=local(item.id);
  const r=reviewed?placeNaberezhnaya902(s,overview,showArchiveBuildings):overview?h.placeOverview(s):h.placeBase(s);
  groups++;sourceHeights+=r.sourceHeights;footprints+=r.footprintsOnly;
 }
 for(const [cell,tris] of Object.entries(roads)){
  if(activeGameCell&&cell!==activeGameCell)continue;
  for(const [a,b,c] of tris){
   s.tri("northNaberezhnaya.11976381-11207563-15358605."+cell,"continuingPublicRoad","roadWingTarmac",pt(a!),pt(b!),pt(c!),[0,1,0]);
   roadTriangles++;
  }
 }
 return {groups,sourceHeights,footprints,roadTriangles};
}
