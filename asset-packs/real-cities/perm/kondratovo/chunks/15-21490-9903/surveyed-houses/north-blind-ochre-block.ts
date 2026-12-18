import source from "./north-blind-ochre-block.json";
import type {ReviewedWall} from "../../../construction/surveyed-house";
import {ordinaryExterior,drip} from "../../../construction/ordinary-exterior";
import {field} from "../../../construction/registered-openings";
function facade(w:ReviewedWall):number {
 const L=w.length,e=w.edgeIndex;
 drip(w,"longQuietFlatEave","pavement",.141);
 field(w,"broadOchreBrick","warmBrick",0,L,w.plinth,w.h);
 if([0,1,2,3].includes(e)){
   field(w,"quietOchreLowerBelt","warmBand",.05,L-.04,1.14,2.63,.041);
   for(const [i,y] of (w.lod==="far"?[1.45,1.95,2.43]:[1.35,1.56,1.78,1.99,2.20,2.41]).entries())
     field(w,"longBrownCourse."+i,"deepBrick",.035,L-.032,y,y+.057,.054);
   field(w,"thinSillBand","pale",0,L,w.plinth,w.plinth+.11,.053);
 }
 // The photographed extensive exterior really is blind; do not add
 // a glass storefront to make a mostly masonry wall more decorative.
 return 0;
}
export const northBlindOchreBlock=ordinaryExterior(source,"охристый корпус с глухой стеной",{
 description:"Глухой охристый корпус с низкими коричневыми рядами кирпича и плоским краем крыши. Контур собран из двух листов без шва. Не добавлены вымышленные витрины или проходы.",
 unobserved:{family:"plain",wall:"warmBrick",detail:"warmBand",bayM:6},fronts:{},floors:()=>1,
 sightings:["1408390433_649005751_23_1691911467","1408390636_649002102_23_1691911458","1408389574_649003786_23_1691911389"],
 flatRoofPigments:{"105867266":"roof"},limitedFrontage:true,streetPlinth:"pavement",buildObservedWall:facade,
});
