import source from "./forty-six-light-roof.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";
function facade(w:ReviewedWall):number|undefined{
  if(w.edgeIndex!==2&&w.edgeIndex!==3)return;
  const L=w.length;
  field(w,"brickUpperWall","russet",0,L,3.29,w.h);
  field(w,"limeFoundation","pale",0,L,w.plinth,3.32,.048);
  let n=0;
  for(const [i,x] of (w.edgeIndex===2?[.25,.58,.81]:[.20,.51,.86]).entries())
    n+=bank(w,{id:"partialStreetPane."+i,centre:L*x,width:1.29,centreY:4.40,height:1.34,panes:2});
  return n;
}
const design:HouseReview={
  displayNote:"кирпич под светлой кровлей",
  description:"Дом №46: в дальнем просвете видны светлая кровля и часть красноватой верхней стены. Форму крыши и невидимый низ не считаем измеренными.",
  unobserved:{family:"plain",wall:"warmBrick",detail:"stone",bayM:4.42},
  fronts:{},sightings:["1408393076_649020763_23_1759223640"],limitedFrontage:true, floors:()=>2,
  flatRoofPigments:{"5621080727":"fadedZincRoof"},buildObservedWall:facade,
};
export const houseFortySixLightRoof=surveyedHouse(source,design);
