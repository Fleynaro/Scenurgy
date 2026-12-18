import type {Survey,XYZ,XZ,Ink} from "../../../../../../construction/observed-model";
import source from "./source.json";
import geometry from "./court.generated.json";

type Box=readonly [number,number,number,number];
type Geometry=Readonly<Partial<Record<"path"|"gravel"|"lawn"|"wornFloor",readonly number[][][]>>>;
const cells=geometry.cells as Readonly<Record<string,Geometry>>;
export const sadovoeSmallPlayCourtSource=source, sadovoeSmallPlayCourtGeometry=geometry;
const bounds:Record<string,Box>={};
for(const [id,g] of Object.entries(cells)){
 const p=Object.values(g).flat(2),xs=p.map(t=>t[0]!),zs=p.map(t=>t[1]!);
 bounds[id]=[Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)];
}
export const sadovoeSmallPlayCourtBounds=Object.freeze(bounds);
const key="kondratovo.sadovoe.tealPlayCourt";
const up:XYZ=[0,1,0];
const tint:Record<string,readonly [number,Ink,string]>={
 path:[.052,"footwayLinkPaving","mappedCourtFootway"],gravel:[.020,"vergeDirtTread","observedGravelCourtApron"],
 lawn:[.011,"roadsideTurf","photoFittedPlayLawn"],wornFloor:[.012,"vergeDirtTread","wornEarthUnderExistingPlayEquipment"],
};
const meter=(p:readonly number[]):XZ=>[p[0]!,p[1]!];
const cellAt=(x:number,z:number)=>"x"+Math.floor(x/96)+"-z"+Math.floor(z/96);
const green:Ink="weatheredTealRoof",red:Ink="red",yellow:Ink="roadPaintFadedYellow",blue:Ink="darkBlue";
const upsert=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
function buildFixture(s:Survey,f:typeof source.plantingFixtures[number]){
 const A=meter(f.at),theta=f.yaw*Math.PI/180,u:XZ=[Math.cos(theta),Math.sin(theta)],n:XZ=[-u[1],u[0]],tag=key+"."+f.kind;
 const at=(x:number,y:number,z:number):XYZ=>[A[0]+x*u[0]+z*n[0],y,A[1]+x*u[1]+z*n[1]];
 const post=(part:string,a:XYZ,b:XYZ,r:number,ink:Ink)=>s.rod(tag+"."+part,part,ink,a,b,r,r,s.lod==="near"?8:5);
 const box=(part:string,ink:Ink,x:number,y:number,z:number,w:number,h:number,de:number)=>
  s.box(tag+"."+part,part,ink,at(x,y,z),u,n,w,h,de);
 if(f.kind==="slide"){
  for(const x of [-.59,.59])for(const z of [-.53,.53])
   post("paintedPost",at(x,.02,z),at(x,f.h-.16,z),.053,green);
  box("raisedPlayDeck",red,0,1.14,0,1.28,.114,1.15);
  for(const z of [-.47,.47]){
   post("tealTopRail",at(-.59,2.1,z),at(.59,2.1,z),.045,green);
   for(const x of [-.26,0,.26])post("tealSpindle",at(x,1.24,z),at(x,2.1,z),.019,green);
  }
  const chute=[[.56,1.2],[1.0,1.17],[1.32,.93],[1.72,.44],[2.12,.242],[2.41,.215]] as const;
  const cheek:XYZ=[n[0],0,n[1]];
  for(let i=1;i<chute.length;i++){
   const [a,b]=chute[i-1]!,[c,d]=chute[i]!;
   s.quad(tag+".chute","moldedSlideChute",red,at(a,b,-.24),at(c,d,-.24),at(c,d,.24),at(a,b,.24),up);
   for(const side of [-1,1])s.quad(tag+".lip","slideRaisedCheek",red,at(a,b,.24*side),at(c,d,.24*side),at(c,d+.10,.24*side),at(a,b+.10,.24*side),[cheek[0]*side,0,cheek[2]*side]);
  }
  for(const z of [-.265,.265])post("lowClimbLadderRail",at(-1.22,.038,z),at(-.62,1.65,z),.035,green);
  for(let j=1;j<=6;j++){
   const k=j/7;
   post("ladderRung",at(-1.22+.60*k,.05+1.12*k,-.255),at(-1.22+.60*k,.05+1.12*k,.255),.025,blue);
  }
 }else if(f.kind==="canopy"){
  const h=f.h,r=1.00,count=s.lod==="near"?16:10;
  post("mushroomPaintedPost",at(0,.01,0),at(0,h+.16,0),.064,"warmBand");
  const color:readonly Ink[]=["shutterBuff","roadPaintFadedYellow","weatheredTealRoof","shutterBuff","salmonPanel"];
  for(let j=0;j<count;j++){
   const a=j/count*Math.PI*2,b=(j+1)/count*Math.PI*2;
   const disk=(t:number,d:number,Y:number):XYZ=>at(d*Math.cos(t),Y,d*Math.sin(t));
   const flat=(t:number)=>disk(t,r,h-.22+.014*Math.cos(t*4));
   s.tri(tag+".roof","paintedMushroomCanopy",color[j%color.length]!,at(0,h+.18,0),flat(a),flat(b),up);
   s.tri(tag+".roofUnder","canopyUnderside","shutterBuff",at(0,h+.163,0),flat(b),flat(a),[0,-1,0]);
  }
  for(const [x,z] of [[-.65,.30],[.61,.3]]){
   box("sandpitTimberEdge","shopWalnut",x!,.115,z!,.091,.23,1.38);

  }
  for(const z of [-.365,.958])box("sandpitTimberEdge","shopWalnut",.02,.115,z,1.26,.23,.081);
  box("sandpitFloor","vergeDirtTread",0,.032,.30,1.19,.06,1.28);
 }else if(f.kind==="seesaw"){
  post("seesawPivot",at(0,.025,0),at(0,.49,0),.055,red);
  box("seesawFoot","seamConcrete",0,.041,0,.80,.08,.28);
  post("seesawBeam",at(-1.6,.24,0),at(1.6,.76,0),.047,blue);
  for(const d of [-1,1]){
   const y=.50+d*.24;
   box("wornSeesawSeat","shutterBuff",d*1.41,y+.07,0,.38,.07,.29);
   post("seatHandle",at(d*1.19,y,0),at(d*1.19,y+.26,0),.025,green);
   post("seatGrip",at(d*1.19,y+.26,-.135),at(d*1.19,y+.26,.135),.021,yellow);
  }
 }else{
  const arch=f.kind==="arcClimber",d=arch?1.31:1.04,w=arch?.40:.48,count=s.lod==="near"?9:6,H=f.h;
  const P=(j:number,z:number)=>{const a=Math.PI*j/count;return at(Math.cos(a)*d,.045+H*Math.sin(a),z);};
  for(const z of [-w,w])for(let i=1;i<=count;i++)post("roundedClimbingRail",P(i-1,z),P(i,z),.036,arch?blue:green);
  for(let i=1;i<count;i++)post("climbingRung",P(i,-w),P(i,w),.026,arch?blue:green);
 }
}
function lowRail(s:Survey,world:XZ,i:number){
 const a=key+".lowGreenRail"+i,at=(x:number,y:number):XYZ=>[world[0]+x,y,world[1]+x*-.082];
 let p=at(-1.27,.018);
 for(const [x,y] of [[-1.27,.304],[-1.11,.456],[1.11,.456],[1.27,.304],[1.27,.018]]){
  const r=at(x!,y!);s.rod(a,"visibleLowPlayRail",green,p,r,.036,.036,s.lod==="near"?8:5);p=r;
 }
}
function backFence(s:Survey,cell?:string){
 const a=meter(source.existingSouthBoundary.line[0]!),b=meter(source.existingSouthBoundary.line[1]!);
 const len=Math.hypot(b[0]-a[0],b[1]-a[1]),u:XZ=[(b[0]-a[0])/len,(b[1]-a[1])/len],n:XZ=[-u[1],u[0]];
 for(let j=0;j<14;j++){
  const p=upsert(a,b,(j+.5)/14),q=upsert(a,b,j/14),span=len/14;
  if(cell&&cellAt(...p)!==cell)continue;
  const mix:Ink=j%5===3?"stone":"seamConcrete",id=key+".northSchoolFence944";
  s.box(id+".base","visibleBoundedConcreteFence",mix,[p[0],.833,p[1]],u,n,span-.083,1.67,.148);
  s.box(id+".upright","castFencePost","panelConcrete",[q[0],.870,q[1]],u,n,.123,1.74,.19);
  if(s.lod==="near")for(let h=.14;h<1.6;h+=.15)
   s.box(id+".castrib","horizontalConcreteRelief",j%4===0?"panelConcrete":"stone",[p[0]+n[0]*.073,h,p[1]+n[1]*.073],u,n,span-.14,.035,.029);
 }
}
export function drawSadovoeSmallPlayCourt(s:Survey,cell?:string,detailed=true){
 let surfaceTriangles=0,fixtures=0,rails=0;
 for(const id of cell!==undefined?[cell]:Object.keys(cells)){
  const g=cells[id];if(!g)continue;
  for(const kind of ["path","gravel","lawn","wornFloor"] as const){
   const [y,ink,part]=tint[kind]!,at=(p:readonly number[]):XYZ=>[p[0]!,y,p[1]!];
   for(const [a,b,c] of g[kind]??[]){
    if(!a||!b||!c)throw Error("Invalid triangulated Sadovoe play court");
    s.tri(key+"."+kind+"."+id,part,ink,at(a),at(b),at(c),up);surfaceTriangles++;
   }
  }
  if(!detailed||s.lod==="far")continue;
  for(const f of source.plantingFixtures){if(cellAt(...meter(f.at))!==id)continue;buildFixture(s,f);fixtures++}
  for(const [j,g] of source.frontRails.entries()){if(cellAt(...meter(g))!==id)continue;lowRail(s,meter(g),j);rails++;}
  backFence(s,id);
 }
 return {surfaceTriangles,fixtures,rails,noRoutingChange:true};
}