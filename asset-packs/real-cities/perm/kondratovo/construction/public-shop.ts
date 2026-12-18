import type {Ink} from "../../../construction/observed-model";
import {surveyedHouse,type HouseReview,type ReviewedWall,type SurveyedHouse} from "./surveyed-house";
import {bank,field} from "./registered-openings";

/** Small public shop plates share drawing tools, but never a mutable building
 * style or a claimed missing address; each source builder keeps its own shell. */
export function publicShop(source:SurveyedHouse,label:string,design:HouseReview){
  if(source.doors.length)throw Error("Do not register residential access in the public shop catalogue");
  const shop=surveyedHouse(source,design);
  return {...shop,card:{...shop.card,name:"Кондратово, "+label,category:"Пермь / Кондратово / Магазины",
    tags:[...shop.card.tags,"торговля","фасад"]}};
}
export function fascia(w:ReviewedWall,name:string,ink:Ink,a=0,b=w.length,thickness=.37){
  field(w,name,ink,a,b,w.h-thickness-.11,w.h-.10,.057);
  if(w.lod!=="far"&&b-a>.21)
    w.box(name+".metalDrip","storeFrontFascia",ink,(a+b)/2,w.h-.09,b-a,.09,.15);
}
export function showcase(w:ReviewedWall,id:string,mid:number,width:number,panes:number,frame:Ink="frame"){
  return bank(w,{id,centre:mid,width,centreY:1.63,height:Math.min(1.9,w.h-.56),panes,
    surround:frame,glass:["glass2","smokeGlass","glass","curtain"]});
}
export function shelter(w:ReviewedWall,name:string,u:number,wide:number,reach:number,ink:Ink){
  if(w.lod==="far"||!w.showAt(u,2.60))return;
  const width=Math.min(wide,2*u-.05,2*(w.length-u)-.05);
  if(width<.75)return;
  w.box(name,"publicShopCanopy",ink,u,Math.min(w.h-.27,2.58),width,.115,reach);
}
