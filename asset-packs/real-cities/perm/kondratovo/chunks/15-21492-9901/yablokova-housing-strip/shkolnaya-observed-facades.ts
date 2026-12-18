import {drawKrasavinskayaWestHouse} from "../observed-krasavinskaya-west-house";
import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

type FaceProfile=Readonly<{rows:number;sections:number;accent:Ink;style:"loggia"|"flat"|"market";refs:readonly string[]}>;
const p27=["2025-09-15:1408499585_648885916_23_1758789581","2025-09-15:1408497676_648883513_23_1758789576"];
const p21=["2025-09-15:1408510859_648888589_23_1758790000","2025-09-15:1408513329_648886635_23_1758789994"];
const market=["2025-09-15:1408510859_648888589_23_1758790000","2025-09-15:1408513329_648886635_23_1758789994"];
/** Four positively oriented public wall spans. References are rough perspective,
 * not orthometric material maps. Other walls remain the existing first pass. */
export const shkolnayaObservedFacadeProfiles:Readonly<Record<string,FaceProfile>>={
 "1562720968.p0.f1.1.1":{rows:9,sections:5,accent:"mustardPanel",style:"loggia",refs:p27},
 "1562720972.p0.f0.6.1":{rows:7,sections:6,accent:"honey",style:"flat",refs:p21},
 "4555975471.p0.f0.6.1":{rows:1,sections:1,accent:"storefrontGreen",style:"market",refs:market},
};
export interface ObservedFacadeWall{
 id:string;key:string;a:XZ;b:XZ;outward:XZ;floor:number;height:number;entries:readonly number[];
}
type Interval=Readonly<{begin:number;end:number;ink:Ink;kind:string}>;

/** Replace one signed plane instead of overlaying it. Each row partitions
 * the complete wall and therefore leaves no float, overlap, or depth acne. */
