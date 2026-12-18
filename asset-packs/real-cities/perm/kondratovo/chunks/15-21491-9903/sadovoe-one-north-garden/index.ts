import type {Survey,XYZ,Ink,XZ} from "../../../../../construction/observed-model";
import {deciduousCrown} from "../../../../../construction/multi-stem-deciduous";
import type {AreaTile} from "../../../area/types";
import source from "./source.json";
import geometry from "./walk.generated.json";

export const sadovoeOneNorthGardenSource=source, sadovoeOneNorthGardenGeometry=geometry;
export const sadovoeOneNorthGardenCells=["x3-z-5","x4-z-5"] as const;
type Surface="road"|"walk"|"curb";
const cells:Readonly<Record<string,Partial<Record<Surface,number[][][]>>>>=geometry.cells;
const inks={
 road:[.029,"roadWingTarmac","photographedNorthFrontLaneRim"],
 walk:[.063,"pavement","verifiedPublicEntryApproach"],
} as const satisfies Record<string,readonly [number,Ink,string]>;
const key="sadovoe.no1.northGarden",up:XYZ=[0,1,0];
const cellAt=(e:number,n:number)=>"x"+Math.floor(e/96)+"-z"+Math.floor(n/96);
const point=(p:readonly number[]):XZ=>[p[0]!,p[1]!];
function frame(a:XZ,b:XZ){
 const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),u:XZ=[dx/l,dz/l],n:XZ=[-u[1],u[0]];
 return {l,u,n};
}
function curb(s:Survey,a:XZ,b:XZ,j:number){
 const {u,n,l}=frame(a,b),tag=key+".curb";
 const at=(d:number,h:number,t:number):XYZ=>[a[0]+u[0]*d+n[0]*t,h,a[1]+u[1]*d+n[1]*t];
 const raised=.109+(j%8===4?.008:0);
 s.quad(tag+".face","publicConcreteCurbStreetFace","panelConcrete",at(0,.026,.057),at(l,.026,.057),at(l,raised,.057),at(0,raised,.057),[n[0],0,n[1]]);
 s.quad(tag+".top","bevelledCurbCrown",j%11===5?"stone":"sill",at(0,raised,.057),at(l,raised,.057),at(l,raised+.015,-.067),at(0,raised+.015,-.067),up);
 s.quad(tag+".rear","publicConcreteCurbRear","seamConcrete",at(0,.016,-.067),at(l,.016,-.067),at(l,raised+.015,-.067),at(0,raised+.015,-.067),[-n[0],0,-n[1]]);
}
/** The two visible repeated architectural porch forms are independently
 * tied to two archived thresholds. Retain the already-authored third. */
