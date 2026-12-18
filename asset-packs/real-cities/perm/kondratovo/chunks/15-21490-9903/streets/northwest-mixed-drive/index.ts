import {Survey,type Ink,type XYZ,type XZ} from "../../../../../../construction/observed-model";
import {measuredFoliage,type CrownKnot} from "../../../../../../construction/foliage-envelope";
import {courtyardCrownCoverage} from "../../../15-21490-9902/northwest-playgrounds/leaf-coverage";
import type {GalleryMesh,GalleryModel,GalleryValues} from "@scenurgy/asset-sdk";
import type {northwestRoad} from "../../../../construction/northwest-road";
import {buildNorthwestEastApron,eastApronSurvey,northwestEastApronParking} from "../northwest-east-apron";
import {drivePoint,mixedDriveSurvey,mixedDriveParking,right} from "./survey";
export {mixedDriveSurvey,mixedDriveParking} from "./survey";
type LOD="near"|"mid"|"far";const up:XYZ=[0,1,0],prefix="nw.drive19391052.";
const start=-31.55,turn=-5.35,k=-turn,R=k-2.10,arcLength=Math.PI*R/2,after=turn+arcLength;
const interp=(x:number,rows:readonly(readonly[number,number])[])=>{if(x<=rows[0]![0])return rows[0]![1];for(let i=1;i<rows.length;i++){const a=rows[i-1]!,b=rows[i]!;if(x<=b[0])return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);}return rows.at(-1)![1];};
const rightV=(t:number)=>2.10+interp(t,[[-32,0],[-17.3,0],[-16.8,.47],[-15.1,.47],[-14.6,0],[-5.35,0]]);
const walk=(t:number)=>interp(t,[[-32,1.20],[-23,1.45],[-17.3,1.48],[-16.8,1.10],[-15.1,1.14],[-14.6,1.45],[-8,1.49],[turn,1.41],[after,1.34],[after+7,1.20]]);
const lawn=(t:number)=>interp(t,[[-32,.65],[-27,1.1],[-20,1.34],[-12,1.84],[-7.4,1.10],[turn,.75],[after,.60],[after+7,1.30]]);
/** Continuous southern walkway rolled through the SW corner of the original
 * two roads. A photographed shallow curb inset is a setback, never an obstacle
 * in the vehicle lane. The original ground, graph, grades and entrances stay put. */
