import {drawScGravelBay} from "./public-shoulder-parking";
import {drawScCourtApron} from "./public-court-parking";
import {drawScCourtPines} from "./public-court-pines";
import type {Survey,Ink,XYZ,XZ} from "../../../../../../construction/observed-model";

/** Located between original road 7084717 and 2293599. The mapped public-playground
 * marker denotes the facility, not the centre of its slide. Individual equipment
 * coordinates below come from separate public image rays; no imagery, vehicles or
 * people are included. Views were captured in 2023; do not treat them as present-day inventory. */
export const scCourtEvidence={
 marker:"2047304150",point:[33.98,-263.31],roadIds:["7084717","2293599"],
 markers:["645729","645730"],captureYear:2023,xyUncertaintyM:2.2,stage:"partial-photo-study",
 stations:["1408414330_649026242_23_1691909133","1408411771_649026186_23_1691909084","1408414426_649024524_23_1691909128","1408411998_649023783_23_1691909079","1408411998_649023244_23_1691909077","1408414491_649023884_23_1691909127","1408413244_649028095_23_1691909141","1408412702_649028050_23_1691909143","1408412863_649021650_23_1691909070","1408413883_649021672_23_1691909067"],
} as const;
export const scCourtAssets={
 // East and west observers on opposite roads, corroborated by the southern pair.
 // A 1.8 m largest horizontal residual is carried into the evidence, not silently snapped to POI.
 slide:[34.4,-287.92],pavilion:[28.57,-295.01],swing:[42.00,-268.42],sand:[35.32,-268.53],bench:[32.27,-271.97],
 hoops:[30.0,-264.53],horizontalBars:[42.0,-262.41],
} as const;
export const southCentralCourtCells=["x0-z-3","x0-z-4"] as const;
const s0="sc.court2047304150",E:XZ=[1,0],N:XZ=[0,1];
const cell=(x:number,z:number)=>"x"+Math.floor(x/96)+"-z"+Math.floor(z/96);
const y=(p:XZ,h:number):XYZ=>[p[0],h,p[1]];
const blend=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
/** Near frame members and rods have volume; distant pavilions keep the eaves,
 * platform, legs and tread as silhouettes instead of solid block substitutes. */
