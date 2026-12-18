import {oneBEastWitnesses,reviewOneBEastWall} from "./one-b-east-front";
import source from "./one-b-terraces.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";

const MAIN="1563118802", SHOP="1580617824";
// The seven archive parts include five small caps. Each cap footprint was
// checked against the main lower shell including its shared outside edges.
const capIds=["6988125740","6988125900","6988126900","6988127050","6988127130"] as const;
const capBase=Object.fromEntries(capIds.map(id=>[id,MAIN]));
const rows=[2.34,5.23,8.11,11.03,13.97,16.85,19.77,22.65,25.54,28.47] as const;
function frontage(w:ReviewedWall):number|undefined {
  const L=w.length,e=w.edgeIndex;
  if(w.base>0){
    // The mapped interruptions in the flat skyline are volumes, not pigment.
    // The unseen rear roof treatment stays neutral; no extra floors are made.
    if(w.outward[0]<-.70)field(w,"parapetFront","panelConcrete",0,L,w.base+.19,w.h-.39);
    w.rect("roofTrim","roofCapTrim","fadedZincRoof",.04,L-.04,w.h-.21,w.h-.053,.055);
    return 0;
  }
  const east=reviewOneBEastWall(w);
  if(east!==undefined)return east;
  if(w.partId===SHOP){
    // Archive verifies the other faces of the low mass. Its access and exact
    // storefront pattern are not asserted by the selected public photos.
    field(w,"uncertainShopMasonry","warmBand",0,L,w.plinth,w.h);
    return 0;
  }
  if(w.partId!==MAIN||L<4.8||!(w.outward[0]<-.72&&e>=41||w.outward[1]<-.72&&e<=3))return;
  let n=0;
  const west=w.outward[0]<-.72;
  const columnWest=[41,45,49,53,57,62,66,70,73,77].includes(e);
  if(!west)field(w,"southWarmHeader","honey",0,L,4.03,20.3,.05);
  if(columnWest){
    field(w,"jointedOchrePier","honey",L*.14,L*.90,4.12,w.h-.36,.041);
    if([57,66,77].includes(e))
      field(w,"baseBrownPier","deepBrick",L*.12,L*.89,w.plinth,7.08,.052);
  }else field(w,"exposedLimeBrick","pale",0,L,w.plinth,w.h-.06,.025);
  for(const [i,y] of rows.entries()){
    if(w.lod!=="far"&&i>0)
      field(w,"exposedCourse."+i,"seamConcrete",0,L,y-.91,y-.874,columnWest?.058:.039);
    if((west&&columnWest||!west&&e!==2)&&i>0){
      const dep=i===5?.21:i%3===2?.40:.57;
      n+=bank(w,{id:"continuousGallery."+i,centre:L*(west?.48:.54),width:L*(west?.78:.81),centreY:y,height:1.26,
        depth:dep,panes:Math.round(L*.90),apron:columnWest||!west?(i%4===0?"chalk":"honey"):"baseGray",
        lowerPanelH:.58});
    }else{
      for(const [j,t] of [L<6?.31:.27,.72].entries())
        n+=bank(w,{id:"quietBrickPair."+i+"."+j,centre:L*t,width:1.41,centreY:y,height:1.33,panes:2});
    }
  }
  return n;
}
const design:HouseReview={
 displayNote:"уступчатый корпус",
 description:"Дом №1Б: длинный уступчатый корпус с охристыми полосами, светлым кирпичом и длинными секциями остекления. Ступени крыши берутся из отдельных архивных объёмов. Противоположная сторона и витрины не проверены.",
 unobserved:{family:"plain",wall:"pale",detail:"pavement",bayM:3.47},
 fronts:{east:{family:"pale-panel",wall:"pale",detail:"baseGray",bayM:3.59}},
 sightings:["1408428307_648998307_23_1759224023","1408431176_649002596_23_1691910996","1408430591_648995679_23_1691911018",...oneBEastWitnesses],
 facadeEvidence:"West / south and long Kamskaya east street-facing wall fields; exact hidden bays and interior access not verified",
 limitedFrontage:true, streetPlinth:"baseGray", raisedRoofParts:capBase,buildObservedWall:frontage,
};
export const houseOneBTerraces=surveyedHouse(source,design);
