import type {Ink,Survey,XZ,XYZ} from "../../../../construction/observed-model";
import {roadSign} from "../../../../signs/public-street-signs";
import type {AreaTile} from "../../area/types";
import {southCrossingOwner} from "./owners";
import {drawCentralApron} from "./central-aprons";
import {drawKamskayaApproaches} from "./kamskaya-approaches";
import {drawRingFoliage} from "../15-21491-9903/sadovoe-verge-foliage";
import {drawCultureWalkConnection} from "../15-21491-9903/culture-public-connection";
import {drawSadovoeRingCorridor} from "../sadovoe-ring-corridor";
import {ringEast2025} from "../sadovoe-ring-corridor/east-survey";
export {southCrossingAxisIds,southCrossingCells} from "./owners";

type Cell = (typeof southCrossingOwner)[keyof typeof southCrossingOwner];
type PaintPattern = Readonly<{center:XZ;span:number;run:number;bands:number;bandWidth:number;alternating?:boolean;
 variant?:"clear-alternate"|"eroded-alternate";wornBands?:readonly number[]}>;
type CrossingPost = Readonly<{role:"north"|"south";position:XZ;faceAzimuth:number;doubleFace?:boolean;uncertaintyM:number;heightM?:number}>;
type ReviewedCrossing=Readonly<{
 id:string;sourceTile:string;gameCell:Cell;archiveAxis:readonly [XZ,XZ,...XZ[]];roadPart:string;
 paint:PaintPattern;auxPaint?:PaintPattern;posts:readonly CrossingPost[];
 groundSources:readonly string[];curbs:readonly (readonly [XZ,XZ])[];
 witnesses:readonly string[];date:string;notes:string;visualPavementWing?:boolean;
}>;

/** East/North metres on the city-wide reference plane. Paint dimensions and
 * post positions are local fits against public photographs, not survey marks.
 * The archived crossing line is still independently inspectable at these coordinates.
 * No site is at an institutional access point; no private driveways are modeled.
 */
