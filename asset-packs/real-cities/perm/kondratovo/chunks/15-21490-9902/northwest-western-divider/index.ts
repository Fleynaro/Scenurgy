import {type Ink,type Survey,type XYZ} from "../../../../../construction/observed-model";
import {measuredFoliage} from "../../../../../construction/foliage-envelope";
import {roadSign} from "../../../../../signs/public-street-signs";
import type {AreaTile} from "../../../area/types";
import {dividerEvidence as e,dividerSection as section,dividerStation as at,dividerSign} from "./survey";
export {dividerEvidence,dividerSection,dividerSign} from "./survey";
const pre="nw.divider6378654.",up:XYZ=[0,1,0];
const alignY=(z:number)=>.089+.012*Math.sin(z*.27);
const interval=[e.startZ,-57.7,-56.22,-55.27,-49.8,-45.05,-44.97,-43.84,-43.52,-42.46,-42.31,-34.63,-28.0,-17.5,-11.8,-5.7,e.endZ] as const;
const toe=(z:number,offset:number,y:number):XYZ=>at(z,"roadEast",y,offset);
const tips=(z:number,offset=0,y=.02):XYZ=>at(z,"fenceX",y,offset);
const xsection=(a:XYZ,b:XYZ,ux:number,y:number):XYZ=>[a[0]+ux*(b[0]-a[0]),y,a[2]+ux*(b[2]-a[2])];
/** Single public strip, in the gap between TWO real intact road records. The test
 * compares the source axes so the trim cannot silently drift onto either lane. */
