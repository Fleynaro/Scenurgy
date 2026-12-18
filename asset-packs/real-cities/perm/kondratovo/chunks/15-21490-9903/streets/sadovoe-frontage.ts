import type {Survey,XYZ,XZ} from "../../../../../construction/observed-model";
import type {AreaTile} from "../../../area/types";
import {drawSadovoePlanting,drawSadovoeLawn} from "./sadovoe-frontage-planting";
const tile="15/21490/9903",road="10663828";
const witness=[
 "1408393076_649020763_23_1759223640",
 "1408393452_649018764_23_1759223647",
 "1408394066_649015811_23_1759223655",
] as const;
export const sadovoeFrontageCell="x-2-z-3";
/** Local ENU observations, not a normative road design. Only unobscured pieces of paint
 * were digitised: images have parked vehicles hiding much of three paint strokes. */
export const sadovoeFrontageEvidence={
 tile,road,date:"2025-09-15",witness,
 // West/rear lip of the bay read from three public street positions. South and north
 // ends use the transverse green/sidewalk curbs, not the length of the source road.
 rear:[[-168.47,-221.76],[-167.85,-206.35]] as readonly [XZ,XZ],
 frontLimits:[-221.66,-206.78] as const,
 // Straight class-8 segment between two existing native archive centres in metres.
 nativeSegment:[[-159.73,-235.69],[-157.83,-202.67]] as readonly [XZ,XZ],
 paint:[
  [[-166.18,-217.82],[-163.52,-217.85]], [[-166.89,-215.48],[-163.32,-215.60]],
  [[-163.94,-213.45],[-162.79,-213.50]], [[-164.26,-211.06],[-162.83,-211.19]],
  [[-163.74,-209.06],[-162.67,-209.15]],
 ] as readonly (readonly [XZ,XZ])[],
} as const;
/** Same width as the source renderer. Intersect the actual *normal-offset*
 * archive ribbon with a constant-north coordinate, not an axis-offset guess. */
export function sadovoeArchiveWestEdge(n:number):number{
 const [a,b]=sadovoeFrontageEvidence.nativeSegment,dx=b[0]-a[0],dn=b[1]-a[1];
 return a[0]+(n-a[1])*dx/dn-2.1*Math.hypot(dx,dn)/dn;
}
const row=sadovoeFrontageEvidence;
const stops=[-219.74,-216.70,-214.54,-212.31,-210.15,-207.99] as const;
/** Five visible white dividers plus two physical transverse ends establish six
 * positions. None is automatically usable/legal; yaw is a pose convention matching
 * the visible parked noses, not a claim about a lane or a resident. */
export const sadovoeFrontageParkingSlots=stops.map((n,i)=>({
 id:"sadovoe-frontage-"+(i+1),tile,sourceAreaId:road,date:row.date,source:[...witness],
 position:[-165.16+(n+217)*.045,.025,n] as XYZ,yawDegrees:92,
 evidence:"observed-public-frontage-parking" as const,
 yawEvidence:"Perpendicular painted separators; nose toward the public drive.",
 access:"clearance-review" as const,autoPlace:false,
 footprintCheck:{lengthM:3.8,widthM:1.62,kind:"conservative-test-envelope" as const},
 uncertainty:{centreM:1.4,headingDegrees:12,boundaries:"Historical ground-plane fit; no legal or present capacity survey."},
}));
const P=(a:XZ,y:number):XYZ=>[a[0],y,a[1]];
const yRoad=.025,yPaint=.042;
function curb(s:Survey,id:string,a:XZ,b:XZ,out:XZ){
 const h=s.lod==="far"?.10:.135,w=.133;
 const plus=(p:XZ):XZ=>[p[0]+w*out[0],p[1]+w*out[1]];
 const c=plus(b),d=plus(a);
 s.quad(id,"publicCurb","seamConcrete",P(a,h),P(b,h),P(c,h),P(d,h),[0,1,0]);
 if(s.lod!=="far")s.quad(id,"publicCurb","seamConcrete",P(a,yRoad),P(b,yRoad),P(b,h),P(a,h),[-out[0],0,-out[1]]);
}
/** The same public lamp appears in three nearby headings. Bottom rays from the south and
 * the adjacent street agree within 0.3 m. Do not infer hanging utility connections from it. */
