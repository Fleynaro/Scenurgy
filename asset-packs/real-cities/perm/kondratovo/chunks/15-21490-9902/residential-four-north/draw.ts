import type {Survey,Ink,XYZ} from "../../../../../construction/observed-model";
import {bush,crown} from "../../../../../construction/street-plants";
import type {AreaTile} from "../../../area/types";
import proof from "./survey.json";
import result from "./frontage.generated.json";

const prefix="karlmarx4.northStreet.";
const y=proof.walkY;
export const fourNorthWalkCells=new Set(Object.keys(result.cells));
type Cell=keyof typeof result.cells;
type Surface=(typeof result.cells)[Cell]["walk"];
const pt=(v:readonly number[],h:number):XYZ=>[v[0]!/1000,h,v[1]!/1000];
const at=(x:number,z:number,h:number):XYZ=>[x,h,z];
const owner=(e:number)=>"x"+Math.floor(e/96)+"-z-1";
function batch(d:Survey,key:Cell,id:string,kind:string,ink:Ink,h:number,s:Surface){
 for(const [a,b,c] of s.triangles)if(a&&b&&c)d.tri(prefix+key+"."+id,kind,ink,pt(a,h),pt(b,h),pt(c,h),[0,1,0]);
 return s.areaM2;
}
function line(d:Survey,key:Cell){
 const west=key==="x0-z-1"?0:96,east=west+96;
 for(let i=1;i<proof.profile.length;i++){
  const a=proof.profile[i-1]!,b=proof.profile[i]!,x=a[0]!,w=b[0]!;if(w<=west||x>=east)continue;
  const l=Math.max(x,west),r=Math.min(w,east),P=(e:number,h:number,depth:number)=>at(e,a[1]!+(b[1]!-a[1]!)*(e-x)/(w-x)+depth,h);
  const m=prefix+key+".curb."+i,norm:XYZ=[a[1]!-b[1]!,0,w-x];
  // An open end on a game-cell boundary, with the same visible stone sides
  // from both owners. Only a physical curb wall, not a duplicate road top.
  d.quad(m+".wall","streetWalkCurb","sill",P(l,.025,0),P(r,.025,0),P(r,y,0),P(l,y,0),norm);
  d.quad(m+".cap","streetWalkCurb","panelConcrete",P(l,y+.0011,0),P(r,y+.0011,0),P(r,y+.0011,-.122),P(l,y+.0011,-.122),[0,1,0]);
  // Same height on road/sidewalk faces; the cap is drawn exactly once.
  const inv:XYZ=[-norm[0],0,-norm[2]];
  const p=(e:number,h:number)=>at(e,a[2]!+(b[2]!-a[2]!)*(e-x)/(w-x),h);
  d.quad(m+".retaining","streetWalkSide","seamConcrete",p(l,.004),p(r,.004),p(r,y),p(l,y),inv);
  if(d.lod==="near"){
   const n=Math.max(1,Math.round((w-x)/.89));
   for(let j=1;j<n;j++){
    const m0=x+(w-x)*j/n;if(m0<=l+.008||m0>=r-.008)continue;
    d.quad(m+".groove."+j,"curbJoint","seamConcrete",P(m0-.004,y+.0019,-.006),P(m0+.004,y+.0019,-.006),
     P(m0+.004,y+.0019,-.118),P(m0-.004,y+.0019,-.118),[0,1,0]);
   }
  }
 }
}
function autumnTree(d:Survey){
 const {position,height,radius}=proof.tree,[e,n]=position,k=prefix+"autumnTree";
 const p=(x:number,h:number,z:number):XYZ=>at(e!+x,n!+z,h+.004);
 for(let i=0;i<3;i++)d.rod(k+".trunk."+i,"treeTrunk","bark",p((i-1)*.14,0,i*.036),p((i-1)*.65,3.73-i*.26,.23*i-.11),.095-i*.016,.027,6);
 const lobes=d.lod==="near"?7:d.lod==="mid"?5:4;
 for(let i=0;i<lobes;i++){
  const a=i*2.399963,r=radius*(.31+.16*Math.cos(i*2.17)),h=3.31+1.31*i/(lobes-1);
  if(d.lod!=="far")d.rod(k+".branch."+i,"treeLimb","bark",p(.1,2.03,.13),p(r*Math.cos(a),h,r*Math.sin(a)),.04,.019,5);
  crown(d,k+".foliage."+i,i%3===1?"leaf2":"vergeAutumnLeaf",p(r*Math.cos(a),h,r*Math.sin(a)),radius*.52,Math.min(1.3,height-h),radius*.48,3+i*17);
 }
}
function flowerGroup(d:Survey,bed:Surface){
 const cell=bed.triangles.map(q=>q.map(p=>pt(p,.004)));
 const rooted=(e:number,n:number)=>cell.some(([a,b,c])=>{
  if(!a||!b||!c)return false;
  const area=(p:XYZ,q:XYZ)=>(q[0]-p[0])*(n-p[2])-(q[2]-p[2])*(e-p[0]);
  const z=[area(a,b),area(b,c),area(c,a)];return z.every(x=>x>=0)||z.every(x=>x<=0);
 });
 const p=(e:number,n:number,h:number):XYZ=>[e,h,n],band=d.lod==="near"?24:d.lod==="mid"?17:10;
 for(let i=0;i<band;i++)for(let row=0;row<(d.lod==="far"?3:4);row++){
  const e=109.63+i/(band-1)*6.81+.096*Math.sin(row*11+i*2.46);
  const n=-12.93-(e-109.63)*.121+(row-1.5)*.203+.078*Math.sin(i*4.1+row);
  if(!rooted(e,n))continue;
  const k=prefix+"flower."+i+"."+row,a=i*2.399963+row*.86,h=.13+.22*(.52+.48*Math.cos(i*1.31+row*2.14));
  const petal:Ink=i<band*.30?row%3===0?"salmonPanel":"rust":(i+row)%3===1?"mustardPanel":"red";
  const r=.063+.039*(.52+.48*Math.sin(row+i*2.27));
  const root=p(e,n,.004),core=p(e+.04*Math.cos(a),n+.037*Math.sin(a),h);
  // A handful of clustered leaves and five colored petals reads as a real
  // flowering mass, at significantly less cost than five spherical heads.
  for(let j=0;j<(d.lod==="far"?2:3);j++){
   const g=a+j*2.399963,U=Math.cos(g),V=Math.sin(g),b=.043+.027*(j%2);
   const start=p(e+U*.025,n+V*.025,.072+.018*j),end=p(e+U*(.118+.022*j),n+V*(.118+.022*j),h*.526);
   d.tri(k+".leaf."+j,"flowerLeaf",j%2?"leaf2":"leaf",start,p(e+U*.08-V*b,n+V*.08+U*b,h*.42),end,[0,1,0]);
   if(d.lod==="near")
    d.tri(k+".leafInner."+j,"flowerLeaf","leaf3",root,p(e+U*.06+V*b,n+V*.06-U*b,h*.39),core,[0,1,0]);
  }
  const petals=d.lod==="far"?3:5;
  for(let j=0;j<petals;j++){
   const angle=a+j*2*Math.PI/petals,ax=Math.cos(angle),az=Math.sin(angle);
   const point=(v:number,w:number,dy:number)=>p(core[0]+(ax*v-az*w)*r,core[2]+(az*v+ax*w)*r,h+dy);
   d.quad(k+".petal."+j,"flowerPetal",petal,core,point(.56,-.42,.016),point(1.0,0,.019),point(.56,.42,.014),[0,1,0]);
  }
  if(d.lod==="near")d.tri(k+".centre","flowerCentre","mustardPanel",core,p(core[0]+r*.32,core[2],h+.013),p(core[0],core[2]+r*.31,h+.012),[0,1,0]);
 }
}
/** Separate local ground from the address builder. The physical wall and
 * six sets of steps belong to the house; the locally checked footway is
 * single-owned across the two game cells and uses the same triangles in
 * the static model. It is not a generic routing or accessibility feature. */