export const southCrossingEvidence=[
 {
  id:"13216027",sourceTile:"15/21490/9903",gameCell:southCrossingOwner["13216027"],archiveAxis:[[222.94,-371.59],[223.25,-364.28]],roadPart:"11852634",
  // September 2025 confirms seven white bars and a farther two-row
  // checker pattern. Only the paint is visible enough to fit; no physical
  // hump height or additional braking/traffic behavior is guessed.
  paint:{center:[221.29,-368.12],span:6.04,run:3.43,bands:7,bandWidth:.42},
  auxPaint:{center:[227.02,-368.72],span:5.95,run:.58,bands:15,bandWidth:.39},
  posts:[
   {role:"north",position:[223.63,-364.99],faceAzimuth:275,doubleFace:true,uncertaintyM:.60},
   {role:"south",position:[223.25,-374.05],faceAzimuth:95,uncertaintyM:1.25},
  ],
  groundSources:["18787653","1705371","3873433"],
  // Partial concrete edge on the north lawn. Copied two points from the
  // mapped lawn edge and interpolated only between them. The pedestrian
  // ramp and the road themselves are not overlaid by a secondary surface.
  curbs:[[[225.79,-364.92],[230.26,-365.32]]],
  witnesses:["1408431242_649033798_23_1759225472","1408434242_649034068_23_1759225466","1408430705_649032631_23_1691909193"],
  date:"2025-09-15",notes:"White zebra and separate checker paint; no surveyed hump height or reshaped road.",
 },
 {
  id:"17391250",sourceTile:"15/21491/9903",gameCell:southCrossingOwner["17391250"],archiveAxis:[[333.80,-381.10],[334.44,-374.12]],roadPart:"11852634",
  // Reciprocal road views in September 2025 distinguish seven white
  // bars over the junction and separate old checker paint 22 m to the west.
  // The September road never mixes in the older alternating paint.
  paint:{center:[332.99,-378.02],span:5.06,run:2.96,bands:7,bandWidth:.40},
  auxPaint:ringEast2025.checker,
  posts:[
   {role:"south",position:[330.82,-382.49],faceAzimuth:275,doubleFace:true,heightM:2.99,uncertaintyM:.91},
   {role:"north",position:[335.10,-371.30],faceAzimuth:95,uncertaintyM:1.35},
  ],
  groundSources:["2104644","18383457","4708400","4708399","3873341","14816743"],
  curbs:[[[334.12,-383.64],[334.12,-381.42]]],
  witnesses:ringEast2025.stations,
  date:ringEast2025.date,notes:"Seven white bars and distinct western checker from 2025; the older alternating paint is retained as dated evidence only.",
 },
 {
  id:"4939183",sourceTile:"15/21491/9903",gameCell:southCrossingOwner["4939183"],
  archiveAxis:[[384.93,-193.73],[390.33,-189.92],[394.14,-187.38]],roadPart:"13565979",visualPavementWing:true,
  paint:{center:[390.08,-190.77],span:10.22,run:3.16,bands:17,bandWidth:.42,variant:"clear-alternate"},
  posts:[
   {role:"south",position:[383.22,-190.13],faceAzimuth:144,heightM:3.15,uncertaintyM:1.1},
   {role:"north",position:[396.40,-186.10],faceAzimuth:320,heightM:2.45,doubleFace:true,uncertaintyM:.85},
  ],
  groundSources:["3873338","2073294","1705050","18438037"],
  curbs:[[[380.80,-188.84],[383.35,-191.83]]],
  witnesses:["1408449591_649016249_23_1759222386","1408447664_649013880_23_1759222390","1408451410_649018708_23_1759222383"],
  date:"2025-09-15",notes:"Alternating paint over the wider Kamaskaya pavement. Stripe count approximate where an archival vehicle occludes the southwest end.",
 },
 {
  id:"13248060",sourceTile:"15/21491/9903",gameCell:southCrossingOwner["13248060"],
  archiveAxis:[[375.37,-161.35],[382.67,-169.92],[391.60,-180.72]],roadPart:"3495707",visualPavementWing:true,
  paint:{center:[383.25,-171.54],span:20.80,run:3.26,bands:28,bandWidth:.44,variant:"eroded-alternate",wornBands:[1,2,4,5,8,12,20,22,25]},
  posts:[{role:"north",position:[379.55,-162.0],faceAzimuth:125,heightM:2.15,uncertaintyM:1.65}],
  groundSources:["10070966","18357094","3873338"],
  curbs:[],
  witnesses:["1408447664_649013880_23_1759222390","1408450235_649012971_23_1759224409","1408449591_649016249_23_1759222386"],
  date:"2025-09-15",notes:"Faded shifted apron marking on Centralnaya, not the bright crossing over Kamaskaya. Only its independently matched north post is added.",
 },
] as const satisfies readonly ReviewedCrossing[];

/** The travel/stripe axes are orthogonal outside the original position data.
 * Each site retains its own oblique archive angle; guessing north/south
 * from a road class would rotate stripes away from the actual curb lines. */
function project(centre:XZ,across:XZ,travel:XZ,u:number,v:number,y:number):XYZ{
 return [centre[0]+u*across[0]+v*travel[0],y,centre[1]+u*across[1]+v*travel[1]];
}
function paintStrip(d:Survey,part:string,ink:Ink,m:PaintPattern,across:XZ,travel:XZ,u:number,v:number,width:number,length:number){
 const q=(x:number,z:number)=>project(m.center,across,travel,u+x*width*.5,v+z*length*.5,.045);
 d.quad(part,"trafficPaint",ink,q(-1,-1),q(1,-1),q(1,1),q(-1,1),[0,1,0]);
}
/** Small supported curb fragments rather than another blanket asphalt slab.
 * The separate paint is always above the unmodified source road's 25mm
 * visualization offset. No additional driving collision shape is introduced. */
function curb(d:Survey,id:string,a:XZ,b:XZ){
 const l=Math.hypot(b[0]-a[0],b[1]-a[1]),t:XZ=[(b[0]-a[0])/l,(b[1]-a[1])/l],n:XZ=[-t[1],t[0]];
 const sections=d.lod==="near"?Math.max(1,Math.round(l/.65)):1;
 for(let j=0;j<sections;j++){
  const f=(j+.5)/sections;
  // 92mm exposed vertical face, narrow rock face and mortar joint (Near).
  d.box(id+".stone"+j,"publicCurb","sill",[a[0]+(b[0]-a[0])*f,.046,a[1]+(b[1]-a[1])*f],
   t,n,l/sections-(sections===1?0:.013),.092,.106);
 }
}
/** Pure rendering boundary. Supply the original local source features (not
 * the version filtered to suppress its old single gray crossing axis).
 * Cell scope and source-presence checks keep each object single-owned. */
