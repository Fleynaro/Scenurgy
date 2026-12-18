import type {Survey, XZ, XYZ} from "../../../../construction/observed-model";
import {multiStemDeciduous,type MultiStemShape} from "../../../../construction/multi-stem-deciduous";
import type {AreaTile,CM} from "../../area/types";
import {greenContains} from "../15-21491-9903/kama-public-planting";

export const eightVerge={
 tile:"15/21490/9902",cell:"x0-z0",lawn:"3689224",residence:"1580612844",
 snapshots:["1408409618_648996791_23_1759223974","1408412898_648996847_23_1759223982","1408415857_648996869_23_1759223991"],
 // Two directly visible fork bases in the middle view; neither a species classification nor an inventory of every trunk.
 middleLens:{at:[32.543491125,-.556753830],yaw:-3.85920216,pitch:-4,hfov:92,eye:2.2,size:[410,251],observations:[[188,201],[323,202]]},
 curbCm:[[918,349],[3200,174],[3398,158],[3588,158],[3715,222],[3937,381],[4032,603]],
 trail:[[10.2,7.25,.23],[14.25,7.62,.31],[19.05,7.27,.34],[23.55,7.10,.37],[26.1,7.40,.33],[29.24,8.62,.39],[32.28,9.20,.33],[35.37,9.89,.31],[37.45,10.2,.17]],
} as const;
export const streetClumps:readonly MultiStemShape[]=[
 {at:[31.81,4.15],spread:[3.34,4.06],height:8.28,crownBase:1.47,stems:4,phase:2.24,seed:3923,drift:[-.58,.47]},
 {at:[35.10,4.32],spread:[3.80,4.86],height:8.57,crownBase:1.72,stems:5,phase:1.16,seed:929,drift:[.62,.90]},
];
// Each curb segment is an actual edge of this single source lawn. Reject a
// reinterpretation if this dataset changes rather than drawing over a relocated road.
function suppliedEdge(a:CM,b:CM,rings:readonly (readonly CM[])[]){
 const eq=(v:CM,w:CM)=>v[0]===w[0]&&v[1]===w[1];return rings.some(r=>r.some((p,i)=>{
  const n=r[(i+1)%r.length];return n&&((eq(a,p)&&eq(b,n))||(eq(b,p)&&eq(a,n)));
 }));
}
export function drawEightVerge(d:Survey,tiles:readonly AreaTile[],cell?:string){
 let clumps=0,curbs=0,pathM=0;const facts=()=>({publicEightCrownGroups:clumps,publicEightCurbEdges:curbs,publicEightWornPathM:+pathM.toFixed(2)});
 if(cell&&cell!==eightVerge.cell)return facts();
 const t=tiles.find(x=>x.key===eightVerge.tile&&x.available);
 const polys=t?.streets.filter(x=>x.kind==="green"&&x.id===eightVerge.lawn).flatMap(x=>x.polys??[])??[];
 const inside=(p:XZ)=>polys.some(x=>greenContains(x.rings,p[0],p[1]));
 const rings=polys.flatMap(p=>p.rings);if(!rings.length)return facts();
 const base="housing8.verge.";
 for(const [i,p] of streetClumps.entries()){
  if(!inside(p.at))continue;
  multiStemDeciduous(d,base+"clump"+(i+1),p);clumps++;
 }
 // A public dirt tread behind the shrubs, not another routing edge or a paved sidewalk.
 // Use one continuous tapered ribbon and an uneven outline. End its mesh where the
 // witnesses run out; do not extend it around the residence or into a neighbouring lot.
 const trail=eightVerge.trail.map(([e,n,w],i,l)=>{
  const a=l[Math.max(0,i-1)]!,b=l[Math.min(l.length-1,i+1)]!,le=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const ue=-(b[1]-a[1])/le,un=(b[0]-a[0])/le,jitter=i%2===0?.045:-.033;
  return {a:[e+ue*(w+jitter),n+un*(w+jitter)] as XZ,b:[e-ue*w,n-un*w] as XZ,e,n};
 });
 const p3=(p:XZ,h:number):XYZ=>[p[0],h,p[1]];
 for(let i=1;i<trail.length;i++){
  const a=trail[i-1]!,b=trail[i]!;if(![a.a,a.b,b.a,b.b].every(inside))continue;
  d.quad(base+"dirtTread","wornEarthPath","vergeDirtTread",p3(a.a,.013),p3(b.a,.013),p3(b.b,.013),p3(a.b,.013),[0,1,0]);
  pathM+=Math.hypot(b.e-a.e,b.n-a.n);
 }
 // The southern rounded public street edge is visible from both ends; the grass polygon's
 // interior divides at E32 only as a reference clip. Use its exterior edge, never that clip.
 const edges=eightVerge.curbCm;
 for(let i=1;i<edges.length;i++){
  const a=edges[i-1]!,b=edges[i]!;if(!suppliedEdge(a,b,rings))continue;
  const dx=(b[0]-a[0])/100,dn=(b[1]-a[1])/100,len=Math.hypot(dx,dn);
  const q=(u:number,along:number,h:number):XYZ=>[a[0]/100+u*dx-along*dn/len,h,a[1]/100+u*dn+along*dx/len];
  // Top and outward face only. Centreline lies on the original boundary and is not
  // widened into the driving lane. Continuous top has actual segment joints at bends.
  const lo=.007,hi=.086,w=.095;
  d.quad(base+"curb.cap","lowPublicCurb","seamConcrete",q(0,0,hi),q(1,0,hi),q(1,w,hi),q(0,w,hi),[0,1,0]);
  d.quad(base+"curb.face","lowPublicCurb","seamConcrete",q(0,0,lo),q(1,0,lo),q(1,0,hi),q(0,0,hi),[dn,0,-dx]);curbs++;
 }
 return facts();
}
