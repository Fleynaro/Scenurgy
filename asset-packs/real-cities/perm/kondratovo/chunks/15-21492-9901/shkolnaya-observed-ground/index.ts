import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import data from "./generated.json";
import {drawShkolnayaWestStreetRun,shkolnayaWestStreetRunBounds} from "../observed-shkolnaya-west-street-run";
import {drawShkolnayaNorthForecourt,shkolnayaNorthForecourtBounds} from "../observed-shkolnaya-north-forecourt";
import {drawShkolnayaKrasavinskayaWalk,shkolnayaKrasavinskayaWalkBounds} from "../observed-shkolnaya-krasavinskaya-walk";
import {drawKrasavinskayaCentralCourt,krasavinskayaCentralCourtBounds} from "../observed-krasavinskaya-central-court";
import {drawKrasavinskayaMarketCourt,krasavinskayaMarketCourtBounds} from "../observed-krasavinskaya-market-court";
import {drawKrasavinskayaSouthHedge,krasavinskayaSouthHedgeBounds} from "../observed-krasavinskaya-south-hedge";
import {drawKrasavinskayaWestCourt,krasavinskayaWestCourtBounds} from "../../15-21492-9900/observed-krasavinskaya-west-court";
import {drawKrasavinskayaNorthLinks,krasavinskayaNorthLinksBounds} from "../../15-21492-9900/observed-krasavinskaya-north-links";
import {drawShkolnayaEntranceFrontages} from "./entrance-frontages";
import {drawYablokovaCourtyard,yablokovaCourtyardBounds} from "../yablokova-observed-courtyard";
import {drawShkolnayaInnerPassage,shkolnayaInnerPassageBounds} from "../shkolnaya-inner-passage";
import {drawShkolnayaEastExit,shkolnayaEastExitBounds} from "../shkolnaya-east-exit";

import {drawTealCourt,tealCourtBounds} from "../../15-21491-9901/teal-residential-court";

import {drawShkolnayaCrossingVerges,shkolnayaCrossingVergeBounds} from "../observed-shkolnaya-verges";

import {public4071072825,public4071072825Bounds} from "../observed-public-4071072825";

import {drawClinicVerge,clinicVergeBounds} from "../observed-clinic-verge";

import {drawOutdoorArtemyevskayaWalk,outdoorArtemyevskayaWalkBounds} from "../observed-artemyevskaya-street-walk";

import {drawShkolnayaCourtConnector,shkolnayaCourtConnectorBounds} from "../observed-shkolnaya-court-connector";

import {drawShkolnayaNorthRow,shkolnayaNorthRowBounds} from "../observed-shkolnaya-north-row";

import {drawShkolnayaNorthwestLane,shkolnayaNorthwestLaneBounds} from "../observed-shkolnaya-northwest-lane";

import {drawShkolnayaCourtSpine,shkolnayaCourtSpineBounds} from "../observed-shkolnaya-court-spine";

import {drawYablokovaEastCourt,yablokovaEastCourtBounds} from "../observed-yablokova-east-court";

import {drawArtemyevskayaInnerCourt,artemyevskayaInnerCourtBounds} from "../observed-artemyevskaya-inner-court";

