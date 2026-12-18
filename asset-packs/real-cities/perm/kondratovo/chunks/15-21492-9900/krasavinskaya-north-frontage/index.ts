import type {Ink, Survey, XYZ, XZ} from "../../../../../construction/observed-model";
import {crown} from "../../../../../construction/street-plants";

const prefix="kondratovo.krasavinskaya.north-front.";
const p=(a:XZ,y:number):XYZ=>[a[0],y,a[1]];
const ground=.018;
const asphalt=.034;
const up:XYZ=[0,1,0];
const tile="15/21492/9900";
const witnesses=[
 "1408526683_648861235_23_1788416190","1408531492_648861092_23_1788416150",
 "1408536307_648860849_23_1788416530","1408538750_648861030_23_1788416621",
] as const;
const cellAt=(e:number,n:number)=>"x"+Math.floor(e/96)+"-z"+Math.floor(n/96);
const owns=(id:string|undefined,[e,n]:XZ)=>id===undefined||cellAt(e,n)===id;
const mid=(a:XZ,b:XZ):XZ=>[(a[0]+b[0])/2,(a[1]+b[1])/2];

/** East metres, rear (north) limit, and front/south blend edge. The points
 * between stations approximate the observed curb within the original road and
 * lot arrangement. The mapped 1498252 point is a facility, not a row of stalls.
 * Split at E1248 and grass/road at N1344; neighbouring render cells touch. */
