import source from "./two-two-blue-tower.json";
import {blueTowerPublicWitnesses,reviewBlueTowerPublicFront} from "./blue-tower-public-front";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";
import type {Ink} from "../../../../../construction/observed-model";

const MAIN="2003425267", SHOP="3908358660", CAP="6986036290";
const southBlue=new Set([28,29,30,31,32]);
const squares:readonly Ink[]=["salmonPanel","mustardPanel","pale","darkBlue","chalk","warmBrick"];
function facade(w:ReviewedWall):number|undefined{
  const updated=reviewBlueTowerPublicFront(w);
  if(updated!==undefined)return updated;
  const L=w.length,e=w.edgeIndex;
  if(w.base>0){
    field(w,"withdrawnUpperCap","panelConcrete",0,L,w.base+.22,w.h-.32);
    if(w.outward[1]<-.38)field(w,"vermilionCapPanels","salmonPanel",L*.55,L,w.base+.28,w.h-.54,.058);
    return 0;
  }
  if(w.partId===SHOP){
    if(w.outward[0]>-.35||L<4.6)return;
    field(w,"shopMasonry","warmBand",0,L,w.plinth,w.h);
    return bank(w,{id:"publicShopBank",centre:L*.51,width:L*.78,centreY:1.90,height:1.44,panes:4,glass:["glass2","smokeGlass"]});
  }
  if(w.partId!==MAIN||!southBlue.has(e)||L<3.0)return;
  const blueCentre=([31,32].includes(e)?.64:.32);
  field(w,"weatheredGreyPanels","panelConcrete",0,L,w.plinth,w.h);
  const width=L*.58;
  field(w,"deepBlueVertical","darkBlue",L*blueCentre-width/2,L*blueCentre+width/2,w.plinth,w.h-2.52,.050);
  if(w.lod!=="far")
    field(w,"stepCoping","seamConcrete",0,L,w.h-.28,w.h,.055);
  let n=0;
  for(let r=0;r<16;r++){
    const y=2.29+r*2.88;
    if(r>=11){
      const i=(r*5+e*3)%squares.length;
      const left=L*((r+e)%3)*.29;
      field(w,"upperAccent."+r,squares[i]!,left,left+L*.36,y-1.18,y+1.25,.071);
      if((e+r)%4===0)field(w,"mutedUpperAccent."+r,"pale",L*.64,L,y-1.19,y+1.20,.074);
    }
    if(r>=1)
      n+=bank(w,{id:"staggeredTowerLoggia."+r,centre:L*.53,width:L*.52,centreY:y,
         height:1.29,panes:L>6?5:4,depth:r>11?.36:.48,apron:r>11&&r%2===0?"salmonPanel":"pavement",lowerPanelH:.53});
    else n+=bank(w,{id:"mainPair."+r,centre:L*.36,width:1.42,centreY:y,height:1.39,panes:2});
    if(L>5.2)n+=bank(w,{id:"outerPair."+r,centre:L*.85,width:1.30,centreY:y+.02,height:1.34,panes:2});
  }
  return n;
}
const design:HouseReview={
  displayNote:"синяя башня",
  description:"Дом 2/2: синий торец с цветной мозаикой, светлый западный фасад с лоджиями и нижний магазин. Большой корпус сшит по двум листам, надстройка отдельная. Невидимые элементы остаются приблизительными.",
  unobserved:{family:"pale-panel",wall:"pale",detail:"baseGray",bayM:3.58},
  fronts:{north:{family:"plain",wall:"panelConcrete",detail:"baseGray",bayM:3.65}},
  sightings:["1408431277_649001013_23_1691911001","1408449591_649016249_23_1759222386",...blueTowerPublicWitnesses],
  facadeEvidence:"North blue end, pale west front and the street-level public shop confirmed; other sides remain draft.",
  limitedFrontage:true, streetPlinth:"baseGray", raisedRoofParts:{[CAP]:MAIN},buildObservedWall:facade,
};
export const houseTwoTwoBlueTower=surveyedHouse(source,design);