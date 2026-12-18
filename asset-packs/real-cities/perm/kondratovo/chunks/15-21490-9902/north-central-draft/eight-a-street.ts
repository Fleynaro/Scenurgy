import {drawEightAPlay} from "./play-eight";
import {multiStemDeciduous,deciduousCrown} from "../../../../../construction/multi-stem-deciduous";
import type {Survey,Ink,XZ,XYZ} from "../../../../../construction/observed-model";
import type {AreaTile} from "../../../area/types";
export const northCentralEightStreetCells=["x0-z0","x0-z1"] as const;
// Exact metres of the second, straight segment of archived roadway 6515563. The next
// surveyed street outside #7 uses other bends of this same source feature, not this segment.
const A:XZ=[43.18,66.65],D:XZ=[5.71,117.20],L=Math.hypot(...D),tx=D[0]/L,tz=D[1]/L,half=2.1;
export const eightStreetAt=(u:number,v:number):XZ=>[A[0]+tx*u+tz*v,A[1]+tz*u-tx*v];
export const eightStreetUV=([e,n]:XZ):XZ=>[(e-A[0])*tx+(n-A[1])*tz,(e-A[0])*tz-(n-A[1])*tx];
type Strip={id:string;kind:string;ink:Ink;y:number;uv:XZ[]};
const ground:Strip[]=[],kerbs:{id:string;a:XZ;b:XZ;bottom:number;top:number;side:number}[]=[];
const band=(id:string,kind:string,ink:Ink,y:number,u0:number,u1:number,a0:number,b0:number,a1=a0,b1=b0)=>{
 if(u1<=u0)return;ground.push({id,kind,ink,y,uv:[[u0,a0],[u1,a1],[u1,b1],[u0,b0]]});};
// [chainage, kerb, back of public footway]. The archived lane is kept free even in the
// middle where GNSS and the ground-plane mosaic differ by about 1 m. Building setbacks
// vary along the real frontage; do not make a second parallel traffic lane.
const west:readonly XZ[]=[[4.1,-3.42],[15.9,-3.54],[26.5,-3.18],[36,-2.86],[47.7,-2.54],[63,-2.23],
 [74,-2.21],[84.3,-2.34],[94.5,-2.55],[105.2,-2.61],[113.8,-2.78]];
const pathWidth=[1.28,1.31,1.28,1.34,1.49,1.57,1.72,1.67,1.55,1.51,1.51];
for(let i=1;i<west.length;i++){const [u0,v0]=west[i-1]!,[u1,v1]=west[i]!,w0=pathWidth[i-1]!,w1=pathWidth[i]!;
 band("west-shoulder","driveShoulder","roadWingTarmac",.025,u0,u1,v0,-half,v1,-half);
 band("west-footway","publicFootway","pavement",.121,u0,u1,v0-w0,v0-.12,v1-w1,v1-.12);
 band("west-kerb","footwayCurb","sill",.124,u0,u1,v0-.12,v0,v1-.12,v1);
 kerbs.push({id:"west-kerb",a:[u0,v0],b:[u1,v1],bottom:.025,top:.124,side:1});}
// East side: a real unpainted parking court of variable depth, not a row of painted slots.
// Back edge stops short of the independently mapped parallel lane (19391088). The opening
// of mapped cross-lane 15053074 around 21.7 m is left untouched, including its throat.
const pens:readonly (readonly [string,number,number,number,number,number,number])[]=[
 ["entry",3.3,6.1,2.1,5.25,2.1,7.3],["south",6.1,19.36,2.1,9.25,2.1,9.17],
 ["south-mid",25.0,32.4,2.1,9.10,2.1,9.13],["middle-a",32.4,42.4,2.1,9.13,2.1,9.10],
 ["middle-b",42.4,65.1,2.1,9.1,2.1,9.15],["middle-c",65.1,81.7,2.1,9.15,2.1,9.18],
 ["north-pocket",81.7,91.6,2.1,9.18,2.1,9.32],["narrow",91.6,95.3,2.1,9.32,2.1,5.1],
 ["along-play",95.3,111.3,2.1,5.1,2.1,4.55],["end",111.3,114.5,2.1,4.55,2.1,5.45]];