type Strip=readonly [e:number,inner:number,outer:number];
export const westApron:readonly Strip[]=[
 [1150,1346.05,1347.06],[1152,1346.09,1348.08],[1154,1346.13,1349.1],[1160,1346.26,1351.85],
 [1166,1346.43,1352.95],[1172,1346.55,1352.82],[1179,1346.72,1352.22],
 [1188,1346.90,1351.67],[1198,1347.15,1352.30],[1203,1347.27,1352.12],[1208.2,1347.35,1348.46],
];
export const northApron:readonly Strip[]=[
 [1210.7,1347.76,1348.22],[1214.8,1347.91,1350.7],[1218,1347.99,1353.6],
 [1225.5,1348.14,1354.7],[1235,1348.32,1355.05],[1241.3,1348.48,1355.32],
 [1248,1348.62,1356.15],[1254,1348.78,1356.88],[1260,1348.9,1357.1],
 [1268,1349.02,1356.16],[1273.1,1349.08,1354.95],[1279,1349.14,1354.42],
 [1284.5,1348.19,1354.13],[1288.8,1347.37,1352.54],[1291.7,1347.22,1348.32],
];
export const northFrontEvidence={
 tile, date:"2026-09-03",stations:witnesses,parkingPoint:"1498252",
 observedTurf:"5677954",
 connectedAxes:["18979914","2297617","2299957","10884253","6514213"],
 parkingBasis:"Observed asphalt and car rows in four ground views; hand-fit limits. The facility anchor is not a measured stall centre.",
};
const walkStrips:readonly (readonly Strip[])[]=[
 [[1150,1340.30,1341.88],[1154,1340.4,1341.96],[1158.2,1340.53,1342.05]],
 [[1164.8,1340.68,1342.16],[1174,1340.91,1342.41],[1187,1341.17,1342.75],[1200,1341.49,1343.18]],
 [[1212,1341.8,1343.42],[1224,1342.00,1343.63],[1236,1342.30,1343.92],[1240,1342.42,1344],
  [1248,1342.61,1344],[1251.2,1342.89,1344]],
 [[1240,1344,1344],[1244,1344,1344.04],[1248,1344,1344.14],[1251.2,1344,1344.25],[1254,1344.08,1344.37]],
];
// Exact nearby part of MapToGame road 6514213 (15/21492/9900 row 182).
// Its existing nominal half-width is 2.10 m; the new turf leaves >=2.65 m
// perpendicular clearance and cannot replace the gravel drive's surface.
const archiveRoad6514213:readonly XZ[]=[
 [1126.36127,1371.14165],[1152.70003,1362.26465],[1173.00853,1358.78021],
 [1193.63343,1358.46901],[1279.97629,1369.91868],[1284.10134,1369.60270],
 [1288.544,1368.33491],[1291.71807,1365.16290],[1293.62333,1360.72125],
];
export function outsideArchivedDrive(e:number):number{
 for(let i=1;i<archiveRoad6514213.length;i++){
  const a=archiveRoad6514213[i-1]!,b=archiveRoad6514213[i]!;
  if(e<a[0]||e>b[0])continue;
  const slope=(b[1]-a[1])/(b[0]-a[0]);
  return a[1]+(e-a[0])*slope-2.67*Math.hypot(slope,1);
 }
 return -Infinity;
}
export const frontMasts=[
 {p:[1167.3,1355.86] as XZ,yaw:176,height:8.30},
 {p:[1225.84,1355.43] as XZ,yaw:183,height:8.05},
 {p:[1263.25,1358.42] as XZ,yaw:184,height:8.18},
 {p:[1284.96,1355.7] as XZ,yaw:190,height:8.31},
];
export const frontPlants=[
 {p:[1154.7,1353.0] as XZ,r:1.55},{p:[1159.16,1354.3] as XZ,r:1.10},
 {p:[1164.54,1356.27] as XZ,r:1.27},{p:[1173.09,1355.50] as XZ,r:1.36},
 {p:[1183.25,1355.11] as XZ,r:.94},{p:[1194.5,1355.35] as XZ,r:.88},
 {p:[1201.45,1354.72] as XZ,r:1.28},{p:[1219.5,1355.82] as XZ,r:.82},
 {p:[1230.31,1357.8] as XZ,r:1.64},{p:[1238.62,1358.78] as XZ,r:1.30},
 {p:[1246.89,1359.37] as XZ,r:1.69},{p:[1255.32,1360.81] as XZ,r:1.34},
 {p:[1267.64,1360.17] as XZ,r:1.73},{p:[1273.81,1358.78] as XZ,r:1.40},
 {p:[1280.78,1357.46] as XZ,r:1.25},{p:[1287.98,1356.96] as XZ,r:.81},
];
const segments=(strip:readonly Strip[])=>strip.slice(1).map((b,i)=>[strip[i]!,b] as const);
export function bandLimits(strip:readonly Strip[],e:number):readonly [number,number]|undefined {
 for(const [a,b] of segments(strip)) if(e>=a[0]&&e<=b[0]){
  const t=(e-a[0])/(b[0]-a[0]);
  return [a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
 }
 return undefined;
}

/** No vehicle mesh. Calibrated first-pass centres between the visible paint
 * dividers of the 2026 outer row, not a legal inventory or auto-spawn list. */
const dividers=[1249.2,1251.8,1254.45,1257.00,1259.58,1262.30,1264.89,1267.54,1270.02,1272.71,1275.33,1277.90,1280.53,1283.09,1285.65,1288.12] as const;
export const krasavinskayaNorthParking=dividers.slice(1).map((b,i)=>{
 const e=(dividers[i]!+b)/2,outer=bandLimits(northApron,e)![1];
 return {id:"krasavinskaya-visible-row-"+(i+1),tile,sourceAreaId:"1498252",date:northFrontEvidence.date,source:[...witnesses],
  position:[e,asphalt,outer-2.52] as XYZ,yawDegrees:181,
  evidence:"observed-public-frontage-parking" as const,yawEvidence:"One painted north-side rank, aligned with the visible car noses.",
  access:"clearance-review" as const,autoPlace:false,
  footprintCheck:{lengthM:4.30,widthM:1.82,kind:"conservative-test-envelope" as const},
  uncertainty:{centreM:1.6,headingDegrees:12,boundaries:"Historical ground-plane fit; no legal or present capacity survey."}};
});
export const krasavinskayaNorthFrontageBounds={
 "x11-z14":[1149.98,1344,1152,1350] as const,
 "x12-z13":[1150,1340.2,1248,1344] as const,
 "x12-z14":[1150,1344,1248,1365.3] as const,
 "x13-z13":[1248,1342.49,1252,1344] as const,
 "x13-z14":[1248,1344,1292.2,1368.1] as const,
};

function segmentAt(a:Strip,b:Strip):XZ {return mid([a[0],(a[1]+a[2])/2],[b[0],(b[1]+b[2])/2]);}
function band(d:Survey,key:string,strip:readonly Strip[],kind:string,ink:Ink,y:number,id?:string) {
 for(const [i,[a,b]] of segments(strip).entries()){
  if(!owns(id,segmentAt(a,b)))continue;
  d.quad(key+"."+i,kind,ink,p([a[0],a[1]],y),p([b[0],b[1]],y),p([b[0],b[2]],y),p([a[0],a[2]],y),up);
 }
}
function kerb(d:Survey,key:string,a:XZ,b:XZ,low:boolean){
 const e=b[0]-a[0],n=b[1]-a[1],l=Math.hypot(e,n),t:XZ=[e/l,n/l],v:XZ=[-n/l,e/l],at=mid(a,b);
 if(l<.14)return;
 const width=.135,height=low?.068:.113;
 d.box(key+".concrete","curb","stone",[at[0]+v[0]*width/2,asphalt+height/2,at[1]+v[1]*width/2],t,v,l,height,width);
 if(d.lod==="near"){
  const cuts=Math.ceil(l/1.03),h=asphalt+height+.0009;
  for(let i=1;i<cuts;i++){
   const u=(i/cuts-.5)*l;
   const C=(du:number,dv:number):XYZ=>[at[0]+t[0]*(u+du)+v[0]*dv,h,at[1]+t[1]*(u+du)+v[1]*dv];
   d.quad(key+".joint."+i,"curbJoint","seamConcrete",C(-.009,.008),C(.009,.008),C(.009,width-.008),C(-.009,width-.008),up);
  }
 }
}
function frontage(d:Survey,key:string,strip:readonly Strip[],west:boolean,id?:string){
 band(d,key+".stock",strip,"roadsideAsphalt","roadWingTarmac",asphalt,id);
 for(const [i,[a,b]] of segments(strip).entries()){
  const m=segmentAt(a,b);
  if(!owns(id,m))continue;
  const left:XZ=[a[0],a[2]],right:XZ=[b[0],b[2]];
  if(i===0||i===strip.length-2)continue;
  kerb(d,key+".curb."+i,left,right,west||i<3);
  const aMargin=west?1.64:1.26,bMargin=west?1.78:1.31;
  // A narrow bevel from the photographed curb transitions into the
  // irregular pasture, never into the separate gravel road 6514213.
  const A:XZ=[a[0],Math.min(a[2]+aMargin,outsideArchivedDrive(a[0]))],
        B:XZ=[b[0],Math.min(b[2]+bMargin,outsideArchivedDrive(b[0]))];
  d.quad(key+".turf."+i,"roadsideVerge","roadsideTurf",p(left,.058),p(right,.058),p(B,.022),p(A,.022),up);
  for(const [j,[lo,hi]] of [[A[0],(A[0]+B[0])/2],[(A[0]+B[0])/2,B[0]]].entries()){
   const inside=(x:number)=>A[1]+(B[1]-A[1])*(x-A[0])/(B[0]-A[0]);
   const outside=(x:number)=>outsideArchivedDrive(x)-.35*(.6+.4*Math.sin(x*.37));
   if(outside(lo!)<=inside(lo!)||outside(hi!)<=inside(hi!))continue;
   d.quad(key+".field."+i+"."+j,"observedDryVerge","roadsideTurf",p([lo!,inside(lo!)],.022),p([hi!,inside(hi!)],.022),
     p([hi!,outside(hi!)],.022),p([lo!,outside(lo!)],.022),up);
  }
 }
}
function mast(d:Survey,i:number,at:XZ,yaw:number,h:number){
 const theta=yaw*Math.PI/180,n:XZ=[Math.sin(theta),Math.cos(theta)],key=prefix+"mast."+i;
 const P=(y:number,r=0):XYZ=>[at[0]+n[0]*r,ground+y,at[1]+n[1]*r];
 d.rod(key+".shoe","lampFoot","baseGray",P(0),P(.35),.100,.072,6);
 d.rod(key+".stand","lampMast","zinc",P(.27),P(h-.75),.070,.044,7);
 d.rod(key+".arm-pass-1","lampArm","zinc",P(h-.76),P(h-.22,.33),.045,.035,6);
 d.rod(key+".arm-pass-2","lampArm","zinc",P(h-.223,.325),P(h,.86),.035,.030,6);
 d.rod(key+".luminaire","lampShade","baseGray",P(h-.013,.80),P(h+.02,1.22),.078,.041,6);
 if(d.lod==="near")d.rod(key+".lens","lampOptic","white",P(h-.058,.89),P(h-.026,1.15),.049,.030,5);
}
function paints(d:Survey,id?:string){
 if(d.lod==="far")return;
 for(const [i,e] of dividers.entries()){
  const [a,b]=bandLimits(northApron,e)!;
  const n=b-.29, len=Math.min(n-a-.32,i%3===0?3.7:4.15);
  if(len<2.1||!owns(id,[e,n]))continue;
  const x=e+((i%3)-1)*.025,w=.080,h=asphalt+.004;
  // Wear at the outside end rather than an invented new line over the drive.
  d.quad(prefix+"parking-paint."+i,"observedParkingPaint",i%3===0?"roadPaintFadedWhite":"roadPaintHistoricWhite",
    p([x-w*.5,n],h),p([x+w*.5,n],h),p([x+w*.5,n-len],h),p([x-w*.5,n-len],h),up);
 }
}

/** Real-city block dressing only. Roads and enclosed sites remain their
 * original signed owners; no new routing or vehicles, no panorama pixels. */
export function drawKrasavinskayaNorthFrontage(d:Survey,id?:string):void {
 frontage(d,prefix+"west",westApron,true,id);
 frontage(d,prefix+"lot",northApron,false,id);
 for(const [i,strip] of walkStrips.entries())band(d,prefix+"walk."+i,strip,"publicWalk","footwayLinkPaving",.047,id);
 for(const [i,o] of frontMasts.entries())if(owns(id,o.p))mast(d,i,o.p,o.yaw,o.height);
 paints(d,id);
 for(const [i,{p:at,r}] of frontPlants.entries()){
  if(!owns(id,at))continue;
  // The actual herbaceous roadside strip reads low and irregular; the
  // scattered woody specimens behind it are not a line of equal spheres.
  const key=prefix+"heath."+i,count=d.lod==="far"?1:d.lod==="mid"?2:(i%4===0?2:3);
  for(let j=0;j<count;j++){
   const a=i*2.39996+j*2.18,q=j===0?.12:.29;
   const e=at[0]+r*q*Math.cos(a),n=at[1]+r*q*Math.sin(a),h=r*(.25+.065*j);
   if(d.lod==="near"&&j===0&&r>1.3)d.rod(key+".stem","shrubStem","bark",p(at,ground),[e,h,n],.021,.009,5);
   crown(d,key+".mass."+j,j%2===0?"leaf3":"leaf2",[e,ground+h,n],r*(.43-.04*j),r*(.27-.013*j),r*.38,i+j,true);
  }
 }
}
