import input from "./retail-two-a.source.json";
import {drawSouthTwoA,southTwoAEvidence} from "./retail-two-a-south";
import {observedFrontage,sign,windows,type FrontWall,type VerifiedSource} from "../../../construction/observed-frontage";

const tallWing="2626850994", shortWing="5961131397";

/** Separation of the three observable frontage types. These stations show
 * one gray/red row with individually subdivided bays, its blank return, and
 * the independent orange metal pavilion. No storefront is copied to the
 * reverse face and no photo, advert, vehicle or public-access state is used. */
function tallPublicRow(w:FrontWall) {
 const l=w.length;
 w.wall("upperMetalBand","weatheredMetalFascia","baseGray",0,l,2.50,3.55,.032);
 w.wall("redCoping","foldedPaintedMetal","terra",0,l,3.50,3.82,.095);
 // Arc lengths in metres along the intact ENU edge from the north corner.
 // The camera overlap sees narrow late bays and a few much broader blank panels.
 const bays=[
  {a:.08,b:5.63,kind:"darkFront",side:.72},{a:5.63,b:10.81,kind:"darkFront",side:.22},
  {a:10.81,b:15.10,kind:"darkFront",side:.56},{a:15.10,b:19.07,kind:"closedPanels",side:.57},
  {a:19.07,b:24.06,kind:"redMarket",side:.74},{a:24.06,b:28.99,kind:"plain",side:.22},
  {a:28.99,b:33.69,kind:"plain",side:.67},{a:33.69,b:39.38,kind:"plain",side:.28},
  {a:39.38,b:44.01,kind:"plain",side:.66},{a:44.01,b:49.54,kind:"plain",side:.57},
 ] as const;
 for(const [i,row] of bays.entries()){
  const a=row.a+.095,b=Math.min(l-.095,row.b-.095),span=b-a;if(span<.2)continue;
  const mid=(b+a)/2,trim=row.kind==="redMarket"?"storeOrange":row.kind==="darkFront"?"shopCharcoal":"baseGray";
  if(row.kind!=="plain")w.solid("panelHeader"+i,"retailSignFascia",trim,mid,3.32,span,1.005,.146);
  else w.wall("grayHeader"+i,"unletteredSignBoard","baseGray",a,b,2.99,3.44,.061);
  const opaque=row.kind==="closedPanels"||i>=8,glaze=span*(row.kind==="plain"?.57:.70);
  if(opaque)w.wall("closedPanel"+i,"opaqueRetailPanel","shutterJoint",a+.12,b-.11,.47,2.72,.045);
  else {
   const x=a+span*row.side,aa=Math.max(a+.22,x-glaze/2),bb=Math.min(b-.20,x+glaze/2);
   windows(w,"display"+i,aa,bb,.59,2.66,row.kind==="redMarket"?2:3,i%2?"glass2":"smokeGlass","zinc");
   if(w.lod!=="far")w.wall("shopTransom"+i,"metalShopTransom","fadedZincRoof",aa,bb,2.14,2.205,.081);
  }
  // The door-like pane is exterior cladding only. Its placement and clearance are
  // kept within the visible bay, and no plausible access metadata is assumed.
  const door=a+span*row.side,pl=door-.36,pr=door+.36;
  w.wall("storeLeaf"+i,"exteriorRetailGlazing",opaque?"baseGray":"glass2",pl,pr,.16,2.12,.091);
  if(w.lod!=="far"){
   w.wall("doorEdgeLeft"+i,"paintedMetalFrame","zinc",pl-.046,pl+.034,.14,2.18,.098);
   w.wall("doorEdgeRight"+i,"paintedMetalFrame","zinc",pr-.034,pr+.046,.14,2.18,.098);
  }
  w.solid("bayPier"+i,"projectingSteelBayPier","terra",Math.max(.061,row.a+.035),1.53,.115,2.98,.117);
  if(row.kind==="redMarket")sign(w,"visibleMarketWord","МАРКЕТ",mid,3.09,span*.78,.44,"chalk",.166);
 }
}
function orangePavilion(w:FrontWall) {
 const l=w.length;
 w.wall("orangeCompositeSkin","enameledCompositePanel","storeOrange",0,l,.14,w.top-.07,.035);
 w.solid("orangeCap","widePaintedBoxFascia","storeOrange",l*.5,w.top-.245,l-.023,.45,.181);
 if(w.edge===2){
  // The orange block's pronounced large dark portal is a single recognizable
  // cut in the color with an orange apron below its central glazed transom.
  w.wall("pavilionRecess","shadowedPublicDisplayFrame","shopCharcoal",l*.24,l*.79,.105,2.30,.058);
  windows(w,"publicDarkTransom",l*.276,l*.768,1.31,2.20,4,"glass2","shopCharcoal");
  w.wall("orangeApron","solidPanelBeneathDisplay","storeOrange",l*.38,l*.707,.113,1.30,.082);
  for(const [i,[a,b]] of [[.267,.373],[.710,.772]].entries())
   w.wall("shopReturn"+i,"darkDisplayReturn","smokeGlass",l*a!,l*b!,.12,1.31,.074);
 }
 if(w.lod!=="far"){
  for(const y of [.55,1.14,1.71,2.29])
   w.wall("claddingLap"+y.toString().replace(".","p"),"compositePanelJoint","terra",w.edge===2?.06:0,w.edge===2?l*.23:l,y,y+.015,.044);
  if(w.edge===2)for(let i=1;i<=2;i++){
   const x=l*(.79+.063*i);w.wall("orangeReturnSeam"+i,"compositePanelJoint","terra",x,x+.018,.22,2.46,.050);
  }
 }
}
export const retailTwoA=observedFrontage(input as unknown as VerifiedSource,{
 heading:"Торговый корпус №2А · юго-восток",category:"Магазины",
 description:"Два исходных объёма на улице Суворова: отдельный оранжевый павильон с тёмной витриной и серый ряд с красными стойками, разными витринами и видимой надписью «Маркет». Закрытые фасады не выдумывались.",
 witnesses:["1408456928_649029981_23_1759222369","1408455753_649027152_23_1759222372",...southTwoAEvidence.mainStations,southTwoAEvidence.reliefComparison],mainInk:"baseGray",base:"seamConcrete",roof:"roof",
 draw(w,mode) {
  if(mode==="archive")return;
  if(w.part===shortWing){orangePavilion(w);return;}
  if(w.part!==tallWing)return;
  if(w.edge===0){tallPublicRow(w);return;}
  if(drawSouthTwoA(w))return;
  // Gray metal return seen in the gap between the blocks; the rear stays neutral.
  w.solid("returnCoping","flatMetalRoofEdge",w.edge===5?"terra":"fadedZincRoof",w.length/2,w.top-.096,w.length-.017,.161,.082);
  if(w.edge===5&&w.lod!=="far")for(let i=1;i<=4;i++){
   const x=w.length*i/5;w.wall("returnSheet"+i,"foldedMetalCladdingSeam","seamConcrete",x-.014,x+.014,.48,3.73,.019);
  }
 }
});
