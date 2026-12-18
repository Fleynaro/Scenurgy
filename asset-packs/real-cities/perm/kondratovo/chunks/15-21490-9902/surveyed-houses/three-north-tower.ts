import source from "./three-north-tower.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";
const rows=[2.13,4.96,7.72,10.60,13.52,16.36,19.19,22.02,24.90] as const;
function facade(w:ReviewedWall):number|undefined{
  if(w.edgeIndex!==3&&w.edgeIndex!==0&&w.edgeIndex!==8)return;
  const e=w.edgeIndex,L=w.length;
  const front=e===3;
  field(w,"buffBrick","warmBrick",0,L,w.plinth,w.h);
  if(front){
    field(w,"nearBayBorder","chalk",L*.18,L*.37,3.34,w.h-.91,.043);
    field(w,"nearWideLoggiaBand","warmBand",L*.43,L*.83,3.14,w.h-.67,.043);
    field(w,"plainEaveBelt","warmBrick",0,L,w.h-.68,w.h,.047);
  }
  let n=0;
  for(const [r,y] of rows.entries()){
    if(front)for(const [k,[x,width]] of [[.12,1.25],[.30,2.96],[.60,5.50],[.86,1.43]].entries()){
      if(!r&&(k===1||k===2))continue;
      const deep=k===1||k===2;
      n+=bank(w,{id:"wideFacingLight."+k+"."+r,centre:L*x!,width:width!,centreY:y,
        height:deep?1.22:1.35,panes:k===2?8:k===1?5:2,
        ...(deep?{depth:k===2?.48:.32,apron:r%4===0?"warmBrick" as const:"chalk" as const,lowerPanelH:.48}:{})});
    }else{
      const positions=L>10?[.24,.64,.87]:[.40,.73];
      for(const [j,t] of positions.entries())
        n+=bank(w,{id:"quieterSidePane."+j+"."+r,centre:L*t,width:1.40,centreY:y,height:1.36,panes:2});
    }
  }
  return n;
}
const design:HouseReview={
  displayNote:"северная кирпичная башня",
  description:"Дом №3 на севере: светлый кирпич и две неравные полосы остекления над низом. Два видимых направления; архивная отметка крыши сохранена до проверки перепада грунта между камерами.",
  unobserved:{family:"plain",wall:"warmBrick",detail:"honey",bayM:3.48},
  fronts:{north:{family:"plain",wall:"pale",detail:"stone",bayM:3.54}},
  sightings:["1408430490_648995073_23_1691911020","1408422049_648997756_23_1759224008"],
  limitedFrontage:true,streetPlinth:"baseGray",buildObservedWall:facade,
};
export const houseThreeNorthTower=surveyedHouse(source,design);
