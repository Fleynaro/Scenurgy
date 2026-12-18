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

/** A shallow public canopy with a continuous cambered metal skin over the
 * observed opening. Each post meets the arch and the ground. It is not a
 * gameplay interaction, a measured access route or an interior.
 * @param w Observed source wall with its local coordinate frame.
 * @param centre Horizontal offset in metres along that wall.
 * @param width Total protected width in metres, within the actual edge.
 * @param reach Outward projection in metres measured from the front.
 * @param crownRise Vertical rise above the canopy ends, in metres.
 * @param ink Physical exterior canopy pigment.
 * @returns Nothing; appends opt-in canopy stock to the current house. */
export function archedStoreCanopy(w:ReviewedWall,centre:number,width:number,reach:number,crownRise:number,ink:Ink){
  if(!w.projectedQuad||centre-width*.5<0||centre+width*.5>w.length||width<.9||reach<.25||crownRise<.10)return;
  const spring=w.h-.54,top=(x:number)=>spring+crownRise*Math.sqrt(Math.max(0,1-(2*(x-centre)/width)**2)),
    span=w.lod==="near"?12:w.lod==="mid"?8:4,p=(x:number,y:number,d:number)=>[x,y,d] as const;
  const apply=w.projectedQuad;
  for(let i=1;i<=span;i++){
    const a=centre+width*(i-1)/span-width*.5,b=centre+width*i/span-width*.5,ay=top(a),by=top(b),behind=.003;
    apply("publicHood.skin","standingStoreCanopy",ink,
      [p(a,ay+.037,behind),p(b,by+.037,behind),p(b,by,reach),p(a,ay,reach)],"up");
    apply("publicHood.front","storeCanopyFront",ink,
      [p(a,ay-.058,reach),p(b,by-.058,reach),p(b,by,reach),p(a,ay,reach)],"out");
    apply("publicHood.soffit","storeCanopySoffit","shopCharcoal",
      [p(a,ay-.019,behind),p(b,by-.019,behind),p(b,by-.058,reach),p(a,ay-.058,reach)],"down");
  }
  for(const [j,g] of [-.466,.466].entries()){
    const x=centre+g*width,r=.039,d0=reach-.114,d1=reach-.035,
      panel=(g+.5)*span,j0=Math.floor(panel),t0=panel-j0,
      xa=centre+width*j0/span-width*.5,xb=xa+width/span,
      // Meet the rendered polygon, not an unsampled analytic arc at Far.
      y=top(xa)+(top(xb)-top(xa))*t0-.046;
    for(const [k,[a,b,da,db]] of ([
       [x-r,x+r,d1,d1],[x+r,x+r,d1,d0],[x+r,x-r,d0,d0],[x-r,x-r,d0,d1],
     ] as const).entries()){
       apply("publicHood.post."+j+"."+k,"storeCanopyPost","shopCharcoal",[
          p(a,0,da),p(b,0,db),p(b,y,db),p(a,y,da),
        ],k===0?"out":k===1?"right":k===2?"in":"left");
     }
  }
}