export function driveEdge(t:number,side:number,y:number):XYZ{
 if(t<=turn)return drivePoint(t,rightV(t)+side,y);
 if(t<=after){const a=-Math.PI/2+(t-turn)/R;return drivePoint(-k+(R-side)*Math.cos(a),k+(R-side)*Math.sin(a),y);}
 return drivePoint(-2.10-side,k+(t-after),y);
}
const lengthEnd=after+6.9;
function line(s:Survey,id:string,kind:string,ink:Ink,a:XYZ,b:XYZ,r:number){
 s.rod(prefix+id,kind,ink,a,b,r,r,s.lod==="near"?7:s.lod==="mid"?5:4);
}
export function drawMixedDrive(s:Survey){
 const sample=new Set([start,-28.3,-26.1,-24,-22.3,-20,-17.3,-16.8,-15.1,-14.6,-12,-8.25,turn,after,lengthEnd]);
 const n=s.lod==="far"?6:12;for(let i=0;i<=n;i++)sample.add(turn+arcLength*i/n);
 for(const t of [after+2.6,after+4.4])sample.add(t);
 const ts=[...sample].sort((a,b)=>a-b);
 function strip(tag:string,kind:string,ink:Ink,cb:(t:number)=>readonly[XYZ,XYZ],normal?:XYZ){
  for(let i=1;i<ts.length;i++){const a=cb(ts[i-1]!),b=cb(ts[i]!);
   s.quad(prefix+tag,kind,ink,a[0],b[0],b[1],a[1],normal??up);}
 }
 strip("curbFace","raisedRoadCurb","seamConcrete",t=>[driveEdge(t,0,.026),driveEdge(t,0,.147)],undefined);
 strip("curbCap","raisedRoadCurb","stone",t=>[driveEdge(t,0,.147),driveEdge(t,.105,.147)]);
 strip("walk","asphaltFootway","footwayLinkPaving",t=>[driveEdge(t,.105,.142),driveEdge(t,walk(t),.142)]);
 // The reciprocal views also see the LAND behind the small rail, not just
 // a ribbon of lawn under the posts. Keep the two visible foregarden fields,
 // separated by an open hard gap. The broad corner is a fan into a single
 // inner pivot; expanding an arc radially beyond its radius flips triangles.
 const root=(t:number):XYZ=>{
  if(t<=turn){const u=interp(t,[[start,start],[-14,-14],[-9.5,-9.6],[turn,-7.95]]),d=interp(t,[[start,4.59],[-28,6.24],[-24,7.36],[-22.3,8.48],[-18,9.05],[-15,9.07],[-12,9.50],[-9.5,9.61],[turn,9.72]]);
   return drivePoint(u,d,.104);}
  if(t<=after)return drivePoint(-7.95,9.72,.104);
  const a=(t-after)/6.9;return drivePoint(-7.95+1.91*a,9.72+(k+6.9-9.72)*a,.104);
 };
 for(let i=1;i<ts.length;i++){const a=ts[i-1]!,b=ts[i]!,mid=(a+b)*.5;
  if(mid>-26.1&&mid<-22.3){
   // A narrow publicly visible paved break, stopping short of every building.
   s.quad(prefix+"walkBreak","footwayBreak","footwayLinkPaving",driveEdge(a,walk(a),.141),driveEdge(b,walk(b),.141),root(b),root(a),up);continue;
  }
  s.quad(prefix+"foregarden","publicRoadsidePlanting","roadsideTurf",driveEdge(a,walk(a),.108),driveEdge(b,walk(b),.108),root(b),root(a),up);
 }
 // Fill only the wedge that a squared-off pair of source ribbons omitted.
 // The triangle fan ends at the original 2.1m band on BOTH roads.
 const corner=drivePoint(-2.10,2.10,.026);
 for(let i=0;i<n;i++)s.tri(prefix+"cornerApron","unmarkedJunctionPaving","roadWingTarmac",
  corner,driveEdge(turn+arcLength*i/n,0,.026),driveEdge(turn+arcLength*(i+1)/n,0,.026),up);
 const q=[start,-17.3,-16.8,-15.1,-14.6,turn];
 for(let i=1;i<q.length;i++){const a=q[i-1]!,b=q[i]!;
  if(rightV(a)>2.10001||rightV(b)>2.10001)s.quad(prefix+"insetApron","localAsphaltInset","roadWingTarmac",drivePoint(a,2.10,.026),drivePoint(b,2.10,.026),driveEdge(b,0,.026),driveEdge(a,0,.026),up);
 }
 // The opposite flank is visibly widened, NOT a painted parking lot. A short
 // unmarked north shoulder fits the two reference poses, then tapers into the corner.
 const park=[[-30.9,2.1],[-28.3,3.98],[-25.8,4.52],[-19.0,4.69],[-13.0,4.55],[-7.7,4.52],[-5.0,3.85],[-3.4,2.1]]as const;
 for(let i=1;i<park.length;i++){const [a,aw]=park[i-1]!,[b,bw]=park[i]!;
  s.quad(prefix+"northUnmarkedBay","unmarkedRoadShoulder","roadWingTarmac",drivePoint(a,-2.10,.026),drivePoint(b,-2.10,.026),drivePoint(b,-bw,.026),drivePoint(a,-aw,.026),up);
 }
 // Behind the parked silhouettes the opposite public edge has a low pale
 // curb with exposed earth, not a second mirror-image sidewalk.
 for(const [a,b] of [[-26.8,-19.5],[-17.9,-8.25]]as const){
  const ds=[a,...park.map(x=>x[0]).filter(t=>t>a&&t<b),b];
  for(let i=1;i<ds.length;i++){const x=ds[i-1]!,y=ds[i]!,A=interp(x,park),B=interp(y,park);
   s.quad(prefix+"oppositeLowCurb","lowBayCurb","seamConcrete",drivePoint(x,-A,.026),drivePoint(y,-B,.026),drivePoint(y,-B,.091),drivePoint(x,-A,.091),[right[0],0,right[1]]);
   s.quad(prefix+"oppositeLowCurbCap","lowBayCurb","stone",drivePoint(x,-A,.091),drivePoint(y,-B,.091),drivePoint(y,-B-.13,.091),drivePoint(x,-A-.13,.091),up);
   s.quad(prefix+"oppositeVerge","dryPublicVerge","vergeDirtTread",drivePoint(x,-A-.13,.085),drivePoint(y,-B-.13,.085),drivePoint(y,-B-.94,.062),drivePoint(x,-A-.83,.062),up);
  }
 }
 // The simple three-sided tube is much lighter than a solid fence. Retain the
 // photographed opening in the west approach. No house door, gate or traversal marker.
 for(const [a,b] of [[-30.8,-26.1],[-22.3,-5.35],[turn,after+6.0]]as const){
  const seg=Math.max(2,Math.ceil((b-a)/(s.lod==="far"?3.8:2.45)));
  const at=(t:number,y:number)=>driveEdge(t,walk(t)+.10,y);
  for(let i=0;i<=seg;i++){
   const t=a+(b-a)*i/seg,top=.858+.022*Math.sin(t*.43);
   if(!(a===turn&&i===0))line(s,"rail.post","publicLowRail","creamSlat",at(t,.102),at(t,top),.026);
   if(i){const p=a+(b-a)*(i-1)/seg;line(s,"rail.top","publicLowRail","creamSlat",at(p,.858+.022*Math.sin(p*.43)),at(t,top),.027);}
  }
 }
 // The summer views show low curb-side planting and higher soft shrubs further
 // along the straight frontage. Only these broad envelopes are photo-identified.
 for(const [name,from,to,H] of [["lowerGreen",-29.3,-26.8,.59],["purpleGreen",-21.4,-17.4,.74],["middleSoft",-14.4,-10.0,1.27],["cornerBush",-9.9,-6.5,1.84],["returnBorder",after+1.5,after+5.4,.73]]as const){
  const knots:CrownKnot[]=[];for(let i=0;i<4;i++){const t=from+(to-from)*i/3,m=walk(t)+.15+lawn(t)*.43,P=driveEdge(t,m,.13);knots.push([P[0],P[2],(.39+.08*Math.sin(i+from))*(i===0||i===3?.64:1),H*(i===0||i===3?.66:1),.115]);}
  measuredFoliage(s,prefix+"green."+name,knots,"cool");
 }
 // Distinct taller, leafy groups farther back can be seen above the inner
 // low border in both reciprocal 2023 shots; do not make a survey of planted
 // species, fill the whole street with cloned trees or extend behind a wall.
 const fields=[
  ["westBed",[[-29.1,5.8,.46,.86],[-28.4,5.95,.73,1.22],[-27.5,5.9,.45,1.06]]],
  ["mixedBed",[[-20.65,7.15,.42,1.46],[-19.7,7.50,.84,2.1],[-18.45,7.43,.68,1.48],[-17.8,7.55,.37,.93]]],
  ["centralShrub",[[-15.1,6.74,.44,1.37],[-14.45,6.99,.85,2.28],[-13.55,7.04,1.02,2.73],[-12.4,7.00,.84,2.27],[-11.65,6.95,.48,1.32]]],
  ["farShrub",[[-10.15,7.96,.41,1.28],[-9.31,7.88,.75,1.94],[-8.46,7.73,.79,1.73],[-7.95,7.48,.37,.95]]]
 ]as const;
 for(const [name,records]of fields){const knots:CrownKnot[]=records.map(([u,side,width,H])=>{const p=drivePoint(u,side,.11);return[p[0],p[2],width,H,.13];});
  measuredFoliage(s,prefix+"green."+name,knots,name==="farShrub"?"warm":"cool");
 }
}
const shade=(m:GalleryMesh,lod:LOD):GalleryMesh=>m.material==="real-cities:footwayLinkPaving"?{...m,material:"real-cities:dimResidentialAsphalt",stock:"asphalt",stockStrength:.33,color:[.42,.421,.42],roughness:.92}:m.material==="real-cities:creamSlat"?{...m,material:"real-cities:agedRoseVergeRail",color:[.69,.49,.42],stock:"metal",stockStrength:.46,roughness:.72,metallic:.28}:courtyardCrownCoverage(m,lod);
/** Survey-space geometry; only the outer provider applies native Z mirroring. */
export function buildNorthwestMixedDrive(lod:LOD,cell:string):GalleryModel{
 if(cell!==mixedDriveSurvey.cell)return{meshes:[]};const s=new Survey(lod);drawMixedDrive(s);
 return{meshes:s.model().meshes.map(m=>shade(m,lod)),facts:{sourceRoad:"19391052",photos:4}};
}
/** Keep the same independently addressable road card and its canonical archive
 * geometry. The district asks for DETAIL only, so the road is not drawn twice. */
export function withNorthwestMixedDrive(original:ReturnType<typeof northwestRoad>){
 return {...original,card:{...original.card,build:async(v:GalleryValues)=>{
  const raw=await original.card.build(v),lod=v.lod==="far"?"far":v.lod==="mid"?"mid":"near";
  if(v.heightMode==="archive")return raw;const cx=Number(raw.facts?.worldCentreEastM),cz=Number(raw.facts?.worldCentreNorthM);
  const local=[...buildNorthwestMixedDrive(lod,mixedDriveSurvey.cell).meshes,...buildNorthwestEastApron(lod,eastApronSurvey.cell).meshes].map(m=>({...m,positions:m.positions.map((p,i)=>i%3===0?p-cx:i%3===2?p-cz:p)}));
  return {...raw,meshes:[...raw.meshes,...local],facts:{...raw.facts,panoramaStations:new Set([...mixedDriveSurvey.photos.map(p=>p.station),...eastApronSurvey.stations]).size,unmarkedParkingPoses:mixedDriveParking.length+northwestEastApronParking.length,groundProfile:"west raised walk and unmarked shoulder; east motor court and public refuse enclosure; original line retained"}};
 }}};
}