const sharedBounds:Record<string,readonly number[]>={...data.bounds};
for(const [cell,b] of [...Object.entries(yablokovaCourtyardBounds),...Object.entries(shkolnayaInnerPassageBounds),...Object.entries(shkolnayaEastExitBounds),...Object.entries(tealCourtBounds),...Object.entries(shkolnayaCrossingVergeBounds),...Object.entries(public4071072825Bounds),...Object.entries(clinicVergeBounds),...Object.entries(outdoorArtemyevskayaWalkBounds),...Object.entries(shkolnayaCourtConnectorBounds),...Object.entries(shkolnayaNorthRowBounds),...Object.entries(shkolnayaNorthwestLaneBounds),...Object.entries(shkolnayaCourtSpineBounds),...Object.entries(yablokovaEastCourtBounds),...Object.entries(artemyevskayaInnerCourtBounds)]){
 const p=sharedBounds[cell];
 sharedBounds[cell]=p?[Math.min(p[0]!,b[0]!),Math.min(p[1]!,b[1]!),Math.max(p[2]!,b[2]!),Math.max(p[3]!,b[3]!)]:b;
}
for(const [cell,b] of [...Object.entries(shkolnayaWestStreetRunBounds),...Object.entries(shkolnayaNorthForecourtBounds),...Object.entries(shkolnayaKrasavinskayaWalkBounds),...Object.entries(krasavinskayaCentralCourtBounds),...Object.entries(krasavinskayaWestCourtBounds),...Object.entries(krasavinskayaSouthHedgeBounds),...Object.entries(krasavinskayaMarketCourtBounds),...Object.entries(krasavinskayaNorthLinksBounds)]){
 const p=sharedBounds[cell];
 sharedBounds[cell]=p?[Math.min(p[0]!,b[0]!),Math.min(p[1]!,b[1]!),Math.max(p[2]!,b[2]!),Math.max(p[3]!,b[3]!)]:b;
}
export const shkolnayaObservedGroundBounds=Object.freeze(sharedBounds) as Readonly<typeof data.bounds & typeof yablokovaCourtyardBounds & typeof shkolnayaInnerPassageBounds & typeof shkolnayaEastExitBounds & typeof tealCourtBounds & typeof shkolnayaCrossingVergeBounds & typeof public4071072825Bounds & typeof clinicVergeBounds & typeof outdoorArtemyevskayaWalkBounds & typeof shkolnayaCourtConnectorBounds & typeof shkolnayaNorthRowBounds & typeof shkolnayaNorthwestLaneBounds & typeof shkolnayaCourtSpineBounds & typeof yablokovaEastCourtBounds & typeof artemyevskayaInnerCourtBounds & typeof shkolnayaWestStreetRunBounds>;
export const shkolnayaObservedGroundMetrics=data.metrics;
export const shkolnayaObservedGroundEvidence=source.observations;
type Props={tag:string;kind:string;at:readonly number[];cell:string;height?:number;radius?:number;ends?:readonly (readonly number[])[]};
const p=(a:number[],y:number):XYZ=>[a[0]!/1000,y,a[1]!/1000];
const cells:Readonly<Record<string,Readonly<Record<string,number[][][]>>>>=data.cells;
const props:readonly Props[]=data.props;

function deciduous(s:Survey,key:string,x:number,z:number,h:number,r:number){
 const sides=s.lod==="near"?8:6,layers=s.lod==="near"?4:3;
 s.rod(key+".trunk","treeTrunk","bark",[x,0,z],[x,h*.72,z],.085,.024,sides);
 for(let i=0;i<(s.lod==="near"?3:2);i++){
  const cx=x+(i%2===0?.19:-.20)*r,cz=z+(i-1)*r*.23,cy=h*(.70+i*.064);
  const canopy=(az:number,el:number)=>{
   const a=az/sides*Math.PI*2,e=el/layers*Math.PI,c=Math.cos(e),f=Math.sin(e),w=1+.09*Math.sin(3*a+i);
   const n:XYZ=[Math.cos(a)*f,c,Math.sin(a)*f];
   return {v:[cx+n[0]*r*w,cy+n[1]*h*.20,cz+n[2]*r*w] as XYZ,n};
  };
  for(let j=0;j<layers;j++)for(let k=0;k<sides;k++){
   const a=canopy(k,j),b=canopy(k+1,j),c=canopy(k+1,j+1),d=canopy(k,j+1);
   const ink=i===0?"canopyCool":i===1?"canopyOlive":"canopyLeafTip";
   s.tri(key+".canopy","coarseDeciduousCrown",ink,a.v,b.v,c.v,b.n,[a.n,b.n,c.n]);
   s.tri(key+".canopy","coarseDeciduousCrown",ink,a.v,c.v,d.v,b.n,[a.n,c.n,d.n]);
  }
 }
}
function guard(s:Survey,key:string,h:Props){
 const [a,b]=h.ends!,dx=b![0]!-a![0]!,dz=b![1]!-a![1]!,l=Math.hypot(dx,dz),t:XZ=[dx/l,dz/l],n:XZ=[-t[1],t[0]];
 for(const y of [.35,.66])s.box(key+".rail","coarseLowRailing","mustardPanel",[h.at[0]!,y,h.at[1]!],t,n,l,.036,.034);
 const count=Math.max(2,Math.ceil(l/1.6)+1);
 for(let i=0;i<count;i++){const f=i/(count-1),x=a![0]!+dx*f,z=a![1]!+dz*f;s.box(key+".post","coarseLowRailing","mustardPanel",[x,.36,z],t,n,.045,.72,.045);}
}
function light(s:Survey,key:string,x:number,z:number,h:number){
 s.rod(key+".pole","streetLampPole","zinc",[x,0,z],[x,h,z],.068,.047,s.lod==="near"?8:5);
 s.rod(key+".arm","streetLampArm","zinc",[x,h-.04,z],[x-.58,h+.07,z+.13],.032,.023,5);
 s.box(key+".head","daytimeStreetLamp","black",[x-.64,h+.07,z+.15],[1,0],[0,1],.29,.073,.19);
}

