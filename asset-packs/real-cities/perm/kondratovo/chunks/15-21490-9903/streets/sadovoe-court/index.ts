import type {Survey,XZ,XYZ,Ink} from "../../../../../../construction/observed-model";
import type {AreaTile,CM,Shape} from "../../../../area/types";
import data from "./source.json";

/** This is the archived public sportground by the southwestern residential drive; not a
 * generic basketball-court template or a duplicate of the Krasava grounds. */
export const sadovoeCourtCell="x-2-z-2";
export const sadovoeCourtProof={tile:data.tile, sourceId:data.featureId, greenId:"3873461",
 references:data.views, sourceVertices:data.normalized, support: data.fixturePose as unknown as XZ} as const;
const floor=data.enuCM.map(([x,z])=>[x!/100,z!/100] as const),yFloor=.018;
const tag="sadovoe.court1478183.";
const up:XYZ=[0,1,0];
const p=([x,z]:XZ,y:number):XYZ=>[x,y,z];
function inside([x,z]:XZ,rings:readonly (readonly XZ[])[]){
 let hit=false;
 for(const ring of rings)for(let i=0;i<ring.length;i++){
  const a=ring[i]!,b=ring[(i+1)%ring.length]!;
  if(((a[1]>z)!==(b[1]>z))&&x<a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1]))hit=!hit;
 }
 return hit;
}
const fromCm=([x,z]:CM):XZ=>[x/100,z/100];
const meters=(a:XZ,b:XZ)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const at=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
export const sadovoeCourtAreaM2=Math.abs(floor.reduce((sum,a,i)=>{const b=floor[(i+1)%floor.length]!;return sum+a[0]*b[1]-b[0]*a[1];},0))*.5;
function paving(s:Survey){
 // Use the source shape including its skew; do not orthogonalize or move the real layout.
 s.quad(tag+"paving","mappedSportgroundPaving","pavement",p(floor[0]!,yFloor),p(floor[1]!,yFloor),p(floor[2]!,yFloor),p(floor[3]!,yFloor),up);
 for(let i=0;i<floor.length;i++){
  const a=floor[i]!,b=floor[(i+1)%floor.length]!;const dx=b[0]-a[0],dz=b[1]-a[1];
  s.quad(tag+"edge","courtPavingEdge","footwayLinkPaving",p(a,.003),p(b,.003),p(b,yFloor),p(a,yFloor),[-dz,0,dx]);
 }
}
/** Short historic paint remnants visible in the near corner, not standard lines spanning
 * the rest of the court. No readable text or copying a photograph onto a mesh. */