function rect(s:Survey,id:string,part:string,ink:Ink,x:number,h:number,z:number,w:number,l:number,d:number){
 s.box(s0+"."+id,part,ink,[x,h,z],E,N,w,l,d);
}
function roof(s:Survey,id:string,x:number,z:number,bottom:number,peak:number,w:number,depth:number,ink:Ink) {
 const pt=(a:number,b:number,h:number):XYZ=>[x+a,h,z+b];
 for(const sign of [-1,1]){
  const lo=w/2*sign,far=depth/2;
  s.quad(s0+"."+id+".roof","paintedRidgeRoof",ink,pt(lo,-far,bottom),pt(0,-far,peak),pt(0,far,peak),pt(lo,far,bottom),[sign*(peak-bottom),w*.5,0]);
  s.quad(s0+"."+id+".eave","timberEave","shopWalnut",pt(lo,-far,bottom),pt(lo,far,bottom),pt(lo,far,bottom-.055),pt(lo,-far,bottom-.055),[sign,0,0]);
  if(s.lod==="near")for(const a of [-far,0,far])s.rod(s0+"."+id+".rafter","roofRafter","creamSlat",pt(lo,a,bottom-.055),pt(0,a,peak-.055),.047,.047,5);
 }
}
function timberSlide(s:Survey){
 const [x,z]=scCourtAssets.slide;
 for(const u of [-.67,.67])for(const v of [-.68,.68])rect(s,"slide.post","timberUpright","shopWalnut",x+u,1.42,z+v,.12,2.84,.12);
 rect(s,"slide.floor","raisedPlayDeck","creamSlat",x,1.36,z,1.62,.135,1.62);
 roof(s,"slide",x,z,2.86,3.2,2.19,2.04,"terra");
 const run=[[z-.80,1.40],[z-1.10,1.36],[z-2.56,.46],[z-3.10,.28],[z-3.40,.26]] as const;
 // Real curved sheet chute exits south rather than a single plank floating at deck height.
 for(let i=1;i<run.length;i++){let [za,ha]=run[i-1]!,[zb,hb]=run[i]!;
  s.quad(s0+".slide.chute","metalPlaySlide","zinc",[x-.36,ha,za],[x+.36,ha,za],[x+.36,hb,zb],[x-.36,hb,zb],[0,1,0]);
  for(const a of [-1,1])s.quad(s0+".slide.edge","rolledSlideEdge","zinc",[x+a*.35,ha,za],[x+a*.35,hb,zb],[x+a*.385,hb+.095,zb],[x+a*.385,ha+.095,za],[a,0,0]);}
 if(s.lod!=="far"){
  for(const sign of [-1,1]){s.rod(s0+".slide.stile","accessLadder","shopWalnut",[x+sign*.37,.03,z+1.66],[x+sign*.37,1.97,z+.83],.045,.045,5);
   s.rod(s0+".slide.side","panelRail","shopWalnut",[x+sign*.66,1.97,z-.65],[x+sign*.66,1.97,z+.65],.055,.055,5);}
  for(let i=1;i<=5;i++){const t=i/6;s.rod(s0+".slide.rungs","ladderTread","creamSlat",[x-.37,1.4*t,z+1.66-.80*t],[x+.37,1.4*t,z+1.66-.80*t],.041,.041,6);}
 }
}
function playHut(s:Survey){
 const [x,z]=scCourtAssets.pavilion;for(const dx of [-.96,.96])for(const dz of [-.84,.84])rect(s,"hut.post","timberUpright","shopWalnut",x+dx,.97,z+dz,.10,1.94,.10);
 roof(s,"hut",x,z,1.98,2.44,2.45,2.11,"terra");rect(s,"hut.seat","timberSeat","creamSlat",x,.44,z+.55,1.84,.105,.35);
 for(const sign of [-1,1])rect(s,"hut.leg","seatSupport","shopWalnut",x+sign*.68,.235,z+.55,.14,.47,.21);
}
function playSwing(s:Survey){
 const [x,z]=scCourtAssets.swing;for(const end of [-1,1]){
 const zz=z+1.28*end;for(const side of [-1,1])s.rod(s0+".swing.A","tubularSwingFrame","blue",[x+side*.88,.04,zz+end*.36],[x,2.04,zz],.042,.042);
 if(s.lod==="near")s.rod(s0+".swing.tie","frameCrossTie","blue",[x-.48,.95,zz+end*.19],[x+.48,.95,zz+end*.19],.027,.027,6);
 }
 s.rod(s0+".swing.beam","swingTopBar","frame",[x,2.04,z-1.33],[x,2.04,z+1.33],.055,.055);
 for(const side of [-1,1])s.rod(s0+".swing.hangers","swingHanger","zinc",[x,.50,z+side*.26],[x,2.02,z+side*.40],.018,.017,s.lod==="near"?7:5);
 rect(s,"swing.seat","suspendedSeat","red",x,.49,z,.36,.078,.56);
}
function playSand(s:Survey){
 const [x,z]=scCourtAssets.sand;rect(s,"sandbox.fill","dryPlaySurface","mustardPanel",x,.06,z,2.50,.11,1.91);
 for(const a of [-1,1]){rect(s,"sandbox.rim","woodSandboxRim","shopWalnut",x+a*1.29,.135,z,.10,.26,2.03);
  rect(s,"sandbox.rim","woodSandboxRim","warmBand",x,.135,z+a*.98,2.53,.26,.11);}
}
function playBench(s:Survey){
 const [x,z]=scCourtAssets.bench;for(const a of [-1,1]){rect(s,"bench.support","benchSupport","black",x+a*.68,.24,z,.095,.48,.41);rect(s,"bench.stile","benchBackSupport","black",x+a*.68,.68,z-.2,.063,.48,.07);}
 rect(s,"bench.slat","publicTimberSeat","shopWalnut",x,.48,z,1.96,.08,.42);
 for(const h of [.72,.88])rect(s,"bench.back","publicBenchSlat","shopWalnut",x,h,z-.22,1.96,.108,.055);
}
function playBars(s:Survey) {
 const [x,z]=scCourtAssets.horizontalBars;
 for(const a of [-1,1]){s.rod(s0+".bars.posts","playFramePost","storefrontGreen",[x+a*.72,.02,z],[x+a*.72,1.90,z],.05,.05);
  s.rod(s0+".bars.end","playFramePost","blue",[x+a*.72,.02,z+1.62],[x+a*.72,1.90,z+1.62],.05,.05);
  s.rod(s0+".bars.beam","climbingTopRail","yellow",[x+a*.72,1.90,z],[x+a*.72,1.90,z+1.62],.042,.042);}
 for(let i=0;i<5;i++)s.rod(s0+".bars.rung","climbingTopRung","zinc",[x-.72,1.88,z+i*.4],[x+.72,1.88,z+i*.4],.032,.032,s.lod==="near"?7:5);
}
function playHoops(s:Survey){
 const [x,z]=scCourtAssets.hoops;const n=s.lod==="near"?9:5;
 for(const a of [-.44,.44]){let last:XYZ=[x-.87,.035,z+a];for(let j=1;j<=n;j++){
  const t=Math.PI*j/n,p:XYZ=[x-.87*Math.cos(t),.035+.77*Math.sin(t),z+a];
  s.rod(s0+".hoops.arch","lowPlayArch","storefrontGreen",last,p,.038,.038,5);
  if(j===Math.floor(n/2))s.rod(s0+".hoops.link","archRung","storefrontGreen",[p[0],p[1],z-.44],[p[0],p[1],z+.44],.035,.035,5);
  last=p;}}
}
const eq=[["slide",timberSlide],["pavilion",playHut],["swing",playSwing],["sand",playSand],["bench",playBench],["hoops",playHoops],["horizontalBars",playBars]] as const;
const west=(z:number)=>26.9+(z+303)*.057,east=(z:number)=>40.6+(z+303)*.102;
export const scYardBounds=[west(-303),-303,east(-250.8),-250.8] as const;
function ground(s:Survey,z0:number,z1:number){
 const quad=(key:string,ink:Ink,z0:number,z1:number)=>s.quad(s0+"."+key,"photographedYardGround",ink,[west(z0),.009,z0],[east(z0),.009,z0],[east(z1),.009,z1],[west(z1),.009,z1],[0,1,0]);quad("ground","vergeDirtTread",z0,z1);
 // Grass survives away from frequent runs and feet, in irregular islands. We do
 // not reproduce exact blades or invent continuous asphalt over this sandy play space.
 const patches:readonly [number,number,number,number][]=[[30.1,-298.6,2.0,1.7],[36.3,-299.8,2.2,1.8],[29.5,-292.2,1.35,1.1],[39,-292.8,1.8,1.3],[37.6,-281.4,2.0,1.3],[31.7,-279,2.1,1.8],[37.8,-274.1,1.4,.95],[35.8,-260.1,1.6,1.5],[39.9,-255.6,2,.9],[31.6,-254.4,1.3,1.1],[41.4,-279.5,1.0,1.6]];
 for(const [x,z,rx,rz] of patches){if(z<z0||z>=z1)continue;const stamps=s.lod==="far"?3:s.lod==="mid"?12:25;
  // Dry turf dissolves into small clumps rather than a lawn-shaped painted disc.
  for(let t=0;t<stamps;t++){
   const k=t*.61803398875,a=k*2*Math.PI+z*.23,rho=.91*Math.sqrt(t/stamps),
    cx=x+Math.sin(a)*rho*rx,cz=z+Math.cos(a)*rho*rz,sz=(s.lod==="far"?.36:.36+.19*Math.sin(t*7.6))*(1-.48*rho);
   const C:XYZ=[cx,.014,cz],tint:Ink=t%4===0?"roadsideTurf":"vergeAutumnLeaf",n=5;
   const ring=Array.from({length:n},(_,i):XYZ=>{const ang=i*2*Math.PI/n+.35*t;return [cx+rx*sz*Math.cos(ang),.014,cz+rz*sz*Math.sin(ang)];});
   for(let i=0;i<n;i++)s.tri(s0+".groundTuft","patchyCourtyardTurf",tint,C,ring[i]!,ring[(i+1)%n]!,[0,1,0]);
  }}
}
const boards:readonly Ink[]=["red","roadPaintBrightYellow","blue","creamSlat","storefrontGreen","creamSlat"];
function pickets(s:Survey,a:XZ,b:XZ,index:number){
 const l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<.4)return;const dir:XZ=[(b[0]-a[0])/l,(b[1]-a[1])/l],perp:XZ=[-dir[1],dir[0]],base=s0+".fence"+index;
 for(const h of [.27,.57])s.box(base+".rail","playgroundFenceRail","shopWalnut",y(blend(a,b,.5),h),dir,perp,l,.055,.05);
 if(s.lod==="far")return;const count=Math.max(1,Math.floor(l/.153)),half=Math.min(.056,l/(count*2));
 for(let k=0;k<count;k++){const p=blend(a,b,(k+.5)/count),ink=boards[(k+index*3)%boards.length]!,h=.73+.018*((k+index)%3);
  const x=(t:number,u:number):XYZ=>[p[0]+dir[0]*t,u,p[1]+dir[1]*t];
  s.quad(base+".pickets","paintedWoodPickets",ink,x(-half,.04),x(half,.04),x(half,h),x(-half,h),[perp[0],0,perp[1]]);
  s.quad(base+".pickets","paintedWoodPickets",ink,x(-half,.04),x(-half,h),x(half,h),x(half,.04),[-perp[0],0,-perp[1]]);}
}
export function drawSouthCentralCourt(s:Survey,onlyCell?:string){
 const on=(x:number,z:number)=>!onlyCell||cell(x,z)===onlyCell;
 if(on(64,-237))drawScGravelBay(s);
   if(on(31,-272)){drawScCourtPines(s);drawScCourtApron(s);}
 for(const [a,b] of [[-303,-288],[-288,-250.8]] as const){if(on(34,(a+b)/2))ground(s,a,b);}
 const westRuns=[[-302.65,-289.9],[-288,-278.8],[-276.9,-253.4]],eastRuns=[[-302.7,-288],[-288,-282.8],[-281.3,-275.9],[-274.0,-251.2]];
 // Only surveyed fence runs. Visible pedestrian interruptions stay open; no
 // inference about unobserved gates or access behind any nearby property.
 let i=0;for(const [g,runs] of [[west,westRuns],[east,eastRuns]] as const){
 for(const [za,zb] of runs){i++;const a=za!,b=zb!;if(on(g((a+b)/2),(a+b)/2))pickets(s,[g(a),a],[g(b),b],i);}}
 if(on(34,-303))pickets(s,[west(-303)+1.2,-303],[east(-303),-303],12);
 if(on(34,-250.8)){pickets(s,[west(-250.8),-250.8],[37.4,-250.8],13);pickets(s,[39.4,-250.8],[east(-250.8),-250.8],14);}
 for(const [name,fn] of eq){const [x,z]=scCourtAssets[name];if(on(x,z))fn(s);}
}