// Each green island is partitioned out of the apron on the same trapezoid intervals;
// this avoids overlapping coplanar asphalt/grass and retains their rounded noses.
const islands=[
 {id:"south-return",sections:[[5.2,5.1,6.1],[6.1,4.55,7.3],[7.2,4.18,9.25],[9.2,4.15,9.23],[10.23,4.75,9.22],[10.72,5.45,9.21],[10.83,6.05,9.21]]},
 {id:"south-apron-tip",sections:[[17.85,8.18,8.64],[18.57,8.06,9.14],[19.1,7.88,9.17],[19.36,7.55,9.17]]},
 {id:"return-lawn",sections:[[25.55,5.4,7.99],[26.4,4.6,8.8],[27.5,4.1,9.12],[29,3.76,9.11],[29.7,3.57,8.6],[30.4,3.53,6.25],[31.15,3.75,4.38]]},
 {id:"tree-island",sections:[[39.02,3.50,3.85],[39.45,3.42,6.32],[40.13,3.44,8.35],[42.4,3.4,8.75],[44.9,3.6,5.55],[45.6,3.64,5.52],[49.1,4.37,5.84],[55.2,4.80,6.42],[63.2,4.70,6.10],[68.5,4.87,6.05],[75.4,4.89,6.16],[82.1,4.64,6.03],[88.25,4.79,5.97],[90.18,4.91,5.73],[90.85,5.0,5.23]]}
] as const;
const lerp=(a:number,b:number,q:number)=>a+(b-a)*q;
for(const [id,u0,u1,left0,back0,left1,back1] of pens){
 const us=[u0,u1,...islands.flatMap(g=>g.sections.map(k=>+k[0]).filter(v=>v>u0&&v<u1))].sort((a,b)=>a-b);
 for(let i=1;i<us.length;i++){const a=us[i-1]!,b=us[i]!,mid=(a+b)/2;
  const g=islands.find(o=>mid>o.sections[0][0]&&mid<o.sections[o.sections.length-1]![0]);
  const bounds=(u:number):XZ=>[lerp(left0,left1,(u-u0)/(u1-u0)),lerp(back0,back1,(u-u0)/(u1-u0))];
  const [l0,r0]=bounds(a),[l1,r1]=bounds(b);
  if(!g){band("east."+id,"unmarkedParkingApron","roadWingTarmac",.025,a,b,l0,r0,l1,r1);continue;}
  const j=g.sections.findIndex((k,i,all)=>i+1<all.length&&mid>=k[0]&&mid<=all[i+1]![0]),p=g.sections[j]!,q=g.sections[j+1]!;
  const gate=(u:number,r:number):XZ=>[lerp(p[1],q[1],(u-p[0])/(q[0]-p[0])),Math.min(r,lerp(p[2],q[2],(u-p[0])/(q[0]-p[0])))];
  const [f0,k0]=gate(a,r0),[f1,k1]=gate(b,r1);
  band("apron."+id,"unmarkedParkingApron","roadWingTarmac",.025,a,b,l0,f0,l1,f1);
  band("lawn."+g.id,"publicPlantingIsland","roadsideTurf",.092,a,b,f0+.13,k0,f1+.13,k1);
  band("kerb."+g.id,"plantingKerb","stone",.11,a,b,f0,f0+.13,f1,f1+.13);
  kerbs.push({id:"kerb."+g.id,a:[a,f0],b:[b,f1],bottom:.025,top:.11,side:-1});
  if(r0-k0>.002||r1-k1>.002)band("back."+id,"unmarkedParkingApron","roadWingTarmac",.025,a,b,k0,r0,k1,r1);
 }}
// On the last portion the asphalt clearly gives way to dry brown ground and a low
// edge, not another parking row. Only the visible public-facing strip is modeled.
// Only ground which is actually legible from the street is included: green verge in
// front of a wire edge and trampled granular ground behind it. The rear court is not surveyed.
for(const [id,p,q,j,k,outline,width,back,back2] of [
 ["entry",94.04,95.3,6.54,5.1,7.04,6.39,11.31,13.43],
 ["south",95.3,101.7,5.1,4.87,6.39,5.88,13.43,14.16],
 ["north",101.7,111.3,4.87,4.55,5.88,6.00,14.16,13.58],
 ["end",111.3,114.5,4.55,5.45,6.00,6.31,13.58,12.91],
] as const){
 band("play-verge."+id,"publicPlayVerge","roadsideTurf",.055,p,q,j,outline,k,width);
 band("play-edge."+id,"publicCourtGround","vergeDirtTread",.055,p,q,outline,back,width,back2);}
