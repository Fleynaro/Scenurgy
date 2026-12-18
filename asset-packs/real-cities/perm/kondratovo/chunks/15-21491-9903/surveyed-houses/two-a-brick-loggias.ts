import source from "./two-a-brick-loggias.json";
import {surveyedHouse,type HouseReview,type ReviewedWall,type StudyHeightMode} from "../../../construction/surveyed-house";
import {twoASouthFront,twoASouthStations} from "./two-a-south-front";
import {bank,field} from "../../../construction/registered-openings";
const tall="772955885", lower="3303110995";
function facade(w:ReviewedWall,mode:StudyHeightMode):number|undefined{
  if(mode==="panorama"&&w.partId===tall&&w.edgeIndex===5)return twoASouthFront(w);
  const L=w.length,e=w.edgeIndex,first=w.partId===tall;
  if(!(first&&(e===2||e===1)||w.partId===lower&&e===3))return;
  if(L<2.4)return;
  const side=first&&e===1;
  field(w,"buffSilicateWall","goldBrick",0,L,w.plinth,w.h);
  const courses=first?10:8,tallCorner=first&&e===2;
  if(side||tallCorner)
    field(w,"quietSilverCorner","pale",0,side?L:L*.25,w.plinth,w.h-.25,.049);
  field(w,"darkCornice","roof",0,L,w.h-.42,w.h,.052);
  if(!side&&w.lod!=="far"){
    for(const [j,t] of (tallCorner?[.30,.60,.81]:[.18,.47,.74]).entries())
      field(w,"brightBedJoint."+j,"honey",L*t-.19,L*t+.14,w.plinth,w.h-.57,.066);
  }
  let n=0;
  const bands=tallCorner?[.13,.38,.57,.76,.92]:side?[.31,.68]:[.14,.31,.49,.67,.86];
  for(const [j,t] of bands.entries())for(let r=0;r<courses;r++){
    const y=2.29+r*2.83;
    const loggia=!side&&r>=1&&(tallCorner?j===1||j===3:j===1||j===4);
    const depth=tallCorner?(j===1?.53:.60):j===4?.72:.49;
    n+=bank(w,{id:"yellowBrickBank."+j+"."+r,centre:L*t,centreY:y,
      width:loggia?(tallCorner?3.28:3.64):1.32,height:loggia?1.30:1.35,panes:loggia?6:2,
      ...(loggia?{depth,apron:r%5===1?"warmBrick" as const:"goldBrick" as const,lowerPanelH:.69}:{})});
  }
  return n;
}
const design:HouseReview={
  displayNote:"жёлтый кирпич и лоджии",
  description:"Дом 2А: по новым близким панорамам восстановлены жёлтый кирпич, широкие остеклённые лоджии и глуховатый светлый торец двух секций. Прочие две остаются по архивному объёму.",
  unobserved:{family:"plain",wall:"warmBrick",detail:"pale",bayM:3.56},
  fronts:{},
  sightings:[
    "1408437726_649008962_23_1691909833","1408437738_649008446_23_1691909834",
    "1408437744_649006863_23_1691909838","1408437684_649010186_23_1691909829",
    ...twoASouthStations,
  ],
  limitedFrontage:true,streetPlinth:"baseGray",buildObservedWall:facade,
  facadeEvidence:"Observed pale return, west loggias and Kultura-facing south galleries; concealed elevations remain approximate.",
};
export const houseTwoABrickLoggias=surveyedHouse(source,design);
