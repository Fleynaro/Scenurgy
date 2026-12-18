import type {AreaTile} from "../../../area/types";
import {Survey,type Ink,type XYZ,type XZ} from "../../../../../construction/observed-model";
import source from "./source.json";
export const vodCivicStairsSource=source;
export const vodCivicStairsReplacedFlatWalk="5923237";

const [a,b]=source.axis.map(([x,z])=>[x!,z!] as XZ) as [XZ,XZ];
const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
const u:XZ=[(b[0]-a[0])/length,(b[1]-a[1])/length],n:XZ=[u[1],-u[0]];
export const vodCivicStairsFrame={a,b,u,n,length};
const west=-.96,mid=0,east=2.025,stand=.052,top=.525;
export const vodCivicStairsCapHeight=top;
const up:XYZ=[0,1,0];
const at=(s:number,v:number,h:number):XYZ=>[a[0]+u[0]*s+n[0]*v,h,a[1]+u[1]*s+n[1]*v];
const lerp=(a:number,b:number,x:number)=>a+(b-a)*x;
const mix=(a:XYZ,b:XYZ,t:number):XYZ=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
const cell=([x,,z]:XYZ)=>"x"+Math.floor(x/96)+"-z"+Math.floor(z/96);
const smooth=(t:number)=>{const a=Math.max(0,Math.min(1,t));return a*a*(3-2*a);};
type Bounds=[number,number,number,number];
const bounds:Record<string,Bounds>={};
function bound(k:string,p:XYZ,pad=0){
 const [x,,z]=p,o=bounds[k]??[Infinity,Infinity,-Infinity,-Infinity];
 bounds[k]=[Math.min(o[0],x-pad),Math.min(o[1],z-pad),Math.max(o[2],x+pad),Math.max(o[3],z+pad)];
}
type Face={id:string;kind:string;ink:Ink;v:XYZ[];normal:XYZ};
type Rail={id:string;kind:string;cell:string;a:XYZ;b:XYZ;r:number;nearOnly:boolean};
const tris:Record<string,Face[]>={}, rails:Rail[]=[];
const cut=(v:XYZ[],dim:0|2,plane:number,sign:number)=>{
 const out:XYZ[]=[];
 for(let i=0;i<v.length;i++){
  const p=v[i]!,q=v[(i+1)%v.length]!,x=(p[dim]-plane)*sign,z=(q[dim]-plane)*sign;
  if(x>=0)out.push(p);
  if(x*z<0){const t=mix(p,q,x/(x-z));out.push(dim===0?[plane,t[1],t[2]]:[t[0],t[1],plane]);}
 }
 return out;
};
const base="kondratovo.vodCivicStairs.";
function face(id:string,kind:string,ink:Ink,v:XYZ[],normal:XYZ=up){
 const west=Math.floor(Math.min(...v.map(p=>p[0]))/96),east=Math.floor(Math.max(...v.map(p=>p[0]))/96);
 const south=Math.floor(Math.min(...v.map(p=>p[2]))/96),north=Math.floor(Math.max(...v.map(p=>p[2]))/96);
 for(let e=west;e<=east;e++)for(let n=south;n<=north;n++){
  const k="x"+e+"-z"+n, pts=cut(cut(cut(cut(v,0,e*96,1),0,(e+1)*96,-1),2,n*96,1),2,(n+1)*96,-1);
  if(pts.length<3)continue;
  for(const p of pts)bound(k,p);
  (tris[k]??=[]).push({id:base+id,kind,ink,v:pts,normal});
 }
}
function rail(id:string,kind:string,a:XYZ,b:XYZ,r:number,nearOnly=false){
 const k=cell(mix(a,b,.5));bound(k,a,r);bound(k,b,r);
 rails.push({id:base+id,kind,cell:k,a,b,r,nearOnly});
}
/** Y is an observed rise, with short ramps back to the unchanged archive
 * height at both ends. XZ remains the recorded pedestrian axis throughout. */
