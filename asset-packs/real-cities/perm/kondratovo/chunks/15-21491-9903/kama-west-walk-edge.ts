import {rail} from "../../../../construction/street-rail";
import type {Survey,XZ,XYZ} from "../../../../construction/observed-model";
import {roadSign} from "../../../../signs/public-street-signs";
import {greenContains} from "./kama-public-planting";
import type {AreaTile,CM} from "../../area/types";

/** West public zebra by the shops. 736294 is separate from the already
 * detailed northern signal crossing 9103586 and from the traffic-island rail.
 * Only visible paint, one corroborated public sign and one turf-side fence
 * length are drawn; nothing modifies highways, curb ramps or traffic logic. */
export const kamaWestWalkEvidence={
 tile:"15/21491/9903",cell:"x3-z-2",axis:"736294",road:"20308041",green:"3873338",walk:"14531948",
 stations:["1408439157_649011657_23_1759224109","1408444037_649010927_23_1759224098","1408442277_649011870_23_1759224104"],
 archiveAxis:[[322.04,-147.39],[321.72,-153.74]],
 westVergeRail:[[323.65,-154.77],[326.10,-154.67],[330.20,-154.76],[334.30,-155.12],[339.75,-155.41],[345.25,-155.53]],
 // A short conservative part of the actual mapped lawn edge, away from the mouth of the crossing.
 curb:[[323.33,-154.053],[324.26,-153.74],[345.25,-154.289]],
 streetSign:{e:322.77,n:-155.31,centerY:3.18,azimuth:274,uncertaintyM:1.10},
 photographed:"White worn bars, ordinary low X fence and slab curb; one pole seen from two approaches. No new controller/bollard layout inferred.",
} as const;
const ev=kamaWestWalkEvidence,id="kama.westZebra736294";
function nearest(p:XZ,lines:readonly (readonly CM[])[]){
 let best=Infinity;
 for(const l of lines)for(let i=1;i<l.length;i++){
  const [a,b]=[l[i-1]!,l[i]!],e=a[0]/100,n=a[1]/100,de=b[0]/100-e,dn=b[1]/100-n,sq=de*de+dn*dn;
  if(sq<1e-8)continue;
  const t=Math.max(0,Math.min(1,((p[0]-e)*de+(p[1]-n)*dn)/sq));
  best=Math.min(best,Math.hypot(p[0]-e-t*de,p[1]-n-t*dn));
 }
 return best;
}
const extents=(p:XZ,q:XZ)=>[Math.hypot(q[0]-p[0],q[1]-p[1]),q[0]-p[0],q[1]-p[1]] as const;

/** Replace just the display axis with fitted thin paint on the original lane.
 * The axis belongs to the archive and remains selectable there. */
function zebra(s:Survey,axis:readonly CM[],roads:readonly (readonly CM[])[]){
 const a=axis[0]!,b=axis.at(-1)!;
 const p:XZ=[a[0]/100,a[1]/100],q:XZ=[b[0]/100,b[1]/100],[L,dx,dz]=extents(p,q);
 if(L<5.7||L>7.05||extents(p,ev.archiveAxis[0])[0]>.4||extents(q,ev.archiveAxis[1])[0]>.4)return 0;
 const toward:XZ=[dx/L,dz/L],travel:XZ=[-toward[1],toward[0]];
 const fit=(u:number,v:number):XYZ=>[(p[0]+q[0])*.5+toward[0]*u+travel[0]*v,.046,(p[1]+q[1])*.5+toward[1]*u+travel[1]*v];
 const stripes=Array.from({length:7},(_,i)=>{
  const u=(i-3)*.755,w=.186+.018*Math.sin(i*1.77),v=1.48-.12*Math.cos(i*.94);
  return [fit(u-w,-v+.02),fit(u+w,-v),fit(u+w,v-.04),fit(u-w,v)] as const;
 });
 // This is a fixed-width 6.5 m source street (class 7). Fail rather than
 // paint an extrapolated slab or project markings outside the native asphalt.
 if(stripes.flat().some(p=>!(nearest([p[0],p[2]],roads)<3.16)))return 0;
 for(const [i,t] of stripes.entries())
  s.quad(id+".stripe."+i,"wornPublicZebraPaint",i===1||i===5?"roadPaintFadedWhite":"roadPaintHistoricWhite",...t,[0,1,0]);
 return stripes.length;
}
type Proof={kamaWestZebraBands:number;kamaWestRailM:number;kamaWestCurbM:number;kamaWestFacedPosts:number};
const none:Proof={kamaWestZebraBands:0,kamaWestRailM:0,kamaWestCurbM:0,kamaWestFacedPosts:0};

