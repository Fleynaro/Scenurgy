import source from "./north-banded-red-brick.json";
import type {ReviewedWall} from "../../../construction/surveyed-house";
import {ordinaryExterior,drip} from "../../../construction/ordinary-exterior";
import {field} from "../../../construction/registered-openings";

function facade(w:ReviewedWall):number {
 const L=w.length,e=w.edgeIndex;
 drip(w,"redWallGreyCoping","pavement");
 field(w,"warmRedMasonry","rust",0,L,w.plinth,w.h);
 const band=([{from:L*.18,to:L*.49},{from:L*.79,to:L-.042},{from:.06,to:L*.18},null] as const)[e];
 if(band){
   const gap=w.lod==="far"?.34:.225;
   for(let y=w.plinth+.05,i=0;y<w.h-.19;y+=gap,i++)
     field(w,"paleEndCourse."+i,"pale",band.from,band.to,y,y+gap*.69,.050);
 }
 if(e===1||e===0)field(w,"lowPaleMasonry","pale",0,L,w.plinth,w.plinth+.16,.051);
 return 0;
}
export const northRedBandedBrick=ordinaryExterior(source,"красный корпус со светлыми полосами",{
 description:"Красный кирпич и прерывистые светлые горизонтальные полосы на углах. Сверен с трёх общедоступных наружных направлений; скрытые стены спокойные.",
 unobserved:{family:"plain",wall:"russet",detail:"pale",bayM:6.4},fronts:{},floors:()=>1,
 sightings:["1408424835_648999048_23_1691910406","1408428307_648998307_23_1759224023","1408422049_648997756_23_1759224008"],
 flatRoofPigments:{"1580615994":"roof"},streetPlinth:"pavement",limitedFrontage:true,buildObservedWall:facade,
});
