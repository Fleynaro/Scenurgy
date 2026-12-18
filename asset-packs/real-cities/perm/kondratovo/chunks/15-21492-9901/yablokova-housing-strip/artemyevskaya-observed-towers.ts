import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import type {ObservedFacadeWall} from "./shkolnaya-observed-facades";

type Arrangement="orange"|"white"|"entry"|"turquoise"|"dark"|"ribbon";
type Reference={arrangement:Arrangement;rows:number;ref:readonly string[]};
const orangeRef="2026-09-15:1408517120_648897480_23_1788405272";
const entryRef="2026-09-15:1408510064_648890950_23_1788405674";
const tealRef="2026-09-15:1408492533_648909413_23_1788419290";
const courtRef="2026-09-15:1408496309_648907489_23_1788419333";

/** Exactly the archived wall faces hit by the matching panorama bearings.
 * The podium, frames, and panels are material partitions of those planes,
 * never guessed exterior volumes. Floor spacing is a coarse visual estimate. */
export const artemyevskayaTowerFaces:Readonly<Record<string,Reference>>={
 "4556209091.p0.f0.12.1":{arrangement:"white",rows:16,ref:[orangeRef]},
 "4556209091.p1.f0.13.1":{arrangement:"white",rows:12,ref:[orangeRef]},
 "4556209091.p1.f0.11.1":{arrangement:"orange",rows:12,ref:[orangeRef]},
 "4556209091.p2.f0.2.1":{arrangement:"entry",rows:9,ref:[entryRef]},
 "5650946687.p0.f0.17.1":{arrangement:"dark",rows:16,ref:[courtRef]},
 "5650946687.p0.f0.18.1":{arrangement:"turquoise",rows:16,ref:[tealRef,courtRef]},
 "5650946687.p0.f0.10.1":{arrangement:"ribbon",rows:16,ref:[courtRef]},
};

type Band=readonly [from:number,to:number,ink:Ink,kind:string];

/** Split confirmed elevations with source-bounded, non-overlapping spans.
 * Keep grouped glazing cheaply readable at Mid, no new surfaces at Far. */