/** Fixed source lawn outlines and small panorama-supported categories with
 * explicitly coarse placement. Far keeps lawful ground polygons only. */
export function drawShkolnayaObservedGround(s:Survey,cell?:string){
 drawShkolnayaWestStreetRun(s,cell);
 drawShkolnayaNorthForecourt(s,cell);
 drawShkolnayaKrasavinskayaWalk(s,cell);
 drawKrasavinskayaCentralCourt(s,cell);
 drawKrasavinskayaWestCourt(s,cell);
 drawKrasavinskayaSouthHedge(s,cell);
 drawKrasavinskayaMarketCourt(s,cell);
 drawKrasavinskayaNorthLinks(s,cell);
 let triangles=0,items=0;
 for(const [id,parts] of Object.entries(cells)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [sourceId,ts] of Object.entries(parts))for(const [a,b,c] of ts){
   s.tri("kondratovo.shkolnaya.lawn."+sourceId+"."+id,"mappedLawn","roadsideTurf",p(a!,.009),p(b!,.009),p(c!,.009),[0,1,0]);
   triangles++;
  }
 }
 if(s.lod!=="far")for(const q of props){
  if(cell!==undefined&&cell!==q.cell)continue;
  const [x,z]=q.at,key="kondratovo.shkolnaya.verge."+q.tag;
  if(q.kind==="tree")deciduous(s,key,x!,z!,q.height!,q.radius!);
  else if(q.kind==="rail")guard(s,key,q);
  else light(s,key,x!,z!,q.height!);
  items++;
 }
 const frontage=drawShkolnayaEntranceFrontages(s,cell);
 const courtyard=drawYablokovaCourtyard(s,cell);
 const passage=drawShkolnayaInnerPassage(s,cell);
 const eastExit=drawShkolnayaEastExit(s,cell);
 return {triangles,items,frontage,courtyard,passage,eastExit,tealCourt:drawTealCourt(s,cell),verges:drawShkolnayaCrossingVerges(s,cell),publicExterior:public4071072825.place(s,cell),clinicVerge:drawClinicVerge(s,cell),outdoorStreetWalk:drawOutdoorArtemyevskayaWalk(s,cell),courtConnector:drawShkolnayaCourtConnector(s,cell),northRow:drawShkolnayaNorthRow(s,cell),northwestLane:drawShkolnayaNorthwestLane(s,cell),courtSpine:drawShkolnayaCourtSpine(s,cell),yablokovaEast:drawYablokovaEastCourt(s,cell),artemyevskayaInner:drawArtemyevskayaInnerCourt(s,cell)};
}