const end=source.clipEndStationsM;
const controls=[0,.036,.071,.105,.17,.82,.89,.934,.968,1];
const bands=[west,mid,east];
const row=(f:number,i:number)=>{
 const s=end[i]!*f;
 const e=smooth(s/7.6)*smooth((end[i]!-s)/7.6);
 return at(s,bands[i]!,lerp(stand,top,e));
};
for(let i=1;i<controls.length;i++){
 for(const j of [0,1]){
  const p=row(controls[i-1]!,j),q=row(controls[i]!,j);
  const a=row(controls[i-1]!,j+1),b=row(controls[i]!,j+1);
  face("plate"+i+"."+j,"raisedSourceFootway","footwayLinkPaving",[p,q,b,a]);
 }
 for(const j of [0,2]){
  const p=row(controls[i-1]!,j),q=row(controls[i]!,j);
  face("outerSide"+i+"."+j,"terraceEdge","seamConcrete",[[p[0],.028,p[2]],[q[0],.028,q[2]],q,p],j===2?[n[0],0,n[1]]:[-n[0],0,-n[1]]);
 }
}
for(const [i,s] of source.stairways.entries()){
 const lo=s.stationM-s.widthM*.5,hi=s.stationM+s.widthM*.5,low=.029,risers=4;
 const depth=(s.outerM-s.innerM)/risers,rise=(top-low)/risers;
 for(let j=0;j<risers;j++){
  const a=s.outerM-(j+1)*depth,b=s.outerM-j*depth,y=low+(j+1)*rise,lower=y-rise;
  const id="stairs"+i+"."+j;
  face(id+".tread","observedStairTread","sill",[at(lo,b,y),at(hi,b,y),at(hi,a,y),at(lo,a,y)]);
  face(id+".riser","observedStairRiser","panelConcrete",[at(lo,b,lower),at(hi,b,lower),at(hi,b,y),at(lo,b,y)],[n[0],0,n[1]]);
  face(id+".sideA","observedStairSide","seamConcrete",[at(lo,b,low),at(lo,a,low),at(lo,a,y),at(lo,b,y)],[-u[0],0,-u[1]]);
  face(id+".sideB","observedStairSide","seamConcrete",[at(hi,a,low),at(hi,b,low),at(hi,b,y),at(hi,a,y)],[u[0],0,u[1]]);
 }
 for(const [side,x] of [lo+.11,hi-.11].entries()){
  const id="rail"+i+"."+side;
  const near=at(x,s.outerM,.731),far=at(x,s.innerM,top+.779);
  rail(id+".top","observedStairHandrail",near,far,.027);
  for(const k of [0,.5,1]){
   const y=k===0?low:k===1?top:low+rise*2;
   const q=mix(near,far,k);
   rail(id+".post"+k,"observedRailPost",[q[0],y,q[2]],q,.023);
  }
  rail(id+".brace","observedRailLowerBrace",[near[0],near[1]-.30,near[2]],[far[0],far[1]-.30,far[2]],.012,true);
 }
}
export const vodCivicStairsCellBounds:Readonly<Record<string,Bounds>>=Object.freeze(bounds);

/** This adapter changes Detail input only. Leave raw archive/overview on
 * their original flat reference; use only these reviewed cells when replacing. */
export function withoutVodCivicFlatFootway(tiles:readonly AreaTile[],id?:string):readonly AreaTile[]{
 if(id&&!Object.hasOwn(bounds,id))return tiles;
 return tiles.map(t=>t.key!==source.sourceTile||!t.streets.some(s=>s.id===vodCivicStairsReplacedFlatWalk&&s.kind==="walk")?t:
  {...t,streets:t.streets.filter(s=>s.id!==vodCivicStairsReplacedFlatWalk||s.kind!=="walk")});
}
export function drawVodCivicStairs(s:Survey,id?:string,overview=false){
 if(overview)return {faces:0,rails:0};
 let faces=0,runs=0;
 for(const [key,items] of Object.entries(tris)){
  if(id&&id!==key)continue;
  for(const f of items){
   for(let i=2;i<f.v.length;i++)s.tri(f.id,f.kind,f.ink,f.v[0]!,f.v[i-1]!,f.v[i]!,f.normal);
   faces++;
  }
 }
 for(const r of rails){
  if(id&&r.cell!==id||r.nearOnly&&s.lod!=="near")continue;
  s.rod(r.id,r.kind,"zinc",r.a,r.b,r.r,r.r,s.lod==="near"?7:5);runs++;
 }
 return {faces,rails:runs};
}