function porch(s:Survey,r:typeof source.porches[number]){
 const {u,n}=frame(point(r.a),point(r.b)),q=point(r.centre),id=key+".porch."+r.door,edge=r.width/2,d=r.depth;
 const at=(t:number,y:number,n0:number):XYZ=>[q[0]+u[0]*t+n[0]*n0,y,q[1]+u[1]*t+n[1]*n0];
 const box=(tag:string,role:string,ink:Ink,t:number,y:number,r0:number,w:number,h:number,d0:number)=>s.box(id+tag,role,ink,at(t,y,r0),u,n,w,h,d0);
 const side:XYZ=[n[0],0,n[1]],bot=2.58,eaves=4.31+(r.door==="2689873"?-.07:.02);
 s.tri(id+".gable","salmonPublicPorchGable","salmonPanel",at(-edge,eaves,d),at(edge,eaves,d),at(0,r.high,d),side);
 for(const sign of [-1,1]){
  const outer=sign*edge;
  box(".pier","salmonRaisedPorchPier","salmonPanel",sign*(edge-.18),1.33,d-.13,.36,2.60,.28);
  s.quad(id+".roof","paintedSlopingPorchRoof","fadedZincRoof",at(outer,eaves,.02),at(outer,eaves,d+.08),at(0,r.high+.045,d+.08),at(0,r.high+.045,.02),up);
  // Three dark spaces separated by solid lintels. Glass/room behind is not reconstructed.
  for(let j=0;j<3;j++){
   const height=3.0+j*.43;
   box(".inset","shadedPorchLouverOpening","shopCharcoal",sign*1.03,height,d-.10,1.58,.23,.041);
   box(".rail","horizontalPorchLouver","salmonPanel",sign*1.03,height+.20,d-.048,1.64,.177,.14);
  }
  box(".outerWeb","porchOuterVerticalStrip","salmonPanel",sign*(edge-.22),(bot+eaves)/2,d-.043,.35,eaves-bot,.16);
  // Widen just to either side of the original 1.57 m landing.
  box(".stepWing","observedLandingWing","stone",sign*1.145,.109,.466,.72,.218,.863);
 }
 box(".top","porchSolidCrossBeam","salmonPanel",0,2.725,d-.062,r.width,.36,.33);
 box(".spine","centralPorchMullion","salmonPanel",0,3.54,d-.051,.22,1.83,.24);
 box(".lowerStep","broadPublicEntranceLowerTread","stone",0,.055,1.167,r.width-.49,.11,.39);
}
function shrubs(s:Survey,[x,z,w,h]:readonly number[],i:number){
 if(x===undefined||z===undefined||w===undefined||h===undefined)return;
 const count=s.lod==="near"?7:s.lod==="mid"?5:3,id=key+".shrub"+i;
 for(let j=0;j<count;j++){
  const a=2.39996*j+.81*i,t=.24+w*.17*(j%3),brown:Ink="bark";
  const xx=x+Math.sin(a)*t,zz=z+Math.cos(a)*t*.63,y=h*(.34+.1*(j%6));
  if(j<4)s.rod(id+".stem","vergeShrubStem",brown,[x,.012,z],[xx,y,zz],.018,.009,s.lod==="near"?5:4);
  deciduousCrown(s,id,[xx,y,zz],[w*(.36+(j%3)*.035),h*.35,w*.32],a,
    j%5===3?"canopyFadedOchre":j%3===0?"canopyCool":"canopyOlive",true);
 }
}
function planter(s:Survey,[x,z]:XZ,i:number){
 const tag=key+".flowerPot"+i,r=.39-(i%3)*.027,count=s.lod==="near"?15:9;
 const at=(t:number,rr:number,h:number):XYZ=>[x+Math.cos(t)*rr,h,z+Math.sin(t)*rr];
 const pigment:Ink=i===1?"mustardPanel":i===2?"weatheredTealRoof":"weatheredGreenRoof";
 for(let j=0;j<count;j++){
  const a=j*2*Math.PI/count,b=(j+1)*2*Math.PI/count,n:XYZ=[Math.cos((a+b)*.5),0,Math.sin((a+b)*.5)];
  s.quad(tag+".paintedRing","repurposedLowPaintedPlanter",pigment,at(a,r-.04,.022),at(b,r-.04,.022),at(b,r,.205),at(a,r,.205),n);
  s.quad(tag+".rim","lowPlanterRim","shutterJoint",at(a,r,.205),at(b,r,.205),at(b,r-.052,.205),at(a,r-.052,.205),up);
  s.tri(tag+".soil","plantedDarkSoil","soil",[x,.191,z],at(a,r-.044,.191),at(b,r-.044,.191),up);
 }
 for(let j=0;j<(s.lod==="near"?10:6);j++){
  const a=j*2.39996+2.7*i,base=at(a,r*.51,.192),head=at(a,r*.63,.33+(j%4)*.03);
  s.rod(tag+".stem","flowerStem","leaf",base,head,.009,.005,4);
  if(j%3!==1){
   const u:XZ=[Math.cos(a),Math.sin(a)],v:XZ=[-u[1],u[0]];
   s.box(tag+".bloom","smallGardenFlower",i%2===0?"marketRoseFascia":"honey",head,u,v,.061,.021,.047);
  }
 }
}
function stones(s:Survey,[x,z]:XZ,i:number){
 for(let j=0;j<(s.lod==="near"?4:2);j++){
  const a=j*2.399+i*.92,e=x+Math.cos(a)*(.18+j*.04),n=z+Math.sin(a)*(.18+j*.04);
  const u:XZ=[Math.cos(a),Math.sin(a)],v:XZ=[-u[1],u[0]];
  s.box(key+".handLaidStone"+i,"smallGardeningBorderStone",j%3===0?"stone":"sill",[e,.041,n],u,v,.18+.026*j,.076,.124+j*.015);
 }
}
export function drawSadovoeOneNorthGarden(s:Survey,cell?:string){
 let triangles=0,sections=0,gardenMasses=0,pots=0,porches=0;
 for(const id of cell!==undefined?[cell]:sadovoeOneNorthGardenCells){
  const piece=cells[id];if(!piece)continue;
  for(const kind of ["road","walk"] as const){
   const [height,ink,part]=inks[kind],p=(v:readonly number[]):XYZ=>[v[0]!,height,v[1]!];
   for(const [a,b,c] of piece[kind]??[])if(a&&b&&c){s.tri(key+"."+kind+"."+id,part,ink,p(a),p(b),p(c),up);triangles++;}
  }
  for(const [i,[a,b]] of (piece.curb??[]).entries())if(a&&b){curb(s,point(a),point(b),i+(id==="x4-z-5"?36:0));sections++;}
  for(const p of source.porches)if(cellAt(...point(p.centre))===id){porch(s,p);porches++;}
  for(const [i,p] of source.shrubs.entries())if(cellAt(...point(p))===id){shrubs(s,p,i);gardenMasses++;}
  if(s.lod!=="far"){
   for(const [i,p] of source.potGroup.entries())if(cellAt(...point(p))===id){planter(s,point(p),i);pots++;}
   for(const [i,p] of source.ornamentalGroup.entries())if(cellAt(...point(p))===id)stones(s,point(p),i);
  }
 }
 return {triangles,sections,gardenMasses,pots,porches};
}
export function sadovoeOneNorthGardenTiles(tiles:readonly AreaTile[]):readonly AreaTile[]{
 const masked=new Set(Object.keys(source.walkFlareWidths));
 return tiles.map(t=>t.key!=="15/21491/9903"||!t.streets.some(f=>f.kind==="walk"&&masked.has(f.id))?t:
   {...t,streets:t.streets.filter(f=>f.kind!=="walk"||!masked.has(f.id))});
}
