import type {Ink, Survey, XYZ, XZ} from "../../../../../construction/observed-model";
import {roadSign} from "../../../../../signs/public-street-signs";

const cell = "x11-z13";
const prefix = "kondratovo.krasavinskaya.crossing-street.";
const sourceTurfY = 0.018;
const turfY = 0.060;

type Verge = {readonly source: string; readonly ring: readonly XZ[]; readonly curb: readonly number[]};
export const krasavinskayaStreetEvidence = {
  sourceTile: "15/21492/9900",
  sourceHash: "6e31670d8710f57ec9ff7ba20f37f2184639be989583ccef82f3ce7689f82a65",
  stations: ["1408518859_648862868_23_1758789925", "1408517314_648864183_23_1758789922",
    "1408521197_648862936_23_1758788856", "1408519247_648860386_23_1758788849"],
  datedAppearance: "2025-09; approximate visual placement of pole/sign/bin centres; no camera image used as texture",
  crossing: "13257965",
  road: "20345640",
  verges: [
    {source:"1701885", ring:[[1079.369,1341.619],[1079.369,1341.937],[1085.713,1346.381],
      [1086.031,1346.381],[1088.570,1342.891],[1089.205,1341.622],[1089.206,1340.035],
      [1088.571,1339.083],[1084.130,1335.592],[1083.813,1335.592]], curb:[5,6,7,8,9]},
    {source:"1884170", ring:[[1093.969,1325.123],[1089.843,1330.199],[1090.160,1330.517],
      [1093.015,1333.056],[1094.284,1333.373],[1095.554,1333.374],[1096.823,1332.422],
      [1099.362,1329.567],[1099.045,1329.250],[1094.287,1325.123]], curb:[0,1,2,3,4,5,6]},
    {source:"3155414", ring:[[1078.422,1321.311],[1086.036,1327.342],[1086.353,1327.342],
      [1090.162,1322.584],[1090.162,1322.267],[1079.376,1313.379],[1079.059,1313.379],
      [1077.472,1315.917],[1076.837,1317.821],[1077.153,1319.725]], curb:[0,1,2,3]},
  ] satisfies readonly Verge[],
  crossingSigns: [{at:[1084.12,1337.20] as XZ,yaw:232,verge:"1701885"},
    {at:[1091.56,1330.57] as XZ,yaw:52,verge:"1884170"}],
  masts: [{at:[1082.72,1339.32] as XZ,toward:[.62,-.78] as XZ,height:7.55,verge:"1701885"},
    {at:[1095.85,1331.24] as XZ,toward:[-.61,.79] as XZ,height:7.65,verge:"1884170"}],
  bins: [{at:[1083.21,1337.95] as XZ,ink:"darkBlue" as Ink,verge:"1701885"},
    {at:[1083.71,1338.44] as XZ,ink:"weatheredAnthraciteRoof" as Ink,verge:"1701885"}],
} as const;

export const krasavinskayaStreetCellBounds = {[cell]: [1076.68,1313.24,1099.70,1346.61] as const};
const green = krasavinskayaStreetEvidence.verges;

export function insideStreetVerge(ring: readonly XZ[], [x,z]: XZ): boolean {
  let inside = false;
  for (let i=0, j=ring.length-1;i<ring.length;j=i++) {
    const [a,b]=ring[i]!,[c,d]=ring[j]!;
    if ((b>z)!==(d>z) && x < (c-a)*(z-b)/(d-b)+a) inside=!inside;
  }
  return inside;
}

function curb(d: Survey, verge: Verge, index: number){
  const ring=verge.ring, a=ring[index]!,b=ring[(index+1)%ring.length]!;
  const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),t:XZ=[dx/l,dz/l];
  const mid:XZ=[(b[0]+a[0])*.5,(b[1]+a[1])*.5];
  const left:XZ=[-t[1],t[0]];
  const sign=insideStreetVerge(ring,[mid[0]+left[0]*.02,mid[1]+left[1]*.02])?1:-1;
  const n:XZ=[sign*left[0],sign*left[1]];
  // Entire width behind the mapped turf edge; use only the photographed runs,
  // not a blocked loop across the walking approaches.
  const key=prefix+"curb."+verge.source+"."+index;
  const height=l<.42?.066:.106,width=.127;
  d.box(key+".body","publicCurb","stone",[mid[0]+n[0]*width*.5,sourceTurfY+height*.5,mid[1]+n[1]*width*.5],t,left,l,height,width);
  if(d.lod==="near"&&l>.58){
    const P=(u:number,v:number):XYZ=>[mid[0]+t[0]*u+n[0]*v,sourceTurfY+height+.0008,mid[1]+t[1]*u+n[1]*v];
    const panels=Math.ceil(l/1.03);
    for(let i=1;i<panels;i++){
      const u=(i/panels-.5)*l;
      d.quad(key+".joint."+i,"curbJoint","seamConcrete",P(u-.009,.008),P(u+.009,.008),P(u+.009,width-.008),P(u-.009,width-.008),[0,1,0]);
    }
  }
}

