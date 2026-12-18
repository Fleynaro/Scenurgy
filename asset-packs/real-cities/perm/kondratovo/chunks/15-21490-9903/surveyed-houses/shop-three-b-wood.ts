import source from "./shop-three-b-wood.json";
import type {ReviewedWall,StudyHeightMode} from "../../../construction/surveyed-house";
import {publicShop,fascia,showcase,shelter} from "../../../construction/public-shop";
import {field} from "../../../construction/registered-openings";
const OUTER="3303643065", SMALL="1580621274";
const SOUTH="1408429058_649019842_23_1759224332", EAST="1408432053_649019977_23_1759224340", NORTH="1408429774_649011006_23_1759224125";

/** The existing 3/3 m archive presentation remains independent of the
 * newly matched photographed cap and painted exterior treatment. */
function archiveFace(w:ReviewedWall):number|undefined{
 const L=w.length;
 if(w.partId===OUTER){
   field(w,"darkBoardSiding","darkBrick",0,L,w.plinth,w.h);
   fascia(w,"thinBlackCap","black",.035,L-.035,.16);
   if(w.edgeIndex===1||w.edgeIndex===2){
     for(let k=0;k<(w.lod==="far"?3:6);k++){
       const a=.27+k*(w.lod==="far"?.183:.09);
       field(w,"tallPaleBatton."+k,"warmBrick",a,a+.032,w.plinth,w.h-.19,.060);
     }
   }
   if(w.edgeIndex!==2)return 0;
   return showcase(w,"obliquePavilionDisplay",L*.68,L*.35,4,"door");
 }
 if(w.partId===SMALL&&w.edgeIndex===3){
   fascia(w,"shortPorchTrim","pavement",.033,L-.033,.21);
   shelter(w,"smallPavilionShoulder",L*.5,L*.78,.43,"darkBrick");
   return showcase(w,"northSmallDisplay",L*.50,L*.60,4,"frame");
 }
 return 0;
}

/** True broad painted ribs on two public sides of one source body. The narrow
 * divider is part of the end skin, not an adjoining invented storefront.
 * @param w Edge-local source wall, metres; nothing is drawn as an access point. */
function visibleBrownStock(w:ReviewedWall){
 const L=w.length,cream=w.edgeIndex===1, groundClearance=.20;
 w.rect("standingBrownWall","paintedMetalWall","agedBrownRibbedMetal",.012,L-.012,groundClearance,w.h-.025,.022);
 if(w.lod!=="far"){
  const pitch=w.lod==="near"?.24:.48,count=Math.floor((L-.10)/pitch);
  for(let i=0;i<count;i++){
   const u=L*(i+.48)/count;
   // The cream metal profile covers this strip on the real south corner.
   if(cream&&u>L*.834&&u<L*.937)continue;
   w.box("paintedSheetRib."+i,"paintedStandingCladdingRib","agedBrownRibbedMetal",
     u,(groundClearance+w.h-.101)/2,.019,w.h-groundClearance-.101,.047);
  }
 }
 if(cream){
  w.rect("creamCornerSheet","paintedCornerSheet","shutterBuff",L*.834,L*.938,groundClearance,w.h-.101,.052);
  for(const [i,t] of (w.lod==="far"?[.852,.918]:[.846,.872,.901,.926]).entries())
   w.box("creamCornerRib."+i,"pavilionBrightRib","creamSlat",L*t,(groundClearance+w.h-.115)*.5,.026,w.h-groundClearance-.115,.067);
 }
}
function front(w:ReviewedWall,mode:StudyHeightMode):number|undefined{
 if(mode==="archive")return archiveFace(w);
 const L=w.length;
 if(w.partId===OUTER){
  // The directly observed eave side is an opaque service-facing slab,
  // not a repeated window wall. The close boarded end is likewise left
  // closed with no reproduction of locks, service instructions or access.
  if(w.edgeIndex===0||w.edgeIndex===1)visibleBrownStock(w);
  else field(w,"neutralBrownReturn","agedBrownRibbedMetal",0,L,w.plinth,w.h-.025,.020);
  return 0;
 }
 if(w.partId===SMALL&&w.edgeIndex===3){
  // One partially readable northern display; no independent height claim
  // for this part. The other three walls remain quiet draft stock.
  fascia(w,"shortPorchTrim","pavement",.033,L-.033,.15);
  return showcase(w,"northSmallDisplay",L*.49,L*.49,3,"sill");
 }
 return 0;
}
export const shopThreeBWood=publicShop(source,"павильоны 3Б, коричневая облицовка",{
 description:"Два отдельных павильона. У крупного видны низкая односкатная металлическая кровля, широкие коричневые рёбра и светлая угловая полоса. Малый северный объём сохраняет исходную высоту.",
 unobserved:{family:"plain",wall:"deepBrick",detail:"umber",bayM:5.3},fronts:{},floors:()=>1,
 sightings:[SOUTH,EAST,NORTH],
 facadeEvidence:"public south end and east side; small north public display partial; rear and access not inferred",
 flatRoofPigments:{[OUTER]:"roof",[SMALL]:"pavement"},limitedFrontage:true,buildObservedWall:front,
 photographedRoof:{[OUTER]:{sourceHeightM:3,eaveM:3.37,ridgeM:3.92,approximateRangeM:[3.5,4.2],
   across:[Math.sin(.051),Math.cos(.051)],material:"fadedZincRoof",stationIds:[SOUTH,EAST],
   oneSlope:{facing:"agedBrownRibbedMetal",vergeM:.16,fascia:"zinc"}}},
});