/** Full district path omits the cell argument; spatial preview calls it in
 * only x3-z-2. The old axis must be listed in detailedCrossingAxes to avoid
 * painting the debug centreline over the native stripes. Source roads unchanged. */
export function drawKamaWestWalkEdge(s:Survey,tiles:readonly AreaTile[],cell?:string):Proof{
 if(cell&&cell!==ev.cell)return none;
 const tile=tiles.find(a=>a.key===ev.tile&&a.available);
 const axis=tile?.streets.find(a=>a.kind==="crossing"&&a.id===ev.axis)?.lines?.[0];
 const road=tile?.streets.find(a=>a.kind==="road"&&a.id===ev.road&&a.cls==="7")?.lines;
 const walk=tile?.streets.find(a=>a.kind==="walk"&&a.id===ev.walk)?.lines;
 const lawn=tile?.streets.find(a=>a.kind==="green"&&a.id===ev.green)?.polys;
 if(!axis||axis.length<2||!road?.length||!walk?.length||!lawn?.length)return none;
 const kept=zebra(s,axis,road);
 const inside=(p:XZ)=>lawn.some(x=>greenContains(x.rings,...p));
 let o=0,m=0,c=0;
 for(let i=1;i<ev.westVergeRail.length;i++){
  const a=ev.westVergeRail[i-1]!,b=ev.westVergeRail[i]!,[len,dx,dz]=extents(a,b);
  if(![0,.25,.5,.75,1].every(t=>{const p:XZ=[a[0]+dx*t,a[1]+dz*t];return inside(p)&&nearest(p,road)>3.31&&nearest(p,walk)>.895;}))continue;
  rail(s,a,b,"kama.green3873338.shopSideFence.segment"+i,i===o+1&&o>0,.82/.85);m+=len;o=i;
 }
 for(let i=1;i<ev.curb.length;i++){
  const a=ev.curb[i-1]!,b=ev.curb[i]!,[len,dx,dz]=extents(a,b),mid:XZ=[(b[0]+a[0])/2,(b[1]+a[1])/2];
  if(nearest(mid,road)<3.26||nearest(mid,walk)<1.02)continue;
  // Bury the curb foot below the neutral survey datum, so the end
  // of a slab cannot appear suspended beside a clipped pavement.
  s.box("kama.green3873338.shopSideCurb."+i,"publicConcreteCurb","stone",[mid[0],.0255,mid[1]],[dx/len,dz/len],[-dz/len,dx/len],len-.013,.179,.14);
  c+=len;
 }
 const site=ev.streetSign,p:XZ=[site.e,site.n];
 let posts=0;
 if(kept&&inside(p)&&nearest(p,road)>3.52&&nearest(p,walk)>1.02){
  const t=site.azimuth*Math.PI/180,n:XZ=[Math.sin(t),Math.cos(t)];
  // One tube with two separate outward panels seen from the two public road directions.
  s.rod(id+".publicSouthPost","signPost","zinc",[p[0],.008,p[1]],[p[0],site.centerY+.19,p[1]],.038);
  for(const [i,sign] of [-1,1].entries()){
   const x=p[0]+sign*.052*n[0],z=p[1]+sign*.052*n[1],yaw=site.azimuth+(sign<0?180:0);
   roadSign(s,id+".seenSouthFace."+i,"crossing",x,z,yaw,false,site.centerY);
   const p1:XYZ=[x,site.centerY-.60,z],p2:XYZ=[x+sign*.061*n[0],p1[1],z+sign*.061*n[1]];
   s.rod(id+".staticAmberHousing."+i,"warningLampHousing","black",p1,p2,.112);
   s.rod(id+".staticAmberLens."+i,"warningLampLens","roadPaintBrightYellow",p2,[p2[0]+sign*.019*n[0],p1[1],p2[2]+sign*.019*n[1]],.075);
  }
  posts=1;
 }
 return {kamaWestZebraBands:kept,kamaWestRailM:+m.toFixed(2),kamaWestCurbM:+c.toFixed(2),kamaWestFacedPosts:posts};
}