export function drawWesternDivider(s:Survey,tiles:readonly AreaTile[],cell?:string){
 const t=tiles.find(t=>t.available&&t.key===e.tile);
 const ids=new Set(t?.streets.map(f=>f.id));if((cell&&cell!==e.cell)||![e.road,e.footway,e.service,e.spur].every(id=>ids.has(id)))
  return{meters:0,panels:0,signs:0,crowns:0};
 for(let i=1;i<interval.length;i++){
  const a=interval[i-1]!,b=interval[i]!,mid=(a+b)*.5;
  // This real lateral path terminates into the western half of the north/south
  // walk. Do not draw a vertical curb wall across this pedestrian connection.
  if(mid < -45.0 || mid > -42.40){
   // Southern source ribbons already overlap for several metres. Do not pave that
   // area twice. Clip the infill exactly where the two authentic boundaries part.
   const gap=(z:number)=>{const k=section(z);return k.walkWest-k.roadEast-.018;};
   let za:number=a,zb:number=b;
   if(gap(a)*gap(b)<0){let l:number=a,r:number=b;for(let n=0;n<27;n++){const c=(l+r)/2;if((gap(l)>0)===(gap(c)>0))l=c;else r=c;}
    if(gap(a)<0)za=(l+r)/2;else zb=(l+r)/2;}
   if(gap((za+zb)/2)>0){
    const cap=(z:number)=>Math.min(.115,(section(z).walkWest-section(z).roadEast)*.48),ca=cap(za),cb=cap(zb);
    s.quad(pre+"curb.face","photoStreetCurb","seamConcrete",toe(za,0,.026),toe(zb,0,.026),toe(zb,0,alignY(zb)),toe(za,0,alignY(za)),[-1,0,0]);
    s.quad(pre+"curb.cap","photoStreetCurb","stone",toe(za,0,alignY(za)),toe(zb,0,alignY(zb)),toe(zb,cb,alignY(zb)),toe(za,ca,alignY(za)),up);
    s.quad(pre+"pavementEdge","measuredWalkShoulder","footwayLinkPaving",toe(za,ca,alignY(za)),toe(zb,cb,alignY(zb)),at(zb,"walkWest",.052),at(za,"walkWest",.052),up);
   }
  }
  // Opposite side is unmapped ground, not a second pavement. No polygon of the
  // source green/parking layer overlaps this narrow continuously visible strip.
  const taper=(z:number)=>.105+.065*(1+Math.sin(z*.36))/2;
  s.quad(pre+"grass","publicGrassSeparator","roadsideTurf",at(a,"walkEast",.050),at(b,"walkEast",.050),at(b,"serviceWest",.065,-taper(b)),at(a,"serviceWest",.065,-taper(a)),up);
  s.quad(pre+"soilEdge","unpavedGrassLip","vergeDirtTread",at(a,"serviceWest",.065,-taper(a)),at(b,"serviceWest",.065,-taper(b)),at(b,"serviceWest",.025),at(a,"serviceWest",.025),up);
 }
 // Very thin open welded mesh, NOT an opaque wall. Posts and three horizontal
 // rails survive Far. At Near, each panel has physically open cells. Wire pitches
 // widen at distance to avoid a dense field of subpixel shimmer.
 const span=e.endZ-e.startZ,panels=21,near=s.lod==="near",mid=s.lod==="mid";
 const top=(z:number)=>1.86+.044*Math.sin(z*.21+.9);
 const line=(id:string,a:XYZ,b:XYZ,r:number,ink:Ink)=>s.rod(pre+id,"publicDivider",ink,a,b,r,r,near?6:4);
 const face=(id:string,z0:number,z1:number,b0:number,b1:number,t0:number,t1:number)=>{
  const a=at(z0,"fenceX",b0),b=at(z1,"fenceX",b1),c=at(z1,"fenceX",t1),d=at(z0,"fenceX",t0);
  s.quad(pre+id,"openWeldedWire","black",a,b,c,d,[-1,0,0]);s.quad(pre+id,"openWeldedWire","black",d,c,b,a,[1,0,0]);
 };
 for(let i=0;i<=panels;i++){
  const z=e.startZ+span*i/panels;line("post",tips(z,0,.035),tips(z,0,top(z)+.055),.031,"agedBrownRibbedMetal");
  if(i===panels)continue;const r=e.startZ+span*(i+1)/panels;
  for(const f of [.09,.52,.985]){
   const y=.11+f*(top(z)-.11),v=.11+f*(top(r)-.11);
   line("panelRail",tips(z,.004,y),tips(r,.004,v),f>.90?.015:.009,"agedBrownRibbedMetal");
  }
  if(near||mid){
   const vc=near?19:7,hc=near?11:5,vr=near?.006:.008,hr=near?.0038:.006;
   for(let j=1;j<vc;j++){const v=z+(r-z)*j/vc;face("verticalWire",v-vr,v+vr,.145,.145,top(v)-.038,top(v)-.038);}
   for(let j=1;j<hc;j++){const f=j/hc,ya=.13+f*(top(z)-.18),yb=.13+f*(top(r)-.18);face("horizontalWire",z,r,ya-hr,yb-hr,ya+hr,yb+hr);}
  }
 }
 // The thickest growth is north of the sign. Publish just the two visually
 // separable masses and two exposed stems, not a speculative species/census.
 measuredFoliage(s,pre+"northHigh",[
  [-224.4,-12.5,.20,3.08,1.48],[-224.2,-11.0,1.21,6.35,1.51],[-224.24,-9.6,1.78,7.40,1.32],[-224.19,-8.25,1.25,6.51,1.41],[-224.16,-7.15,.42,4.15,1.48]],"warm");
 measuredFoliage(s,pre+"northLow",[
  [-224.40,-7.15,.32,2.50,.34],[-224.17,-5.9,1.12,3.62,.29],[-224.02,-4.68,1.18,3.04,.34],[-224.17,-3.35,.49,2.10,.35]],"cool");
 for(const [x,z,r,dx]of [[-224.37,-9.79,.084,-.12],[-224.07,-8.09,.069,.10]]as const){
  s.rod(pre+"observedTrunk","roadsideStem","bark",[x,.035,z],[x+dx,2.6,z+.10],r,r*.66,near?7:4);
  s.rod(pre+"visibleFork","roadsideStem","bark",[x+dx*.61,1.59,z+.06],[x+dx+.36,2.95,z-.23],r*.57,.025,near?6:4);
 }
 if(near||mid){
  // Sparse grown-through grass, not seed-based placement of trees or road furniture.
  const count=near?83:33;for(let i=0;i<count;i++){
   const z=e.startZ+1.1+(span-2.2)*(i+.27*Math.sin(i*3.13))/count,side=.14+.72*(Math.sin(i*3.71)+1)*.5,cs=section(z);
   const p=xsection([cs.walkEast,0,z],[cs.serviceWest-.18,0,z],side,.056);
   for(let j=0;j<(near?4:2);j++){const a=i*4.34+j*1.95,w=.015+.013*(j%2),h=.14+.15*Math.abs(Math.sin(i*.65+j)),ca=Math.cos(a),sa=Math.sin(a);
    s.tri(pre+"edgeGrasses","streetGrassBlades",j%2?"leaf":"leaf2",[p[0]-w*ca,.046,z-w*sa],[p[0]+w*ca,.046,z+w*sa],[p[0]+.064*sa,h,z-.064*ca],[-sa,.2,ca]);
   }
  }
 }
 roadSign(s,pre+"hump","hump-board",dividerSign.position[0],dividerSign.position[2],dividerSign.faceYaw,true,dividerSign.centreHeightM);
 return{meters:span,panels,signs:1,crowns:2};
}