const traces:readonly {ink:Ink;segments:readonly XZ[]}[]=[
 {ink:"roadPaintFadedWhite",segments:[[-188.3,-121.57],[-185.37,-121.60],[-185.11,-121.97]]},
 {ink:"salmonPanel",segments:[[-188.16,-122.11],[-187.65,-122.85],[-183.87,-124.33],[-187.94,-124.68],[-188.39,-124.20]]},
 {ink:"roadPaintFadedYellow",segments:[[-183.90,-124.93],[-184.06,-125.56]]},
 {ink:"roadPaintFadedYellow",segments:[[-185.51,-125.31],[-185.80,-125.78]]},
];
function wear(s:Survey){
 let drawn=0;if(s.lod==="far")return drawn;
 for(const [j,line] of traces.entries())for(let i=1;i<line.segments.length;i++){
  const a=line.segments[i-1]!,b=line.segments[i]!,d=meters(a,b);
  const x=(a[1]-b[1])/d*.027,z=(b[0]-a[0])/d*.027;
  const piece=(v:XZ,k:number):XZ=>[v[0]+x*k,v[1]+z*k];
  const q=[piece(a,1),piece(b,1),piece(b,-1),piece(a,-1)] as const;
  if(!q.every(point=>inside(point,[floor])))continue;
  s.quad(tag+"fadedLine."+j,"observedFadedCourtPaint",line.ink,p(q[0],.0197),p(q[1],.0197),p(q[2],.0197),p(q[3],.0197),up);drawn++;
 }
 return drawn;
}
function board(s:Survey){
 const [x,z]=sadovoeCourtProof.support;const top=data.visibleBoardCenterHeight,along:XZ=[.99875,-.04998],normal:XZ=[along[1],-along[0]];
 s.rod(tag+"pole","basketSupport","roofCyan",[x,yFloor,z],[x,top+.13,z],.044,.039,s.lod==="near"?8:6);
 const B=(l:number,h:number,n:number):XYZ=>[x+along[0]*l+normal[0]*n,h,z+along[1]*l+normal[1]*n];
 // The plate and its side profile are visible at different camera bearings; uncertain
 // netting or a second set of equipment is intentionally not extrapolated.
 s.rod(tag+"support","basketBackboardMount","darkBlue",B(0,top-.24,0),B(0,top-.24,.103),.032,.029,6);
 s.box(tag+"backboard","basketballBackboard","blue",B(0,top,.123),along,normal,1.04,.73,.053);
 // The site-facing board is blue from the south and pale gray from the opposite station.
 // The southern crop resolves a small triangular support but not an intact ring or net.
 s.quad(tag+"boardFront","observedPaleBackboardFace","baseGray",
  B(-.511,top-.356,.094),B(.511,top-.356,.094),B(.511,top+.356,.094),B(-.511,top+.356,.094),[-normal[0],0,-normal[1]]);
 if(s.lod!=="far"){
  s.rod(tag+"supportBrace","basketBackboardBrace","darkBlue",B(.024,top-.39,.012),B(.19,top-.155,.164),.019,.015,5);
  s.box(tag+"plate","basketBackboardMountPlate","darkBlue",B(.04,top-.241,.089),along,normal,.134,.172,.022);
 }
}
const railEnd:readonly [XZ,XZ]=[[-191.06,-127.24],[-189.9,-107.87]];
function lowRail(s:Survey,green:readonly Shape[]){
 let runs=0;
 const rings=green.map(g=>g.rings.map(r=>r.map(fromCm)));
 const visible=(q:XZ)=>rings.some(r=>inside(q,r));
 const rail=Array.from({length:10},(_,i)=>at(railEnd[0],railEnd[1],i/9));
 for(let i=1;i<rail.length;i++){
  const a=rail[i-1]!,b=rail[i]!;
  if(![a,b,at(a,b,.5)].every(visible))continue;
  const k=s.lod==="near"?8:5;
  s.rod(tag+"lowRail","publicLawnRail","shutterBuff",p(a,.70),p(b,.70),.021,.021,k);
  s.rod(tag+"railPost","publicLawnRailPost","shutterBuff",p(a,.009),p(a,.70),.018,.018,k);
  if(i===rail.length-1||!visible(rail[i+1]!))s.rod(tag+"railPost","publicLawnRailPost","shutterBuff",p(b,.009),p(b,.70),.018,.018,k);
  runs++;
 }
 return runs;
}
/** Native source polygon embedded as four centimetre-quantized archive vertices because
 * the ordinary surface inventory omits landuse. Neighbouring road paths and both
 * tree clusters retain their previous ownership and are not redrawn here. */
export function drawSadovoeCourt(s:Survey,tiles:readonly AreaTile[],cell?:string){
 const none={sadovoeCourtAreaM2:0,sadovoeCourtBoards:0,sadovoeCourtRails:0,sadovoeCourtFadedLines:0};
 if(cell!==undefined&&cell!==sadovoeCourtCell)return none;
 const src=tiles.find(t=>t.available&&t.key===data.tile);
 const green=src?.streets.filter(f=>f.id===sadovoeCourtProof.greenId&&f.kind==="green").flatMap(f=>f.polys??[])??[];
 if(!green.length)return none;
 paving(s);board(s);
 return {sadovoeCourtAreaM2,sadovoeCourtBoards:1,sadovoeCourtRails:lowRail(s,green),sadovoeCourtFadedLines:wear(s)};
}