export function drawSouthCrossings(d:Survey,tiles:readonly AreaTile[],gameCell?:string){
 let sites=0,bars=0,alternateSquares=0,signs=0,curbLengths=0,pavementArea=0;
 for(const p of southCrossingEvidence){
  if(gameCell&&p.gameCell!==gameCell)continue;
  const t=tiles.find(t=>t.key===p.sourceTile&&t.available);
  if(!t?.streets.some(f=>f.kind==="crossing"&&f.id===p.id))continue;
  const a=p.archiveAxis[0],b=p.archiveAxis.at(-1)??p.archiveAxis[1],l=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const across:XZ=[(b[0]-a[0])/l,(b[1]-a[1])/l],travel:XZ=[across[1],-across[0]],prefix="sadovoe.cross"+p.id;
  if("visualPavementWing" in p)pavementArea+=drawCentralApron(d,p.id,prefix+".apron");
  const m:PaintPattern=p.paint;
  for(let i=0;i<m.bands;i++){
   const u=(m.span-m.bandWidth)*(i/(m.bands-1)-.5),id=prefix+".zebra."+i;
   const ink:Ink=m.variant==="clear-alternate"?(i%2?"roadPaintBrightYellow":"roadPaintHistoricWhite"):
    m.variant==="eroded-alternate"?(i%2?"roadPaintErodedYellow":"roadPaintFadedWhite"):
     m.alternating?(i%2?"roadPaintFadedYellow":"roadPaintFadedWhite"):"roadPaintHistoricWhite";
   // The degraded crossing has long areas worn through to the asphalt. Leave
   // a real geometric gap in those bands at every LOD, without copied photos.
   if(m.wornBands?.includes(i)){
    paintStrip(d,id,ink,m,across,travel,u,-m.run*.34,m.bandWidth*.76,m.run*.23);
    paintStrip(d,id,ink,m,across,travel,u,m.run*.27,m.bandWidth*.9,m.run*.35);
   }else paintStrip(d,id,ink,m,across,travel,u,0,m.bandWidth,m.run);
   bars++;
  }
  if("auxPaint" in p){
   const x:PaintPattern=p.auxPaint;
   for(let j=0;j<2;j++)for(let i=j;i<x.bands;i+=2){
    const u=(x.span-x.bandWidth)*(i/(x.bands-1)-.5);
    paintStrip(d,prefix+".checker."+j+"."+i,"roadPaintHistoricWhite",x,across,travel,u,(j-.5)*.33,x.bandWidth,.25);
    alternateSquares++;
   }
  }
  const posts:readonly CrossingPost[]=p.posts;
  for(const s of posts){
   const [e,n]=s.position,k=s.faceAzimuth*Math.PI/180,id=prefix+".sign."+s.role;
   roadSign(d,id+".front","crossing",e,n,s.faceAzimuth,true,s.heightM);
   // Both approach views show the same bright shield on this pole. The back
   // plate offset leaves a real thickness, not a coplanar second graphic.
   if("doubleFace" in s&&s.doubleFace)roadSign(d,id+".back","crossing",e-.055*Math.sin(k),n-.055*Math.cos(k),s.faceAzimuth+180,false,s.heightM);
   signs++;
  }
  for(const [i,[a,b]] of p.curbs.entries()){curb(d,prefix+".curb."+i,a,b);curbLengths+=Math.hypot(b[0]-a[0],b[1]-a[1]);}
  sites++;
 }
 return {...drawCultureWalkConnection(d,tiles,gameCell),...drawRingFoliage(d,tiles,gameCell),...drawKamskayaApproaches(d,tiles,gameCell),...drawSadovoeRingCorridor(d,tiles,gameCell),southCrossings:sites,southZebraBars:bars,southCheckerSquares:alternateSquares,southCrossingSignPosts:signs,southObservedCurbM:curbLengths,southObservedPavementWingM2:pavementArea};
}
