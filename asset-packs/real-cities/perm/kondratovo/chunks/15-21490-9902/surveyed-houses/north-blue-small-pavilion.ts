import source from "./north-blue-small-pavilion.json";
import type {ReviewedWall} from "../../../construction/surveyed-house";
import {ordinaryExterior,drip} from "../../../construction/ordinary-exterior";
import {field} from "../../../construction/registered-openings";
function facade(w:ReviewedWall):number{
 const L=w.length;
 drip(w,"thinKioskFlashing","fadedZincRoof",.10);
 field(w,"flatGreyPaint","baseGray",0,L,w.plinth,w.h);
 if(w.edgeIndex===2){
   field(w,"blueMutedFacing","darkBlue",L*.07,L*.92,1.22,2.60,.050);
   for(const [i,u] of [.11,.85].entries())
     field(w,"narrowOuterPanelJoin."+i,"zinc",L*u-.027,L*u+.027,1.22,2.63,.063);
 }
 return 0;
}
export const northBlueSmallPavilion=ordinaryExterior(source,"малый голубой павильон",{
 description:"Павильон без архивного номера. По более свежему виду читается глухая голубовато-серая плоскость и светлая кромка, без выводов о невидимом заднем фасаде.",
 unobserved:{family:"plain",wall:"baseGray",detail:"darkBlue",bayM:5.8},fronts:{},floors:()=>1,
 sightings:["1408435435_648986157_23_1759222430"],limitedFrontage:true,streetPlinth:"baseGray",
 flatRoofPigments:{"3319951865":"pavement"},buildObservedWall:facade,
});
