import type {Ink,Survey,XZ,XYZ} from "../../../../construction/observed-model";
import type {AreaTile} from "../../area/types";
import {approachArrows,approachGuards,approachRoad,approachRuns,approachSourceTile,approachStopBar} from "./approach-evidence";
type CellKey = string;
const euclidean=(a:XZ,b:XZ)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const cellOf=(p:XZ):CellKey=>"x"+Math.floor(p[0]/96)+"-z"+Math.floor(p[1]/96);
const [north,zero,south]=approachRoad;
const paintY=.045;
const pt=(e:number,n:number,y:number):XYZ=>[e,y,n];

/**
 * Sample the immutable piecewise-linear centerline at signed metres from the
 * original zebra vertex. Each segment's unit-left normal defines lane offset;
 * observations never drag the road to align a photographed marking.
 * @param s Signed source chainage in metres; northwest is negative.
 * @param left Distinct lateral displacement in ENU metres.
 * @returns Native authoring east/north point before the Babylon signed transform.
 */
export function approachPoint(s:number,left:number):XZ{
 const a=s<0?north:zero,b=s<0?zero:south,m=euclidean(a,b),e=(b[0]-a[0])/m,n=(b[1]-a[1])/m;
 return [zero[0]+e*s-n*left,zero[1]+n*s+e*left];
}
/**
 * Flat supported strip from a to b with square ends. Offset perpendicular to
 * the actual two points, so the taper or end of a worn dashed line remains
 * independent of the movement graph and any default lane count.
 */
function paint(d:Survey,id:string,a:XZ,b:XZ,w:number,tone:Ink="roadPaintHistoricWhite"){
 const l=euclidean(a,b);
 if(l<.021)return;
 const e=(b[1]-a[1])*w/(2*l),n=(a[0]-b[0])*w/(2*l),side=(q:XZ,k:number)=>pt(q[0]+e*k,q[1]+n*k,paintY);
 d.quad("kamskaya."+id,"trafficPaint",tone,side(a,1),side(b,1),side(b,-1),side(a,-1),[0,1,0]);
}

/**
 * Implement measured X-panels with a pair of welded diagonals between top and
 * bottom rails, not a textured plane or arbitrary pickets. Rails get enough
 * sides near the camera without adding collision or a second pole at a join.
 */
function guard(d:Survey,g:(typeof approachGuards)[number]){
 const sides=d.lod==="near"?6:d.lod==="mid"?5:4,ink:Ink="zinc",prefix="kamskaya.guard."+g.id;
 const normal=(a:XZ,b:XZ):XZ=>{const m=euclidean(a,b);return [(a[1]-b[1])/m,(b[0]-a[0])/m];};
 const joints=g.points.map((q,i):XZ=>{
  const a=g.points[i-1],b=g.points[i+1];
  if(!a&&b)return normal(q,b);
  if(a&&!b)return normal(a,q);
  if(!a||!b)return [0,0];
  const u=normal(a,q),v=normal(q,b),m=1+u[0]*v[0]+u[1]*v[1];
  // Use the shared offset-line intersection for both adjacent shelf pieces.
  // Their curb corners then coincide; no triangular hole at a mellow bend.
  return m>.15?[(u[0]+v[0])/m,(u[1]+v[1])/m]:v;
 });
 const shelf=(i:number,o:number,y:number):XYZ=>{
  const p=g.points[i]!,n=joints[i]!;return pt(p[0]+n[0]*o,p[1]+n[1]*o,y);
 };
 let panel=0,posts=0;
 for(let k=1;k<g.points.length;k++){
  const a=g.points[k-1]!,b=g.points[k]!,length=euclidean(a,b),j=g.joints[k-1]!;
  const te=(b[0]-a[0])/length,tn=(b[1]-a[1])/length,ne=-tn,nn=te;
  const q=(t:number,y:number,side=0):XYZ=>pt(a[0]+t*te+side*ne,a[1]+t*tn+side*nn,g.base+y);
  // Two narrow approach fragments continue the observed walking surface.
  // Keep the small curb perpendicular to the pavement, not across the ramp.
  if(g.behindM>0){
   d.quad(prefix+".walk."+k,"walk","courtyardPaver",shelf(k-1,-.12,g.base),shelf(k,-.12,g.base),
    shelf(k,g.behindM,g.base),shelf(k-1,g.behindM,g.base),[0,1,0]);
   d.quad(prefix+".kerb."+k,"publicCurb","seamConcrete",shelf(k-1,-.12,.025),shelf(k,-.12,.025),
    shelf(k,-.12,g.base),shelf(k-1,-.12,g.base),[-ne,0,-nn]);
  }
  for(let i=0;i<=j;i++){
   const t=i*length/j;
   if(i>0||k===1){
    d.rod(prefix+".post."+posts,"guardPost",ink,q(t,0),q(t,g.postM+.027),.032,.032,sides);
    posts++;
   }
   if(i===j)continue;
   const u=(i+1)*length/j,low=.16,top=g.postM-.063,join=.041;
   const id=prefix+".panel."+panel++,body=(suffix:string,part:string,u0:number,y0:number,u1:number,y1:number,r:number,offset=0)=>
    d.rod(id+suffix,part,ink,q(u0,y0,offset),q(u1,y1,offset),r,r,sides);
   body(".upper","guardRail",t,top,u,top,.022);
   body(".lower","guardRail",t,low,u,low,.017);
   // Separate the two metal sections by a few millimetres so identical tubes
   // do not z-fight where the photographed weld makes the X.
   body(".rising","guardDiagonal",t+join,low+.021,u-join,top-.022,.013,.009);
   body(".falling","guardDiagonal",t+join,top-.022,u-join,low+.021,.013,-.009);
  }
 }
 return {panels:panel,posts};
}

