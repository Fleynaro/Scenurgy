
import type {Ink, Survey, XYZ, XZ} from "../../../../../construction/observed-model";
import {drawEastCourt} from "./court";
import {drawFourApproach} from "./four-approach";
import {drawTransitEdge,transitEdgeBounds} from "./transit";
import {drawEastThroughCrossing,eastThroughCrossingBounds} from "./east-through-crossing";
import {drawNorthRetailWalk,northRetailWalkBounds} from "./north-retail-walk";
import source from "./streetfront.source.json";
import baked from "./streetfront.generated.json";

type Kind="road"|"walk"|"green";
type CellPatch=Readonly<Partial<Record<Kind,readonly number[][][]>>>;
type Fixture={readonly id:string;readonly cell:string;readonly height:number}&(
 {readonly kind:"lamp";readonly at:readonly number[];readonly head:readonly number[]} |
 {readonly kind:"shrub";readonly at:readonly number[]} |
 {readonly kind:"fence";readonly a:readonly number[];readonly b:readonly number[]});
const patches:Readonly<Record<string,CellPatch>>=baked.cells;
const fixtures=source.fixtures as readonly Fixture[];
const streetfrontBounds:Record<string,number[]>=structuredClone(baked.bounds);
for(const [id,b] of [...Object.entries(transitEdgeBounds),...Object.entries(eastThroughCrossingBounds),...Object.entries(northRetailWalkBounds)]){
 const old=streetfrontBounds[id];
 streetfrontBounds[id]=old?[Math.min(old[0]!,b[0]!),Math.min(old[1]!,b[1]!),Math.max(old[2]!,b[2]!),Math.max(old[3]!,b[3]!)]:b;
}
export const eastStreetfrontBounds=Object.freeze(streetfrontBounds);
export const eastStreetfrontSource=source;
const palette={road:["sourceLocalAccess","roadWingTarmac",.031],walk:["sourcePedestrianPaving","footwayLinkPaving",.047],green:["sourceLawn","roadsideTurf",.015]} as const satisfies Record<Kind,readonly [string,Ink,number]>;
const owner="kondratovo.expansion.eastStreetfront.";
const to=(h:number)=>(p:number[]):XYZ=>[p[0]!/1000,h,p[1]!/1000];

/** The pavement and lawns have archive-owned XY rings. Furniture uses visible
 * panorama footpoints, estimated with a level datum; no lane or building moves. */
export function drawEastStreetfront(s:Survey,cell?:string):void{
 drawTransitEdge(s,cell);
 drawEastThroughCrossing(s,cell);
 drawNorthRetailWalk(s,cell);
 drawEastCourt(s,cell);
 drawFourApproach(s,cell);
 for(const [id,cellPatches] of Object.entries(patches)){
  if(cell!==undefined&&cell!==id)continue;
  for(const kind of ["road","walk","green"] as const){
   const [label,ink,height]=palette[kind],at=to(height);
   for(const [a,b,c] of cellPatches[kind]??[]){
    s.tri(owner+kind+"."+id,label,ink,at(a!),at(b!),at(c!),[0,1,0]);
   }
  }
 }
 for(const f of fixtures){
  if(cell!==undefined&&cell!==f.cell)continue;
  const id=owner+f.id;
  if(f.kind==="lamp"){
   const [x,z]=f.at as XZ,[dx,dz]=f.head as XZ, y=f.height,d=Math.hypot(dx,dz);
   const v:XZ=[dx/d,dz/d],n:XZ=[-v[1],v[0]];
   const at=(along:number,h:number):XYZ=>[x+v[0]*along,h,z+v[1]*along];
   s.rod(id,"streetLamp","panelConcrete",at(0,.01),at(0,y-.8),.112,.065);
   s.rod(id,"streetLamp","zinc",at(0,y-.8),at(.37,y-.15),.053,.040);
   s.rod(id,"streetLamp","zinc",at(.37,y-.15),at(.75,y),.04,.037);
   s.box(id,"streetLamp","zinc",at(.87,y),v,n,.29,.075,.16);
   if(s.lod!=="far")s.box(id,"lampDiffuser","skyGlass",at(.89,y-.035),v,n,.185,.018,.112);
  } else if(f.kind==="shrub"){
   // Only the low observed clump: use branching foliage silhouettes instead of an invented tree row.
   const [x,z]=f.at as XZ,h=f.height;
   for(const [i,[ox,oz,w,rise]] of [[-.27,-.11,.29,.42],[.22,.16,.34,.63],[.01,-.19,.33,.68],[.32,-.22,.23,.39]].entries()){
    const k=x+ox!, m=z+oz!, r=w!, v=rise!;
    const ink:Ink=i===1?"canopyOlive":"canopyCool";
    for(let j=0;j<7;j++){
     const a=j*2*Math.PI/7,b=(j+1)*2*Math.PI/7;
     const u:XYZ=[k+Math.cos(a)*r,h*v,m+Math.sin(a)*r],t:XYZ=[k+Math.cos(b)*r,h*v,m+Math.sin(b)*r];
     s.tri(id,"observedShrub",ink,u,t,[k,h*v+.31,m]);
     s.tri(id,"observedShrub",ink,t,u,[k,.05,m]);
    }
   }
  } else {
   const [e0,n0]=f.a as XZ,[e1,n1]=f.b as XZ,l=Math.hypot(e1-e0,n1-n0);
   const u:XZ=[(e1-e0)/l,(n1-n0)/l],n:XZ=[-u[1],u[0]],v=(d:number,h:number):XYZ=>[e0+u[0]*d,h,n0+u[1]*d];
   // Mapped as a single observed straight court edge, not an inferred full fenced perimeter.
   for(const h of [.16,1.12,f.height-.08])
    s.box(id,"courtFenceRail","black",v(l/2,h),u,n,l,.048,.045);
   const bays=Math.ceil(l/2.4);
   for(let j=0;j<=bays;j++)s.box(id,"courtFencePost","black",v(l*j/bays,f.height/2),u,n,.063,f.height,.063);
   const step=s.lod==="near"?.147:s.lod==="mid"?.258:.55, pickets=Math.ceil(l/step);
   for(let j=1;j<pickets;j++)
    s.box(id,"courtFencePicket","black",v(l*j/pickets,f.height/2+.065),u,n,.016,f.height-.27,.018);
  }
 }
}
