import source from "./g1724529380.json";
import geo from "./court.generated.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
import {bronzeBrickLoggia,darkBrickBay,mappedCourtEntry} from "./court-facade-materials";

export const lowerCourtNorthOwner=observedFrontage({...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource,{
 heading:"Кондратово — северный дом с длинными лоджиями",category:"Дома",
 description:"Светлый кирпич выступающих лоджий, более тёмные лестничные простенки и два подъезда во двор.",
 witnesses:["1408437243_648964260_23_1691907791","1408437744_648964047_23_1691907792","1408436837_648964451_23_1691907790"],
 mainInk:"warmBrick",base:"seamConcrete",roof:"roof",partNamespace:"archiveLowerVodoprovodnayaNorth",
 draw(w,mode){
  if(mode==="archive")return;
  if([3,7,11].includes(w.edge))bronzeBrickLoggia(w,"northLoggia",2.887,.052);
  if([1,5,9,13].includes(w.edge))darkBrickBay(w,w.edge===13);
  if([2,4,6,8,10,12].includes(w.edge))w.wall("paleSteppedReturn","paleMasonryReturn","warmBrick",.007,w.length-.006,.55,26.92,.013);
  mappedCourtEntry(w,geo.anchors["2052173"],"2052173",true);
  mappedCourtEntry(w,geo.anchors["2052172"],"2052172",true);
 },
});
