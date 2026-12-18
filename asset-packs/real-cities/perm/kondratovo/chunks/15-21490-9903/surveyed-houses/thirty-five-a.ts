import type {Ink} from "../../../../../construction/observed-model";
import source from "./thirty-five-a.json";
import {bank,field} from "../../../construction/registered-openings";
import {surveyedHouse,type HouseReview,type ReviewedWall,type StudyHeightMode} from "../../../construction/surveyed-house";

const part="105892780";
const heights=[2.29,5.23,8.16,11.06,13.98,16.91,19.80] as const;
const longColumns=[
 [.083,1.05,1], [.178,1.47,2], [.286,1.39,2], [.385,1.10,1],
 [.493,1.01,1], [.588,1.55,2], [.686,.96,1], [.795,1.03,1],
] as const;
export const thirtyFiveAObservedFacades={
 group:source.group,part,sourceNominalHeights:[21,24,24],
 principalEdge:5,rustEndEdge:4,blindCornerEdge:3,stripedRevealEdge:2,loggiaReturnEdge:1,
 storeyCentres:heights,clearLongGlazingLevels:[0,1,2,3,4,5,6],
 northCornerGlazingLevels:[1,2,3,4,5,6],screenedReturnTopLevels:[4,5,6],
 stations:[
  "1408389861_649016070_23_1691911503",
  "1408388035_649012320_23_1691911530",
  "1408388405_649015913_23_1759223626",
  "1408386461_649013476_23_1759223620",
  "1408385637_649010602_23_1759223615",
  "1408390344_649018181_23_1759223631",
 ],
} as const;
/** Different brick fields, each fixed to one visible patch; the lighter
 * mortar stripes are shallow detail and never cover the pane or sill plane. */