export function drawObservedShkolnayaFacade(d:Survey,w:ObservedFacadeWall){
 const court=drawKrasavinskayaWestHouse(d,w);if(court)return court;
 const cfg=shkolnayaObservedFacadeProfiles[w.key];
 // Distant models keep the cheaper first-pass surfaces already in production.
 if(!cfg||d.lod==="far")return undefined;
 const dx=w.b[0]-w.a[0],dz=w.b[1]-w.a[1],l=Math.hypot(dx,dz),tx=dx/l,tz=dz/l;
 const sign=cfg.style==="loggia"?-1:1;
 const n:XYZ=[w.outward[0]*sign,0,w.outward[1]*sign],pt=(u:number,y:number):XYZ=>[w.a[0]+u*tx,y,w.a[1]+u*tz];
 const h=w.height,lo=w.floor;
 let pieces=0,windows=0,entrances=0;
 const draw=(kind:string,ink:Ink,a:number,b:number,y0:number,y1:number)=>{
  if(b-a<1e-5||y1-y0<1e-5)return;
  d.quad(w.id+".observed."+kind+"."+pieces++,kind,ink,pt(a,y0),pt(b,y0),pt(b,y1),pt(a,y1),n);
 };
 const emitRow=(y0:number,y1:number,base:Ink,r:readonly Interval[])=>{
  let at=0;
  for(const x of [...r].sort((a,b)=>a.begin-b.begin)){
   const a=Math.max(0,at,x.begin),b=Math.min(l,x.end);
   if(b<=a)continue;
   draw("facadeInfill",base,at,a,y0,y1);
   draw(x.kind,x.ink,a,b,y0,y1);
   at=b;
  }
  draw("facadeInfill",base,at,l,y0,y1);
 };
 const span=(begin:number,end:number,ink:Ink,kind:string):Interval=>({begin,end,ink,kind});
 const glazed=(u:number,v:number,sections:number,ink:Ink,tag:string):Interval[]=>{
  const count=d.lod==="near"?sections:1,step=(v-u)/count,out:Interval[]=[];
  for(let i=0;i<count;i++){
   const a=u+i*step,b=u+(i+1)*step,edge=d.lod==="near"?.046:.071;
   out.push(span(a,a+edge,"frame","windowFrame"),span(a+edge,b-edge,ink,tag),span(b-edge,b,"frame","windowFrame"));
  }
  if(count>0)windows++;return out;
 };
 if(cfg.style==="market"){
  // Red entry surround and horizontal retail glazing appear in both archived
  // views. Bearing intersection varies by ~3m, so this is a visual zone only:
  // no surveyed entry marker, interaction or claimed precise door coordinate.
  const center=6.1,doorL=center-.95,doorR=center+.95;
  draw("concretePlinth","seamConcrete",0,l,lo,lo+.21);
  emitRow(lo+.21,lo+2.18,"storefrontGreen",[
   span(doorL-.11,doorL,"marketWarmFascia","redStorefrontPortal"),
   ...glazed(doorL,doorR,2,"glass2","observedShopVestibule"),
   span(doorR,doorR+.11,"marketWarmFascia","redStorefrontPortal"),
  ]);
  emitRow(lo+2.18,lo+3.45,"baseGray",[...glazed(1.05,4.90,6,"glass3","retailRibbon"),
   ...glazed(doorL-.1,doorR+.1,3,"glass2","retailTransom"),
   ...glazed(7.5,l-1.6,8,"glass3","retailRibbon")]);
  draw("greenStorefrontFascia","storefrontGreen",0,l,lo+3.45,lo+4.32);
  emitRow(lo+4.32,lo+4.81,"storefrontGreen",[span(doorL-1.12,doorR+1.12,"marketWarmFascia","observedSignColor")]);
  draw("greenStorefrontFascia","storefrontGreen",0,l,lo+4.81,h-.15);
  draw("roofCoping","roof",0,l,h-.15,h);
  return {windows,entrances,observed:1};
 }
 const facade:Ink=cfg.style==="loggia"?"chalk":"pale",floorM=(h-lo-.42)/cfg.rows;
 const sections=cfg.sections,module=l/sections;
 const doors=w.entries.filter((u,i,a)=>u>1.3&&u<l-1.3&&a.slice(0,i).every(v=>Math.abs(u-v)>3));
 const bottom=lo+.25,firstSill=lo+Math.min(1.05,floorM*.34),entryTop=lo+Math.min(2.26,floorM*.78);
 const portal=doors.flatMap(u=>[span(u-.84,u-.72,"sill","entryFrame"),
  span(u-.72,u+.72,"glass2","sourceEntranceLeaf"),span(u+.72,u+.84,"sill","entryFrame")]);
 entrances=doors.length;
 draw("concretePlinth","seamConcrete",0,l,lo,bottom);
 emitRow(bottom,firstSill,facade,portal);
 // Original ground-level visible windows outside confirmed entries. No extra
 // porch volume: canopy and side-column color are represented on the same plane.
 const ground=Array.from({length:sections},(_,i)=>(i+.50)*module).flatMap(u=>doors.some(v=>Math.abs(v-u)<2.7)?[]:glazed(u-1.22,u+1.22,3,"smokeGlass","groundFloorGlazing"));
 emitRow(firstSill,entryTop,facade,[...portal,...ground]);
 emitRow(entryTop,lo+floorM,facade,doors.map(u=>span(u-1.20,u+1.20,"sill","entryHeader")));
 for(let row=1;row<cfg.rows;row++){
  const y=lo+row*floorM,shoulder=floorM*.24,glassY=floorM*.74;
  const frames:Interval[]=[],panels:Interval[]=[];
  for(let i=0;i<sections;i++){
   const a=i*module,cy=a+module*.47,accentOn=row>=cfg.rows-3&&(i%2===0||cfg.style==="loggia"&&i===3);
   const maxLoggia=Math.min(module*.44,cfg.style==="loggia"?4.65:5.10);
   const u=cy-maxLoggia/2,v=cy+maxLoggia/2;
   panels.push(span(u-.14,v+.14,accentOn?cfg.accent:"baseGray","loggiaSpandrel"));
   const glass:Ink=row===3&&i%3===1?"curtain":i%3===0?"glass":"glass3";
   frames.push(...glazed(u,v,cfg.style==="loggia"?5:4,glass,"observedLoggiaGlazing"));
   const step=module*.22,left=a+step*.60,right=a+module-step*.57;
   const width=Math.min(step*.72,1.5);
   if(left+width/2<u-.18)frames.push(...glazed(left-width/2,left+width/2,2,"smokeGlass","observedApartmentWindow"));
   if(right-width/2>v+.18)frames.push(...glazed(right-width/2,right+width/2,2,"glass","observedApartmentWindow"));
   if(cfg.style==="flat"&&module>=15){
    const c=a+module*.72;if(c-1.08>v+.16&&c+1.08<right-width/2-.16)frames.push(...glazed(c-1.08,c+1.08,2,"glass3","observedApartmentWindow"));
   }
  }
  emitRow(y,y+shoulder,facade,panels);
  emitRow(y+shoulder,y+glassY,facade,frames);
  emitRow(y+glassY,y+floorM,facade,panels.map(a=>span(a.begin,a.end,a.ink==="baseGray"?"chalk":a.ink,a.kind)));
 }
 draw("roofCoping","sill",0,l,lo+cfg.rows*floorM,h);
 return {windows,entrances,observed:1};
}