/** Draw the recognizable markings of three verified approach arrows with
 * strong silhouettes. The incoming direction follows the same source branch;
 * the side of the branch reproduces the photo, not a navigation instruction. */
function arrow(d:Survey,m:(typeof approachArrows)[number]){
 const id="kamskaya.arrow."+m.id;
 const p=(s:number,left:number)=>{const [e,n]=approachPoint(m.s-s*m.length,m.d+left);return pt(e,n,paintY);};
 const quad=(suffix:string,uv:readonly [XZ,XZ,XZ,XZ])=>
  d.quad(id+suffix,"trafficPaint","roadPaintFadedWhite",p(...uv[0]),p(...uv[1]),p(...uv[2]),p(...uv[3]),[0,1,0]);
 const tri=(suffix:string,a:XZ,b:XZ,c:XZ)=>
  d.tri(id+suffix,"trafficPaint","roadPaintFadedWhite",p(...a),p(...b),p(...c),[0,1,0]);
 if(m.kind==="turn"){
  // Distinct turning head, with a slight angular bend as seen on pavement.
  quad(".stem",[[-.51,-.06],[-.51,.10],[.055,.095],[.075,-.063]]);
  quad(".bend",[[.075,-.063],[.055,.095],[.284,-.04],[.255,-.20]]);
  tri(".head",[.196,-.36],[.37,-.04],[.504,-.40]);
  return;
 }
 quad(".stem",[[-.51,-.083],[-.51,.083],[.195,.095],[.195,-.095]]);
 tri(".head",[.195,-.275],[.195,.275],[.508,0]);
 if(m.kind==="branch"){
  quad(".fork",[[-.13,.083],[.03,.088],[.108,.359],[-.024,.412]]);
  tri(".forkHead",[.02,.286],[.175,.347],[.148,.526]);
 }
}
/**
 * Full and streamed viewer entry. Each strip fragment is owned by the cell of
 * its centre; the few centimetres over a grid line are part of that same
 * continuous physical mark. Guard groups are limited to observed runs and
 * use their midpoint cell, not the archival z15 tile as a gameplay chunk.
 * @param d Native Survey for the requested geometry LOD.
 * @param tiles Exact read-only source tile(s), or the active gameplay slices.
 * @param cell Optional game owner selector.
 * @returns Verified visible part counts (not legal routing or operating rules).
 */
export function drawKamskayaApproaches(d:Survey,tiles:readonly AreaTile[],cell?:CellKey){
 const t=tiles.find(a=>a.available&&a.key===approachSourceTile),
  exists=(id:string)=>t?.streets.some(f=>f.id===id)??false,
  select=(p:XZ)=>!cell||cell===cellOf(p);
 let stripes=0,stopBars=0,glyphs=0,panels=0,posts=0;
 if(exists("13565979")){
  for(const x of approachRuns){
   const at=(s:number)=>approachPoint(s,x.left0+(x.left1-x.left0)*(s-x.start)/(x.end-x.start));
   const dash="dash" in x?x.dash:[x.end-x.start,x.end-x.start+1];
   for(let i=0,s=x.start;s<x.end-.06;i++,s=x.start+i*dash[1]){
    const to=Math.min(s+dash[0],x.end);
    // Do not create a dash fragment so short it looks like a random speck.
    if(to-s<.18||!select(at((s+to)/2)))continue;
    paint(d,x.id+"."+i,at(s),at(to),x.width,x.id.startsWith("flowers")?"roadPaintFadedWhite":"roadPaintHistoricWhite");
    stripes++;
   }
  }
  const s=approachStopBar;
  if(select(approachPoint(s.s,(s.dMin+s.dMax)/2))){
   paint(d,"stopBar",approachPoint(s.s,s.dMin),approachPoint(s.s,s.dMax),s.width);
   stopBars++;
  }
  for(const m of approachArrows)if(select(approachPoint(m.s,m.d))){arrow(d,m);glyphs++;}
 }
 for(const g of approachGuards){
  const p=g.points[0],q=g.points.at(-1)??p;
  if(!exists(g.anchor)||!select([(p[0]+q[0])/2,(p[1]+q[1])/2]))continue;
  const r=guard(d,g);panels+=r.panels;posts+=r.posts;
 }
 return {kamaLaneStrips:stripes,kamaStopBars:stopBars,kamaArrowGlyphs:glyphs,kamaGuardPanels:panels,kamaGuardPosts:posts};
}
