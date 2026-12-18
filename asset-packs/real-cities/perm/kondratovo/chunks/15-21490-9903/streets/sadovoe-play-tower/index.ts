import type {Ink, Survey, XYZ, XZ} from "../../../../../../construction/observed-model";
import type {AreaTile} from "../../../../area/types";

/** A specific public fixture at the Sadovoe drive, not the playground POI centre.
 * The two roof bays, red chute and green access are visible together in the saved
 * road views. Matching the fixed chute toe on opposite sides conveys placement
 * more reliably than the POI, which is eight metres away. No surrounding yard
 * polygon or unknown route is interpolated from the reconstructed fixture. */
export const sadovoePlayTowerEvidence={
 tile:"15/21490/9903",poi:"1551111855",poiCenter:[-165.76,-116.61],
 sourceRoads:["18975695","10663828"],
 nearestOtherAsset:"1478183",
 roofCenters:[[-173.42,-118.29],[-174.84,-116.50]],
 slideToe:[-175.50,-120.30],
 observations:[
  "1408390141_649011051_23_1691911490",
  "1408394621_649009804_23_1759223672",
  "1408394317_649012802_23_1759223663",
 ],
 positionUncertaintyM:1.55,
} as const;
export const sadovoePlayTowerCell="x-2-z-2";
const [a,b]=sadovoePlayTowerEvidence.roofCenters;
const span=Math.hypot(b[0]-a[0],b[1]-a[1]);
const along:XZ=[(b[0]-a[0])/span,(b[1]-a[1])/span],cross:XZ=[along[1],-along[0]];
const tag="sadovoe.play1551111855.";
const floor=.019,deck=1.27,eave=2.74,ridge=3.12;
const p=(u:number,h:number,v:number):XYZ=>[a[0]+u*along[0]+v*cross[0],h,a[1]+u*along[1]+v*cross[1]];
const n=(u:number,h:number,v:number):XYZ=>[u*along[0]+v*cross[0],h,u*along[1]+v*cross[1]];
function box(s:Survey,id:string,kind:string,ink:Ink,u:number,h:number,v:number,w:number,y:number,d:number){
 s.box(tag+id,kind,ink,p(u,h,v),along,cross,w,y,d);
}
function tube(s:Survey,id:string,kind:string,ink:Ink,u1:number,h1:number,v1:number,u2:number,h2:number,v2:number,r:number){
 s.rod(tag+id,kind,ink,p(u1,h1,v1),p(u2,h2,v2),r,r,s.lod==="near"?7:s.lod==="mid"?5:4);
}
function bay(s:Survey,base:number,letter:string){
 const key="roof"+letter+".";
 for(const u of [-.50,.50])for(const v of [-.48,.48])box(s,key+"post","playTowerUpright","storefrontGreen",base+u,(floor+eave)/2,v,.093,eave-floor,.093);
 box(s,key+"platform","elevatedPlayDeck","shopWalnut",base,deck-.055,0,1.10,.115,1.05);
 const w=.69,d=.67;
 for(const sign of [-1,1]){
  const side=w*sign;
  s.quad(tag+key+"pitch","paintedPlayCanopy","red",
   p(base+side,eave,-d),p(base,ridge,-d),p(base,ridge,d),p(base+side,eave,d),n(sign*.38,.69,0));
  s.quad(tag+key+"under","playCanopyUnderside","rust",
   p(base+side,eave-.024,-d),p(base,ridge-.024,-d),p(base,ridge-.024,d),p(base+side,eave-.024,d),n(sign*-.38,-.69,0));
  box(s,key+"eave","canopyEave","red",base+side,eave-.012,0,.033,.039,2*d);
  if(s.lod==="near"){
   for(const v of [-.43,-.22,0,.22,.43]){
    tube(s,key+"rib","canopyShallowRib","rust",base+side,eave+.003,v,base,ridge+.003,v,.008);
   }
  }
 }
 for(const v of [-d,d]){
  // Cut the shallow central arch out of the yellow front gable rather than
  // filling the entire canopy volume. Subdivide only the short curved arch.
  const cuts=s.lod==="near"?[-w,-.32,-.24,-.12,0,.12,.24,.32,w]:[-w,-.32,0,.32,w];
  const y0=(u:number)=>eave-.047+(Math.abs(u)<.32?.16*Math.sqrt(1-(u/.32)**2):0);
  const y1=(u:number)=>ridge-(ridge-eave)*Math.abs(u)/w-.014;
  const facing=n(0,0,Math.sign(v));
  for(let i=1;i<cuts.length;i++){
   const l=cuts[i-1]!,r=cuts[i]!;
   s.quad(tag+key+"arch","yellowArchedCanopyFascia","yellow",
    p(base+l,y0(l),v),p(base+r,y0(r),v),p(base+r,y1(r),v),p(base+l,y1(l),v),facing);
  }
  if(s.lod!=="far"&&letter==="b"&&v>0){
   tube(s,key+"lintel","deckGuardRail","zinc",base-.49,deck+.71,v*.73,base+.49,deck+.71,v*.73,.029);
  }
 }
 // The apertures for the real chute and access stay open on the foreground bay.
 if(letter==="b"){
  box(s,key+"panel","paintedTowerGuard","storefrontGreen",base,deck+.31,.452,.96,.46,.045);
  box(s,key+"panelEnd","paintedTowerGuard","storeOrange",base+.48,deck+.31,0,.046,.46,.70);
 }else{
  for(const u of [-.47,.47]){
   box(s,key+"lowChuteSide","paintedChuteShoulder","storeOrange",base+u,deck+.32,-.475,.19,.56,.056);
  }
 }
}
function bridge(s:Survey){
 // Deck and rails finish in the bearing overlap, not against an air gap.
 box(s,"bridge.deck","linkDeck","shopWalnut",span/2,deck-.059,0,span-1.04,.119,.66);
 const r=s.lod==="far"?.023:.025;
 for(const v of [-.345,.345]){
  tube(s,"bridge.topRail","linkHandrail","storefrontGreen",.46,deck+.65,v,span-.46,deck+.65,v,r);
  tube(s,"bridge.lowerRail","linkHandrail","storefrontGreen",.46,deck+.18,v,span-.46,deck+.18,v,r);
  if(s.lod!=="far")for(let i=0;i<5;i++){
   const u=.49+(span-.98)*i/4;
   tube(s,"bridge.baluster","linkBaluster","zinc",u,deck+.11,v,u,deck+.65,v,.014);
  }
 }
}
const toe=sadovoePlayTowerEvidence.slideToe;
const tue=(toe[0]-a[0])*along[0]+(toe[1]-a[1])*along[1];
const tve=(toe[0]-a[0])*cross[0]+(toe[1]-a[1])*cross[1];
function chute(s:Survey){
 // The sheet has a flatter entry, main descent, flared runout, and continuous
 // rolled sides. Each pair of consecutive section vertices shares the same
 // sample, avoiding tiny visible cracks under glancing street-level views.
 const path:readonly (readonly [number,number,number])[]=s.lod==="far"?[[0,deck,.29],[.60,.65,.29],[.88,.17,.34],[1,.09,.38]]:
 [[0,deck,.28],[.13,deck-.025,.29],[.25,1.05,.29],[.68,.54,.30],[.83,.24,.33],[.93,.105,.36],[1,.09,.38]];
 const q=(t:number,h:number,side:number,w:number):XYZ=>p(t*tue+side*w,h,-.49+(tve+.49)*t);
 for(let i=1;i<path.length;i++){
  const [ta,ha,wa]=path[i-1]!,[tb,hb,wb]=path[i]!;
  s.quad(tag+"chute.sheet","formedMetalPlayChute","red",q(ta,ha,-1,wa),q(ta,ha,1,wa),q(tb,hb,1,wb),q(tb,hb,-1,wb),[0,1,0]);
  s.quad(tag+"chute.bottom","chuteUnderSheet","terra",q(ta,ha-.028,1,wa),q(ta,ha-.028,-1,wa),q(tb,hb-.028,-1,wb),q(tb,hb-.028,1,wb),[0,-1,0]);
  for(const side of [-1,1]){
   const la=.112-.068*ta,lb=.112-.068*tb,normal=n(side,0,0);
   s.quad(tag+"chute.rolledSide","formedSlideSide","red",q(ta,ha-.028,side,wa),q(tb,hb-.028,side,wb),
    q(tb,hb+lb,side,wb+.026),q(ta,ha+la,side,wa+.026),normal);
   if(s.lod==="near")s.rod(tag+"chute.edgeFold","slideRolledEdge","storeOrange",q(ta,ha+la,side,wa+.025),q(tb,hb+lb,side,wb+.025),.017,.017,5);
  }
 }
 // This short double support sits below the exiting flare, never a plate
 // suspended at the white curb. No installation hardware inferred at Far.
 if(s.lod!=="far")for(const side of [-.24,.24]){
  tube(s,"chute.toeFoot","chuteRunoutSupport","storefrontGreen",tue+side,floor,tve+.085,tue+side,.105,tve+.085,.028);
 }
}
function greenAccess(s:Survey){
 // The inclined access is a green framed climb face between the low ground
 // and the deck; spaced tread faces leave the observed green openings.
 const start=.465,end=1.535,high=deck-.015;
 const low=.055,half=.305;
 for(const u of [-half,half]){
  tube(s,"access.frame","greenAccessRail","storefrontGreen",u,high,start,u,low,end,.043);
  if(s.lod!=="far")tube(s,"access.return","inclinedHandrail","storefrontGreen",u,high+.43,start,u,low+.50,end,.025);
 }
 const count=s.lod==="near"?8:s.lod==="mid"?6:4,dd=end-start;
 for(let i=0;i<count;i++){
  const t=(i+1)/(count+1),v=start+dd*t,h=high+(low-high)*t;
  box(s,"access.treads","greenClimbTread",i%3===0?"faceGreen":"storefrontGreen",0,h,v,.58,.051,s.lod==="far"?.12:.082);
 }
 if(s.lod!=="far"){
  const startU=span-.15;
  for(const u of [startU-.24,startU+.24])tube(s,"ladder.upright","blueAccessRail","darkBlue",u,floor,-.72,u,deck+.51,-.47,.027);
  for(let j=1;j<=6;j++){
   const k=j/7;
   tube(s,"ladder.tread","accessLadderRung","zinc",startU-.24,deck*k,-.72+.25*k,startU+.24,deck*k,-.72+.25*k,.023);
  }
 }
}
/** Draw once in the actual game cell; static and streamed paths consume the
 * same model. Archive and public route availability are required. No pavement,
 * parking, yard area, photograph or building geometry are copied here. */
export function drawSadovoePlayTower(s:Survey,tiles:readonly AreaTile[],cell?:string):number{
 if(cell!==undefined&&cell!==sadovoePlayTowerCell)return 0;
 const t=tiles.find(q=>q.available&&q.key===sadovoePlayTowerEvidence.tile);
 if(!t?.streets.some(q=>q.id==="3873461"&&q.kind==="green"))return 0;
 bay(s,0,"a");bay(s,span,"b");bridge(s);chute(s);greenAccess(s);
 return 1;
}
