import type {Survey,XZ} from "../../../../../construction/observed-model";
import {paintSourceShell,type SourceShell} from "./facade-frame";

export const southKamskayaGrocery={id:"105885972",row:1410,stations:[1691908297,1691908298,1691908295,1691908300],
 mainWall:0,entrance: .465,serviceWall:3} as const;

export function drawSouthKamskayaGrocery(s:Survey,g:SourceShell,o:XZ):boolean{
 const p=southKamskayaGrocery;
 return paintSourceShell(s,"kondratovo.kamskaya.southern-grocery.b"+p.id,g,o,4,3,"roof",(f,i)=>{
  const {face,inset,len}=f;
  face("fascia","observedGroceryBurgundyFascia","marketRoseFascia",0,len,2.52,3);
  if(i===p.mainWall){
   const c=len*p.entrance,a=c-1.10,b=c+1.10;
   // Three triangulated panorama bearings converge on the entrance. Only its
   // along-front fraction is applied to the signed footprint: imagery does not
   // supply a matching exterior survey for moving the street-side shell.
   face("west","observedGrocerySiding","chalk",0,a,0,2.52);
   face("east","observedGrocerySiding","chalk",b,len,0,2.52);
   face("door-bay","observedGroceryVestibule","frame",a,b,0,2.52,-.045);
   inset("left-window","smokeGlass",len*.27,1.04,1.00,2.18,"black",1);
   inset("door","smokeGlass",c+.20,1.00,.065,1.98,"frame",2);
   inset("side-light","smokeGlass",c-.65,.59,.65,1.98,"frame",1);
   inset("transom","glass2",c,2.04,2.04,2.46,"frame",3);
   face("door-kick","observedEntranceKickPlate","frame",c-.28,c+.68,.09,.61,.030);
   // No stock imagery or copy of the large promotional picture. The visible
   // blank panel and evergreen fascia accent are procedural surfaces only.
   face("covered-display","observedGroceryDisplayPanel","shopCharcoal",b+.15,len-.35,.42,2.31,.016);
   if(s.lod!=="far")face("display-shutter","observedGroceryShutter","sill",b+.15,len-.35,2.14,2.26,.023);
  }else{
   face("return","observedGrocerySiding","chalk",0,len,0,2.52);
   if(i===p.serviceWall){
    face("service-door","observedGroceryServiceDoor","sill",len*.70-.36,len*.70+.36,0,1.89,.016);
    face("service-vent","observedGroceryServiceVent","baseGray",len*.42-.27,len*.42+.27,.89,1.29,.016);
   }
  }
 });
}