export function drawObservedArtemyevskayaTower(s:Survey,w:ObservedFacadeWall){
 const cfg=artemyevskayaTowerFaces[w.key];
 if(!cfg||s.lod==="far")return undefined;
 const dx=w.b[0]-w.a[0],dz=w.b[1]-w.a[1],l=Math.hypot(dx,dz),h=w.height-w.floor;
 if(l<6||h<15)return undefined;
 const p=(u:number,y:number):XYZ=>[w.a[0]+u*dx/l,w.floor+y,w.a[1]+u*dz/l];
 const n:XYZ=[w.outward[0],0,w.outward[1]]; // Every selected panorama is on the signed exterior normal.
 const mode=cfg.arrangement,wall:Ink=mode==="orange"?"storeOrange":mode==="turquoise"?"roofCyan":mode==="dark"?"shopCharcoal":"chalk";
 const a=mode==="orange"?l*.076:0,b=mode==="orange"?l*.88:l;
 const wallName=mode==="orange"?"orangeLoggiaSpandrel":mode==="turquoise"?"turquoiseTowerPanel":mode==="ribbon"?"whiteGlazingSpandrel":"towerPanel";
 let pieces=0,windows=0,entrances=0;
 function paint(u0:number,u1:number,y0:number,y1:number,ink:Ink,kind:string){
  if(u1-u0<1e-5||y1-y0<1e-5)return;
  s.quad(w.id+".observedTower."+kind+"."+pieces++,kind,ink,p(u0,y0),p(u1,y0),p(u1,y1),p(u0,y1),n);
 }
 function bands(y0:number,y1:number,fill:Ink,range:readonly Band[],label:string){
  let x=0;
  for(const [lo,hi,ink,kind] of [...range].sort((a,b)=>a[0]-b[0])){
   const begin=Math.max(lo,x),end=Math.min(hi,l);if(end-begin<1e-5)continue;
   paint(x,begin,y0,y1,fill,label);paint(begin,end,y0,y1,ink,kind);x=end;
  }
  paint(x,l,y0,y1,fill,label);
 }
 function glaze(u0:number,u1:number,num:number,ink:Ink,label:string):Band[]{
  if(u1-u0<.32)return [];
  windows++;
  const count=s.lod==="near"?num:1,out:Band[]=[];
  for(let i=0;i<count;i++){
   const a=u0+(u1-u0)*i/count,b=u0+(u1-u0)*(i+1)/count;
   const e=s.lod==="near"?.044:.076;
   out.push([a,a+e,"frame","towerFrame"],[a+e,b-e,ink,label],[b-e,b,"frame","towerFrame"]);
  }
  return out;
 }
 const safe=w.entries.filter((u,i,a)=>u>1.12&&u<l-1.12&&a.slice(0,i).every(v=>Math.abs(u-v)>2.7));
 const ground=Math.min(h*.18,mode==="entry"?3.42:mode==="turquoise"||mode==="dark"?3.55:3.18);
 paint(0,l,0,.24,"seamConcrete","towerConcretePlinth");
 const podium:Ink=mode==="white"?"baseGray":"shopCharcoal";
 if(mode==="entry"||mode==="orange"){
  const clear=mode==="entry"?1.05:.77;
  const doors=safe.flatMap(u=>glaze(u-clear,u+clear,2,"glass2","registeredTowerEntrance"));
  entrances=safe.length;
  bands(.24,2.24,podium,doors,"towerPodium");
  bands(2.24,2.75,podium,safe.flatMap(u=>glaze(u-clear,u+clear,2,"glass3","vestibuleTransom")),"towerPodium");
 } else {
  paint(0,l,.24,1.05,podium,"towerPodium");
  const set:Band[]=[];
  if(mode==="turquoise"||mode==="ribbon")for(const q of [.27,.72])set.push(...glaze(l*q-1.22,l*q+1.22,3,"glass2","streetPodiumGlazing"));
  bands(1.05,2.75,podium,set,"towerPodium");
 }
 paint(0,l,2.75,ground,"baseGray","towerPodiumFascia");
 const floor=(h-ground-.18)/(cfg.rows-1);
 for(let i=0;i<cfg.rows-1;i++){
  const y=ground+i*floor,base=y+floor*(mode==="ribbon"?.24:.30),top=y+floor*(mode==="orange"?.82:.81),glazing:Band[]=[];
  if(mode==="orange"){
   glazing.push([0,a,"baseGray","towerConcreteEdge"],[b,l,"baseGray","towerConcreteEdge"]);
   glazing.push(...glaze(a+.14,b-.14,4,i%4===0?"glass3":"glass2","orangeLoggiaGlazing"));
  } else if(mode==="ribbon"){
   const step=l/3;
   for(let j=0;j<3;j++)glazing.push(...glaze(j*step+.19,(j+1)*step-.25,4,j===1?"glass3":"glass","whiteRibbonGlazing"));
  } else {
   const columns=Math.max(2,Math.round(l/(mode==="dark"?3.2:mode==="entry"?3.55:3.65))),step=l/columns;
   for(let j=0;j<columns;j++){
    const u=(j+.50)*step,width=Math.min(step*(mode==="turquoise"?.45:.60),mode==="entry"?2.22:1.88);
    if(mode==="entry"&&j%3===1)glazing.push([(j+.09)*step,(j+.18)*step,"shopCharcoal","towerCharcoalPilaster"]);
    glazing.push(...glaze(u-width/2,u+width/2,mode==="entry"&&j%3===0?3:2,(i+j*2)%9===3?"curtain":mode==="dark"?"glass2":"glass3","towerRoomGlazing"));
   }
  }
  const edge:Band[]=mode==="orange"?[[0,a,"baseGray","towerConcreteEdge"],[b,l,"baseGray","towerConcreteEdge"]]:[];
  const lowInk:Ink=mode==="orange"&&i%3===0?"terra":wall;
  bands(y,base,lowInk,edge,wallName);
  bands(base,top,mode==="orange"?"terra":wall,glazing,wallName);
  bands(top,y+floor,wall,edge,wallName);
 }
 paint(0,l,h-.18,h,"baseGray","towerRoofCap");
 return {entrances,windows,observed:1};
}
