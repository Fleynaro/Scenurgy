import type {Survey,XYZ,XZ,Ink} from "../../../../../../construction/observed-model";
import type {AreaTile} from "../../../../area/types";
import data from "./surfaces.generated.json";

export const sadovoeSouthBendCell=data.cell;
/** Specific existing lawn, footway and rough open mouth, visually identified
 * from both public directions. No existing source feature is moved. */
export const sadovoeSouthBendEvidence={
 tile:data.tile,lawn:data.park,artery:"3495268",footway:"18381929",lane:data.lane,
 views:[
  "1408390344_649018181_23_1759223631",
  "1408392265_649020471_23_1759223636",
  "1408393076_649020763_23_1759223640",
  "1408393452_649018764_23_1759223647",
 ],
} as const;
const tag="sadovoe.southBend3689585.";
type Receipt=typeof data.lawnMask;
const up:XYZ=[0,1,0];
const xyz=(p:readonly number[]):XYZ=>[p[0]!/1000,p[2]!/1000,p[1]!/1000];
const way:readonly XZ[]=data.curb.map(v=>[v[0]!/100,v[1]!/100]);
const norm:XZ[]=way.slice(1).map((q,i)=>{
 const p=way[i]!,dx=q[0]-p[0],dz=q[1]-p[1],d=Math.hypot(dx,dz);return [-dz/d,dx/d];
});
// Face the proper side of the actual polygon even if its winding is reversed.
const mid:XZ=[-166.63,-228.76];
const s0=way[0]!,s1=way[1]!,ns=norm[0]!;
const inSign=Math.sign((mid[0]-(s0[0]+s1[0])*.5)*ns[0]+(mid[1]-(s0[1]+s1[1])*.5)*ns[1]);
const inside=norm.map(([x,z])=>[x*inSign,z*inSign] as XZ);
function height(i:number,lod:Survey["lod"]){
 if(i===0||i===way.length-1)return .048;
 return lod==="far"?.112:.142;
}
const plus=(p:XZ,y:number):XYZ=>[p[0],y,p[1]];
const blend=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
function trim(s:Survey){
 const w=.135;
 const inset=way.map(([x,z],i):XZ=>{
  const a=inside[Math.max(0,i-1)]!,b=inside[Math.min(i,inside.length-1)]!;
  const m=w/Math.max(.7,1+a[0]*b[0]+a[1]*b[1]);
  return [x+(a[0]+b[0])*m,z+(a[1]+b[1])*m];
 });
 for(let i=1;i<way.length;i++){
  const a=way[i-1]!,b=way[i]!,v=inset[i-1]!,u=inset[i]!,n=inside[i-1]!;
  const span=Math.hypot(b[0]-a[0],b[1]-a[1]),count=s.lod==="near"?Math.max(1,Math.round(span/1.26)):1;
  const front=(t:number)=>blend(a,b,t),back=(t:number)=>blend(v,u,t);
  const hh0=height(i-1,s.lod),hh1=height(i,s.lod),hh=(t:number)=>hh0+(hh1-hh0)*t;
  for(let k=0;k<count;k++){
   const ta=k/count,tb=(k+1)/count,ha=hh(ta),hb=hh(tb),p=front(ta),q=front(tb);
   s.quad(tag+"edgeTop","surveyedRoundedLawnKerb","sill",plus(p,ha),plus(q,hb),plus(back(tb),hb),plus(back(ta),ha),up);
   s.quad(tag+"edgeFace","weatheredLawnKerb","seamConcrete",plus(p,.009),plus(q,.009),plus(q,hb),plus(p,ha),[-n[0],0,-n[1]]);
   s.quad(tag+"insideFace","soilSideLawnKerb","seamConcrete",plus(back(ta),.009),plus(back(tb),.009),plus(back(tb),hb),plus(back(ta),ha),[n[0],0,n[1]]);
  }
 }
}
function patch(s:Survey,key:string,kind:string,ink:Ink,rec:Receipt){
 for(const [a,b,c] of rec.triangles)s.tri(tag+key,kind,ink,xyz(a!),xyz(b!),xyz(c!),up);
}
/** Pale aggregates are sub-centimetre-to-centimetre visual grains. The
 * original colour boundary is approximate; no actual pothole is added. */
function grains(s:Survey){
 if(s.lod==="far")return;
 const frac=(v:number)=>{const a=Math.sin(v*93.631+.67)*21041.218;return a-Math.floor(a);};
 for(const [j,T] of data.gravel.triangles.entries()){
  const [a,b,c]=T.map(xyz);if(!a||!b||!c)continue;
  const area=Math.abs((b[0]-a[0])*(c[2]-a[2])-(c[0]-a[0])*(b[2]-a[2]))*.5;
  for(let i=0;i<Math.floor(area*(s.lod==="near"?7:2.8));i++){
   const k=i*23+j*139,t=Math.sqrt(.14+.72*frac(k+7)),u=.15+.70*frac(k+58);
   const p=(n:0|2)=>a[n]*(1-t)+t*(b[n]*(1-u)+c[n]*u);
   const x=p(0),z=p(2),r=.012+.029*frac(k+61),h=.004+.013*frac(k+93),d=frac(k+93)*6.283185;
   const o=(theta:number,y:number):XYZ=>[x+Math.cos(theta+d)*r,y,z+Math.sin(theta+d)*r];
   s.tri(tag+"gravelChip","surfaceAggregate",frac(k+31)<.42?"stone":"vergeDirtTread",o(0,.032),o(2.0944,.039+h),o(4.1888,.034),[0,1,0]);
  }
 }
}
export function drawSadovoeSouthBend(s:Survey,tiles:readonly AreaTile[],cell?:string){
 let curbM=0,turfM2=0,gravelM2=0,roadM2=0;
 const facts=()=>({sadovoeSouthBendCurbM:curbM,sadovoeSouthBendLawnRevealM2:turfM2,sadovoeSouthBendGravelM2:gravelM2,sadovoeSouthBendRoadM2:roadM2});
 if(cell!==undefined&&cell!==sadovoeSouthBendCell)return facts();
 const t=tiles.find(q=>q.available&&q.key===data.tile);
 if(!t)return facts();
 if(t.streets.some(q=>q.id===data.park&&q.kind==="green")&&t.streets.some(q=>q.id===sadovoeSouthBendEvidence.artery&&q.kind==="road")){
  trim(s);curbM=data.curbM;
  patch(s,"lawnReveal","observedLawnEdgeReveal","roadsideTurf",data.lawnMask);
  patch(s,"lawnTransition","fadeToArchivedLawn","roadsideTurf",data.lawnTransition);
  patch(s,"asphaltCap","observedResidualBendAsphalt","roadWingTarmac",data.asphaltCap);
  roadM2=data.asphaltCap.areaM2;turfM2=data.lawnMask.areaM2;
 }
 if(t.streets.some(q=>q.id===data.lane&&q.kind==="road"&&q.cls==="8")){
  patch(s,"gravel","distantRoughPublicRoadSurface","roadWearDry",data.gravel);grains(s);gravelM2=data.gravel.areaM2;
 }
 return facts();
}
