import source from "./two-red-base-east.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";
const street=new Set([105,107,111,115,116]);
const rows=[2.22,4.99,7.70,10.45,13.16] as const;
function frontage(w:ReviewedWall):number|undefined {
  const visible=street.has(w.edgeIndex);
  if(!visible)return;
  const L=w.length;
  // Ground-floor red brick reaches the next row on alternate public wings.
  // The source outline already provides the stepped block; do not flatten it
  // into one façade or put matching colours onto unobserved inner walls.
  const sideCut=w.edgeIndex===116;
  const upperRed=w.edgeIndex===111||sideCut;
  field(w,"upperWhiteMasonry","chalk",0,L,w.plinth,w.h,.029);
  field(w,"warmRedLowerField","rust",0,L,w.plinth,upperRed?6.47:4.07,.054);
  if(upperRed)field(w,"higherRedPiers","russet",L*.55,L*.86,6.46,8.06,.057);
  field(w,"concreteRoofSeam","frame",0,L,w.h-.31,w.h,.059);
  let n=0;
  for(const [i,t] of (L>19?[.12,.31,.50,.67,.87]:[.16,.40,.68,.86]).entries())
    for(const [r,y] of rows.entries()){
      const loggia=r>0&&(i===1||i===2&&upperRed);
      n+=bank(w,{id:"steppedGroup."+i+"."+r,centre:L*t,
        width:loggia?(L>19?3.44:2.77):1.44,centreY:y,height:loggia?1.22:1.32,
        depth:loggia?.51:0,panes:loggia?6:2,apron:loggia?(r<2?"russet":"chalk"):undefined});
    }
  return n;
}
const design:HouseReview={
 displayNote:"красный цоколь",
 description:"Другой дом №2: ступенчатый многосекционный корпус, белые верхние участки, кирпично-красный низ и вынесенные лоджии на видимых частях. За деревьями и с обратной стороны детали приблизительные.",
 unobserved:{family:"plain",wall:"pale",detail:"chalk",bayM:3.53},
 fronts:{north:{family:"pale-panel",wall:"pale",detail:"baseGray",bayM:3.62}},
 sightings:["1408441872_649030621_23_1691909260","1408447043_649036863_23_1691909665"],
 limitedFrontage:true,streetPlinth:"stone",buildObservedWall:frontage,
};
export const houseTwoRedBaseEast=surveyedHouse(source,design);
