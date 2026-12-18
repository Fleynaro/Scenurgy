import source from "./four-loggias-east.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";
const courses=[2.24,4.95,7.67,10.43,13.08] as const;
function frontage(w:ReviewedWall):number|undefined {
  if(w.length<9)return;
  let n=0;
  if(w.edgeIndex===0||w.edgeIndex===2){
    // From opposite ends the same real building presents different lengths of
    // dark brown, white plastic and earthy red apartment enclosures.
    field(w,"tanBrickGable","warmBrick",0,w.length,w.plinth,w.h);
    // Matching the combined street station (46.55° is not this street;
    // use −130°/78°) shows the north stack running up to the outer corner.
    // A shallow continuous backing ties its stepped window frames together.
    if(w.edgeIndex===0){
      if(w.lod==="far")field(w,"northStackBack","warmBand",5.05,11.46,1.30,14.14,.046);
      else w.box("northStackBack","continuousLoggiaStack","warmBand",8.26,7.72,6.41,12.84,.29);
    }
    for(const [r,y] of courses.entries()){
      const north=w.edgeIndex===0;
      const width=(north?[6.26,6.58,6.76,6.72,6.50]:[5.84,6.05,5.68,5.86,5.71])[r]!;
      const red=(north?[false,false,true,true,true]:[true,true,true,false,true])[r];
      n+=bank(w,{id:"endLoggia."+r,centre:north?8.27:4.65,width,centreY:y+.10,height:1.28,depth:.56,
        panes:north?[7,7,8,5,7][r]!:[7,7,6,7,7][r]!,apron:red?"russet":"chalk",
        surround:red?(r%2?"darkBrick":"umber"):"frame",lowerPanelH:.64});
    }
    return n;
  }
  const caps=w.edgeIndex===1?
    [3.1,11.6,20.7,27.6,36.2,44.4,53.5,58.4]:
    [4.9,13.4,20.2,28.8,35.5,45.1,53.3,58.0];
  const pairs=w.edgeIndex===1?
    [7.5,15.9,18.3,24.7,31.5,34,40.2,48.4,50.9,56.0]:
    [2.0,8.5,16.4,23.9,25.6,32.1,39.4,42.0,48.5,55.4];
  for(const [i,u] of caps.entries())for(const [r,y] of courses.entries()){
    if(!r)continue;
    const red=(i*2+r)%5<3;
    n+=bank(w,{id:"longLoggia."+i+"."+r,centre:u,width:i===7?2.40:i%3===0?3.20:2.77,centreY:y+.1,
       height:1.25,depth:i%3===1?.38:.55,panes:i%3===0?6:5,apron:red?"russet":"chalk",
       surround:(i+r)%5===3?"umber":"frame",lowerPanelH:.53});
  }
  for(const [i,u] of pairs.entries())for(const [r,y] of courses.entries())
    n+=bank(w,{id:"tanBrickPair."+i+"."+r,centre:u,width:1.41,centreY:y,height:1.32,panes:2});
  return n;
}
const design:HouseReview={
 displayNote:"красные лоджии",
 description:"Дом №4, восточный квартал: песочный кирпич, вынесенные лоджии с разными красно-белыми парапетами и остеклением, входы на западной стороне из карты.",
 unobserved:{family:"plain",wall:"warmBrick",detail:"russet",bayM:3.44},
 fronts:{west:{family:"plain",wall:"warmBrick",detail:"russet",bayM:3.67},east:{family:"plain",wall:"warmBrick",detail:"stone",bayM:3.68}},
 sightings:["1408440488_649029610_23_1691909381","1408444317_649020606_23_1759224366","1408443554_649030756_23_1691909264"],
 streetPlinth:"baseGray",buildObservedWall:frontage,
};
export const houseFourLoggiasEast=surveyedHouse(source,design);