function courses(w:ReviewedWall,id:string,u0:number,u1:number,base:Ink,rib:Ink){
 const L=w.length,a=L*u0,b=L*u1,y0=w.plinth+.065,top=w.h-.12;
 field(w,id+".field",base,a,b,y0,top,.021);
 if(w.lod==="far")return;
 const step=w.lod==="near"?.284:.465;
 for(let j=0;y0+j*step<top-.11;j++){
  const y=y0+j*step;
  field(w,id+".relief",rib,a+.009,b-.009,y,Math.min(top,y+.102),.028);
 }
}
function window(w:ReviewedWall,id:string,u:number,level:number,width:number,panes:number,height=1.42,glass?:readonly Ink[]){
 const h=heights[level]!;
 return bank(w,{id,centre:u*w.length,centreY:h,width,height,panes,...(glass?{glass}:{})});
}
function glassStack(w:ReviewedWall,id:string,u:number,levels:readonly number[],width:number,alpha=false){
 let n=0;
 const L=w.length,ctr=L*u,back=alpha?"russet":"balconyBrick";
 field(w,id+".shaft",back,ctr-width*.56,ctr+width*.56,w.plinth,w.h-.13,.033);
 for(const k of levels){
  const h=heights[k]!+.055;
  // Low red aprons and white glazing stay independently identifiable.
  // Only fully visible main bands are repeated; foliage-obscured levels of
  // the smaller northern return do not borrow the rest of the other bay.
  n+=bank(w,{id:id+".lv"+k,centre:ctr,centreY:h,width,height:1.55,panes:width<2.5?4:5,
    depth:w.lod==="far"?.088:alpha?.26:.355,lowerPanelH:.55,apron:back,
    glass:alpha?["glass3","smokeGlass","curtain","glass"]:["curtain","glass","glass3","glass2"]});
 }
 return n;
}
function longSide(w:ReviewedWall){
 const L=w.length;
 field(w,"eastBrick","warmBrick",0,L,w.plinth,w.h-.07,.014);
 courses(w,"eastOchreCourse",.051,.419,"warmBand","goldBrick");
 courses(w,"eastRustCourse",.699,.833,"balconyBrick","warmBand");
 let n=0;
 for(const [col,[u,width,panes]] of longColumns.entries())for(let j=0;j<heights.length;j++){
  // The repeated column positions are read from the long side; compact
  // sash slots alternate with paired frames, not a row of identical bays.
  const narrow=col===5&&(j===2||j===5),style=narrow?["glass3"] as const:undefined;
  n+=window(w,"eastSash."+col+"."+j,u,j,narrow?width*.78:width,narrow?1:panes,col===0?1.32:1.43,style);
 }
 n+=glassStack(w,"eastEndLoggia",.945,thirtyFiveAObservedFacades.clearLongGlazingLevels,3.38);
 return n;
}
function redEnd(w:ReviewedWall){
 field(w,"endRedBrick","rust",0,w.length,w.plinth,w.h-.05,.018);
 let n=0;
 for(const [i,[u,width]] of [[.28,1.88],[.69,1.18]].entries())for(let f=0;f<heights.length;f++){
  n+=window(w,"rustSash."+i+"."+f,u!,f,width!,i===0?2:1,1.48,i===0?["smokeGlass","glass3"]:["glass"]);
 }
 return n;
}
function northReturn(w:ReviewedWall){
 field(w,"returnBrick","russet",0,w.length,w.plinth,w.h-.046,.018);
 let n=glassStack(w,"returnCorner",.80,thirtyFiveAObservedFacades.northCornerGlazingLevels,3.00);
 n+=glassStack(w,"returnPartial",.153,thirtyFiveAObservedFacades.screenedReturnTopLevels,2.38,true);
 for(const k of [1,2,3,4,5,6])n+=window(w,"returnNarrow."+k,.493,k,.81,1,1.37);
 return n;
}
const study=thirtyFiveAObservedFacades;
const design:HouseReview={
 description:"Дом 35А: охристая кирпичная сторона с двумя полосами кладки, красный глухой излом и разные вертикальные ряды лоджий. Архивные объёмы и входы сохранены.",
 unobserved:{family:"plain",bayM:3.68,wall:"warmBrick",detail:"russet"},
 fronts:{east:{family:"brick-pier",bayM:4.08,wall:"warmBrick",detail:"russet"},north:{family:"brick-pier",bayM:4.04,wall:"honey",detail:"russet"},south:{family:"plain",bayM:5.44,wall:"russet",detail:"darkBrick"}},
 sightings:study.stations,
 facadeEvidence:"Большая стена, красный излом и видимые лоджии с двух сторон. За листвой нижняя часть второго ряда лоджий не реконструирована.",
 buildObservedWall(w,mode){
  if(mode==="archive"||w.partId!==part)return;
  switch(w.edgeIndex){
   case study.principalEdge:return longSide(w);
   case study.rustEndEdge:return redEnd(w);
   case study.blindCornerEdge:
    field(w,"continuousBlindRedEnd","rust",0,w.length,w.plinth,w.h-.045,.019);
    return 0;
   case study.stripedRevealEdge:
    courses(w,"goldReveal",0,1,"honey","warmBand");
    return 0;
   case study.loggiaReturnEdge:return northReturn(w);
  }
  return undefined;
 },
};
const archive=surveyedHouse(source,design);
/** The two higher source polygons are roofs on the same host, not two
 * duplicate buildings from the ground. One lies inside the host; the other
 * is more than 99% supported by it, with only the tiny mapped eave projecting.
 * Keep archival rendering unchanged and fix only the photographic edition. */
const revised=surveyedHouse(source,{...design,
 raisedRoofParts:{"6984293190":part,"6984293390":part},
});
export const houseThirtyFiveA={
 card:{...revised.card,build:(v:Parameters<typeof archive.card.build>[0])=>(v.heightMode==="archive"?archive:revised).card.build(v)},
 place(s:Parameters<typeof archive.place>[0],mode:StudyHeightMode="panorama"){
  return (mode==="archive"?archive:revised).place(s,mode);
 },
};