for(const [a,b,v,w] of [[95.3,101.7,5.1,4.87],[101.7,111.3,4.87,4.55]] as const){
 band("play-lip","publicCourtKerb","stone",.08,a,b,v,v+.105,w,w+.105);
 kerbs.push({id:"play-lip",a:[a,v],b:[b,w],bottom:.025,top:.08,side:-1});}
function clipped(p:XZ[],lo:boolean){const out:XZ[]=[];for(let i=0;i<p.length;i++){
 const a=p[i]!,b=p[(i+1)%p.length]!,ai=lo?a[1]<=96:a[1]>=96,bi=lo?b[1]<=96:b[1]>=96;
 if(ai)out.push(a);if(ai!==bi){const f=(96-a[1])/(b[1]-a[1]);out.push([lerp(a[0],b[0],f),96]);}}return out;}
/** Natively clipped photographed edges. The archival through lane and all three existing
 * intersections remain independent source geometry. No vehicle, paint, parking claim or
 * access automation is inferred from this surface. */
export function drawNorthCentralEightAStreet(s:Survey,tiles:readonly Pick<AreaTile,"key"|"available">[],gameCell?:string){
 if(!tiles.some(t=>t.available&&t.key==="15/21490/9902")||(gameCell&&!northCentralEightStreetCells.some(c=>c===gameCell)))return;
 const lower=gameCell==="x0-z0",pt=(a:XZ,y:number):XYZ=>[a[0],y,a[1]];
 for(const p of ground){let ring=p.uv.map(([u,v])=>eightStreetAt(u,v));if(gameCell)ring=clipped(ring,lower);
  for(let i=2;i<ring.length;i++)s.tri("nc8street."+p.id,p.kind,p.ink,pt(ring[0]!,p.y),pt(ring[i-1]!,p.y),pt(ring[i]!,p.y),[0,1,0]);}
 if(!gameCell||gameCell==="x0-z1"){paintTreeIsland(s);drawEightAPlay(s,eightStreetAt);}
 for(const k of kerbs){let a=eightStreetAt(...k.a),b=eightStreetAt(...k.b);
  if(gameCell){const ai=lower?a[1]<=96:a[1]>=96,bi=lower?b[1]<=96:b[1]>=96;if(!ai&&!bi)continue;
   if(ai!==bi){const t=(96-a[1])/(b[1]-a[1]),m:XZ=[lerp(a[0],b[0],t),96];if(ai)b=m;else a=m;}}
  s.quad("nc8street."+k.id+".riser","streetKerbFace","stone",pt(a,k.bottom),pt(b,k.bottom),pt(b,k.top),pt(a,k.top),[tz*k.side,0,-tx*k.side]);}
}

/** Three independent road-pose ground rays put the broadest trunk near (u42.1–42.7,v5.35–5.54).
 * The second, narrower crown stands behind it. Outer crown dimensions and bark are approximate;
 * unlike the wide tree row elsewhere in town this small island must not be uniformly planted. */
function paintTreeIsland(s:Survey){
 const q=eightStreetAt(42.46,5.46),r=eightStreetAt(41.07,6.47);
 multiStemDeciduous(s,"nc8street.plants.wide",{at:q,spread:[1.98,2.17],height:6.95,crownBase:.88,stems:2,phase:1.35,seed:28,drift:[-.18,.20]});
 s.rod("nc8street.plants.narrow.stem","streetTreeTrunk","bark",[r[0],.09,r[1]],[r[0]+.09,5.70,r[1]-.1],.094,.019,s.lod==="near"?7:5);
 const rings=s.lod==="far"?3:6;
 for(let i=0;i<rings;i++){const t=i/(rings-1),y=1.98+t*4.68,ax=1.02*(1-t*.79);
  deciduousCrown(s,"nc8street.plants.narrow.layer."+i,[r[0]+.08*t,y,r[1]-.12*t],[ax,.94-t*.38,ax*.86],1.36+i*.76,i%3===0?"canopyOlive":"canopyCool",true);}
}
