import source from "./one-painted-east.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";

function frontage(w:ReviewedWall):number|undefined{
  const V=w.length;
  if(w.partId!=="105882370")return;
  const courses=[2.28,4.99,7.72,10.43,13.13];
  const seam=(y:number,r:number)=>field(w,"cementJoin."+r,"seamConcrete",0,V,y,y+.028,.065);
  if(w.edgeIndex===56){
    // This end is a blank painted gable. The white insert ends below the
    // yellow header rather than extending into the genuine parapet.
    field(w,"paintedGable","salmonPanel",0,V,w.plinth,w.h,.028);
    field(w,"ochreVertical","mustardPanel",.47*V,V,4.36,14.58,.048);
    field(w,"whiteVertical","chalk",.33*V,.63*V,4.36,12.57,.062);
    field(w,"whiteRoofLip","chalk",0,V,14.54,w.h,.058);
    [4.35,7.07,9.8,12.45].forEach(seam);
    return 0;
  }
  if(w.outward[0]<.75||w.length<5)return;
  // East-facing stepped wing in the second photo: bright strip on the outer
  // upright with broken red side areas, not a tile of uniformly red windows.
  field(w,"salmonColumn","salmonPanel",0,V,w.plinth,w.h,.033);
  if([47,51,53,55].includes(w.edgeIndex))
    field(w,"ochreUpright","mustardPanel",V*.40,V-.05,4.07,14.59,.051);
  else field(w,"ochreShoulder","mustardPanel",.032,V*.30,7.32,14.61,.049);
  [4.36,7.06,9.79,12.47].forEach(seam);
  let n=0;
  for(const [j,u] of (V<9?[.41,.72]:[.18,.45,.74]).entries())
    for(const [r,y] of courses.entries())
      n+=bank(w,{id:"paintedPane."+j+"."+r,centre:V*u,width:V<9?1.34:1.56,centreY:y,height:1.27,panes:2});
  return n;
}
const design:HouseReview={
 displayNote:"охристый торец",
 description:"Дом №1: охристо-кирпичный торец, белая вставка и окрашенные уступы со стороны улицы; низкая фасадная часть показана отдельно. Непросмотренные стены обозначены приблизительно.",
 unobserved:{family:"plain",wall:"warmBrick",detail:"salmonPanel",bayM:3.50},
 fronts:{north:{family:"two-tone",wall:"salmonPanel",detail:"warmBand",bayM:3.8}},
 sightings:["1408447485_649020842_23_1759224373","1408444317_649020606_23_1759224366"],
 limitedFrontage:true, streetPlinth:"chalk",buildObservedWall:frontage,
};
export const houseOnePaintedEast=surveyedHouse(source,design);
