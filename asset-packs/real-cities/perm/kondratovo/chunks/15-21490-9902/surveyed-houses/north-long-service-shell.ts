import source from "./north-long-service-shell.json";
import type {ReviewedWall} from "../../../construction/surveyed-house";
import {ordinaryExterior,drip} from "../../../construction/ordinary-exterior";
import {field} from "../../../construction/registered-openings";

function facade(w:ReviewedWall):number|undefined {
 const L=w.length;
 drip(w,"paleExtendedCoping","baseGray",.129);
 if(w.edgeIndex!==4&&w.edgeIndex!==3)return 0;
 field(w,"longWhitewall","chalk",0,L,w.plinth,w.h-.07);
 field(w,"lightGrayLowerCourse","baseGray",0,L,w.plinth,1.10,.048);
 if(w.edgeIndex===4){
   const bounds=[2.12,11.4,19.3,32.4,38.3];
   for(const [i,start] of bounds.entries())
     field(w,"foldedBrickPier."+i,"pale",start,start+.14,w.plinth,w.h-.13,.055);
   field(w,"rearShadowJunction","pavement",L*.44,L*.62,w.plinth,w.plinth+.46,.050);
 }
 return 0;
}
export const northLongLowShell=ordinaryExterior(source,"длинная низкая постройка",{
 description:"Видимая издалека светлая стена низкого корпуса и прямой край кровли. Ближний синий объект не относится к этому контуру, его детали не перенесены.",
 unobserved:{family:"plain",wall:"pale",detail:"baseGray",bayM:6.3},fronts:{},floors:()=>1,
 sightings:["1408419037_648997487_23_1759224001"],limitedFrontage:true,streetPlinth:"stone",
 flatRoofPigments:{"1580613074":"fadedZincRoof"},buildObservedWall:facade,
});