function mast(d:Survey, i:number, at:XZ, toward:XZ, height:number){
  const key=prefix+"mast."+i;
  const P=(h:number,r=0):XYZ=>[at[0]+toward[0]*r,turfY+h,at[1]+toward[1]*r];
  d.rod(key+".shoe","lampFoot","baseGray",P(0),P(.32),.092,.074,6);
  d.rod(key+".shaft","lampMast","zinc",P(.27),P(height-.27),.068,.043,7);
  d.rod(key+".rise","lampArm","zinc",P(height-.29),P(height-.045,.32),.041,.033,6);
  d.rod(key+".head","lampArm","zinc",P(height-.045,.31),P(height+.052,1.08),.033,.023,6);
  d.rod(key+".casing","lampShade","baseGray",P(height+.039,.98),P(height+.039,1.36),.065,.044,6);
  if(d.lod==="near") d.rod(key+".optic","lampOptic","white",P(height-.006,1.035),P(height-.006,1.30),.044,.033,5);
}
function bin(d:Survey, i:number,[x,z]:XZ,ink:Ink){
  const key=prefix+"bin."+i,t:XZ=[.78,.626],n:XZ=[-.626,.78];
  const P=(u:number,y:number,v:number):XYZ=>[x+t[0]*u+n[0]*v,turfY+y,z+t[1]*u+n[1]*v];
  d.box(key+".case","publicServiceBin",ink,P(0,.39,0),t,n,.53,.69,.51);
  d.box(key+".lid","publicServiceBin",ink,P(0,.755,0),t,n,.575,.065,.56);
  if(d.lod==="near") for(const u of [-.22,.22]) d.rod(key+".wheel."+u,"binWheel","black",P(u-.023,.058,-.226),P(u+.023,.058,-.226),.054,undefined,6);
}
function visibleTurf(d:Survey,verge:Verge){
  const ring=verge.ring, key=prefix+"island."+verge.source;
  // The straight display corridor can overhang the original grass by about
  // a metre at the corner. Restore the photographed turf inside the exact
  // source shape, just below the curb top. Do not shift any road axis.
  const center:XYZ=[ring.reduce((sum,p)=>sum+p[0],0)/ring.length,turfY,ring.reduce((sum,p)=>sum+p[1],0)/ring.length];
  const at=(p:XZ,h:number):XYZ=>[p[0],h,p[1]];
  for(let i=0;i<ring.length;i++){
    const a=ring[i]!,b=ring[(i+1)%ring.length]!;
    d.tri(key,"retainedTurf","roadsideTurf",center,at(a,turfY),at(b,turfY),[0,1,0]);
    if(!verge.curb.includes(i))d.quad(key+".edge","retainedTurfEdge","soil",at(a,turfY),at(a,sourceTurfY),at(b,sourceTurfY),at(b,turfY),[b[1]-a[1],0,a[0]-b[0]]);
  }
}
function blades(d:Survey,v: Verge){
  // Constrained, repeatable little groups of real grass blades on already
  // mapped turf. Perturbation adds height/colour without moving the boundary.
  let seed=Number(v.source);
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/0x100000000;};
  const ring=v.ring,x=ring.map(p=>p[0]),z=ring.map(p=>p[1]),x0=Math.min(...x),z0=Math.min(...z);
  const x1=Math.max(...x),z1=Math.max(...z),samples=d.lod==="near"?180:84;
  for(let i=0;i<samples;i++){
    const e=x0+rand()*(x1-x0),n=z0+rand()*(z1-z0),h=.023+.074*rand(),angle=rand()*Math.PI*2;
    const inset=.135;
    if(!([[-inset,-inset],[-inset,inset],[inset,-inset],[inset,inset]] as const).every(([dx,dz])=>insideStreetVerge(ring,[e+dx,n+dz]))) continue;
    for(let j=0;j<(d.lod==="near"?3:2);j++){
      const a=angle+j*Math.PI/3,dx=Math.cos(a)*.016,dz=Math.sin(a)*.016;
      const baseE=e+.028*Math.sin(a),baseN=n+.028*Math.cos(a);
      d.tri(prefix+"turf."+v.source+"."+i,"vergeGrass",j===1?"leaf2":"leaf3",
        [baseE-dx,turfY+.002,baseN-dz],[baseE+dx,turfY+.002,baseN+dz],
        [baseE+dz*1.6,turfY+h*(1-j*.15),baseN-dx*1.6],[Math.sin(a),.12,-Math.cos(a)]);
    }
  }
}

/** Dress the photographed public crossing, never replace the source ground,
 * add a path, duplicate zebra 13257965, or infer a residential fence. */
export function drawKrasavinskayaStreet(d:Survey,id?:string):number{
  if(id!==undefined&&id!==cell)return 0;
  let geometryOwners=0;
  for(const verge of green){
    visibleTurf(d,verge);
    verge.curb.forEach(index=>curb(d,verge,index));
    if(d.lod!=="far")blades(d,verge);
    geometryOwners++;
  }
  for(const [i,sign] of krasavinskayaStreetEvidence.crossingSigns.entries()){
    roadSign(d,prefix+"sign."+i,"crossing",...sign.at,sign.yaw,true,2.50);geometryOwners++;
  }
  for(const [i,p] of krasavinskayaStreetEvidence.masts.entries()){mast(d,i,p.at,p.toward,p.height);geometryOwners++;}
  if(d.lod!=="far") for(const [i,p] of krasavinskayaStreetEvidence.bins.entries()){bin(d,i,p.at,p.ink);geometryOwners++;}
  return geometryOwners;
}