export const sadovoeFrontageLamp={
 foot:[-172.12,-213.43] as XZ,collarH:7.88,head:[-171.78,8.72,-214.63] as XYZ,
 positionalToleranceM:.65,heightToleranceM:.55,
} as const;
function drawVerifiedLamp(s:Survey){
 const {foot:[x,z],collarH,head:[hx,hy,hz]}=sadovoeFrontageLamp,base="sadovoe.parking.light.";
 const c:XYZ=[x,collarH,z],t:XYZ=[x,collarH+.24,z],elbow:XYZ=[x+.052,collarH+.39,z-.20];
 const bar:XYZ=[hx-.028,hy-.025,hz+.11];
 s.rod(base+"mast","publicLampMast","seamConcrete",[x,0,z],c,.145,.096,s.lod==="near"?8:5);
 if(s.lod!=="far")s.rod(base+"collar","publicLampCollar","shopCharcoal",[x,collarH-.16,z],t,.123,.114,6);
 s.rod(base+"gooseneck","publicLampNeck","zinc",s.lod==="far"?c:t,elbow,.048,.045,5);
 s.rod(base+"boom","publicLampArm","zinc",elbow,bar,.043,.039,5);
 // Oval road-light bowl, a slightly domed metal back, and a diffusing lens; no
 // baked lighting or permanently-on glow. Orient along the observed small outreach.
 const len=Math.hypot(hx-x,hz-z),u:XZ=[(hx-x)/len,(hz-z)/len],n:XZ=[-u[1],u[0]],sides=s.lod==="near"?10:s.lod==="mid"?7:5;
 const rim=(angle:number):XYZ=>[hx+u[0]*.276*Math.cos(angle)+n[0]*.128*Math.sin(angle),hy,
  hz+u[1]*.276*Math.cos(angle)+n[1]*.128*Math.sin(angle)];
 for(let i=0;i<sides;i++){const a=rim(i*2*Math.PI/sides),b=rim((i+1)*2*Math.PI/sides);
  s.tri(base+"shade","publicLampHousing","roof",a,b,[hx,hy+.104,hz],[0,1,0]);
  s.tri(base+"lens","publicLampLens","chalk",b,a,[hx,hy-.061,hz],[0,-1,0]);}
}
/** Adds only the missing parking surface to the west of the existing source
 * ribbon. No centreline override, source walk replacement, cars or people. */
export function drawSadovoeFrontage(s:Survey,tiles:readonly AreaTile[],cell?:string){
 if(cell==="x-3-z-3"&&tiles.some(t=>t.available&&t.key===tile&&t.streets.some(f=>f.id==="3495268"&&f.kind==="road"))){drawSadovoeLawn(s,cell);return {sadovoePaint:0,sadovoeParkingPoses:0};}
 if((cell!==undefined&&cell!==sadovoeFrontageCell)||!tiles.some(t=>t.available&&t.key===tile&&t.streets.some(f=>f.id===road&&f.kind==="road"&&f.cls==="8"))){
  return {sadovoePaint:0,sadovoeParkingPoses:0};
 }
 const [a,b]=row.rear,[sN,nN]=row.frontLimits,c:XZ=[sadovoeArchiveWestEdge(nN),nN],d:XZ=[sadovoeArchiveWestEdge(sN),sN];
 s.quad("sadovoe.parking.apron","road","roadWingTarmac",P(a,yRoad),P(b,yRoad),P(c,yRoad),P(d,yRoad),[0,1,0]);
 curb(s,"sadovoe.parking.rearLip",a,b,[-1,0]);curb(s,"sadovoe.parking.southLip",a,d,[0,-1]);
 curb(s,"sadovoe.parking.northLip",b,c,[0,1]);
 for(const [i,[p,q]] of row.paint.entries()){
  const dx=q[0]-p[0],dz=q[1]-p[1],half=.052/Math.hypot(dx,dz);
  const at=(v:XZ,k:number):XYZ=>[v[0]-dz*half*k,yPaint,v[1]+dx*half*k];
  s.quad("sadovoe.parking.paint."+i,"parkingPaint","roadPaintFadedWhite",at(p,1),at(q,1),at(q,-1),at(p,-1),[0,1,0]);
 }
 drawVerifiedLamp(s);drawSadovoePlanting(s);drawSadovoeLawn(s,cell);
 return {sadovoePaint:row.paint.length,sadovoeParkingPoses:sadovoeFrontageParkingSlots.length};
}