export function drawFourNorthWalk(d:Survey,tiles:readonly AreaTile[],cell?:string){
 const f={fourNorthWalkM2:0,fourNorthGrassM2:0,fourNorthSurfaceJoinM2:0,fourNorthFlowerBedM2:0,fourNorthTrees:0,fourNorthShrubs:0};
 if(cell&&!fourNorthWalkCells.has(cell))return f;
 const source=tiles.find(t=>t.key===proof.tile&&t.available);
 if(!source?.streets.some(s=>s.id===proof.road&&s.kind==="road"&&s.ref===0))return f;
 for(const [key,s] of Object.entries(result.cells) as [Cell,(typeof result.cells)[Cell]][]){
  if(cell&&cell!==key)continue;
  f.fourNorthSurfaceJoinM2+=batch(d,key,"flowLip","road","roadWingTarmac",.025,s.roadJoin);
  f.fourNorthWalkM2+=batch(d,key,"footway","walk","roadWingTarmac",y,s.walk);
  f.fourNorthGrassM2+=batch(d,key,"turf","green","roadsideTurf",.004,s.grass);
  f.fourNorthFlowerBedM2+=batch(d,key,"gardenSoil","wornSoil","vergeDirtTread",.004,s.bed);
  line(d,key);
  if(owner(proof.tree.position[0]!)===key){autumnTree(d);f.fourNorthTrees++;}
  for(const [i,q] of proof.shrubs.entries()){
   const [e,n]=q.position;if(e===undefined||n===undefined||owner(e)!==key)continue;
   bush(d,prefix+"shrub."+i,e,n,q.size,true);f.fourNorthShrubs++;
  }
  if(s.bed.areaM2>.1)flowerGroup(d,s.bed);
 }
 return f;
}
