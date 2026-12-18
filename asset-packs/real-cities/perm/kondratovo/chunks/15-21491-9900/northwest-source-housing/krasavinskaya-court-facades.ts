import {paintKrasavinskayaGreenCourt} from "../../15-21492-9901/observed-krasavinskaya-green-court";
import {paintKrasavinskayaSilverRow} from "../../15-21492-9901/observed-krasavinskaya-silver-row";
import {paintKrasavinskayaMintEnds} from "../../15-21492-9901/observed-krasavinskaya-mint-ends";
import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

type Wall=readonly [number,number,number,number,number,number];
type Span=readonly [start:number,end:number,finish:Ink,kind:string];
type Style="longResidential"|"residentialReturn"|"utilityTwinDoors"|"northCorner"|"northWalkFace"|"utilityDoorVents";
const apartmentViews=[
 "2025-09-15:1408505127_648874078_23_1758789890",
 "2025-09-15:1408507346_648872112_23_1758789898",
 "2025-09-15:1408502657_648875999_23_1758789880",
 "2026-09-15:1408506658_648871186_23_1788409830",
] as const;
const returnViews=[
 "2025-09-15:1408509702_648873539_23_1758789693",
 "2025-09-15:1408509798_648869967_23_1758789906",
 "2026-09-15:1408510145_648871560_23_1788414031",
] as const;
const utilityViews=[
 "2026-09-15:1408499868_648874094_23_1788408541",
 "2026-09-15:1408496209_648871707_23_1788409049",
] as const;
/** Owner, signed wall index and envelope height are immutable archive data.
 * Station pairs identify visible materials and visual openings, not navigable doors. */
export const krasavinskayaCourtFacades:Readonly<Record<string,{style:Style;refs:readonly string[]}>>={
 "1562720969.0":{style:"longResidential",refs:apartmentViews},
 "1562720969.8":{style:"residentialReturn",refs:returnViews},
 "4186446703.2":{style:"utilityTwinDoors",refs:utilityViews},
};

/** The neighboring eastern and southeastern turns of the taller court's
 * 21 m neighbor and the signed southwest utility face. These are disjoint from
 * previously reviewed yellow walls 16/18/32 and from the two southern owners. */
export const krasavinskayaNorthFacades:Readonly<Record<string,{style:Style;refs:readonly string[]}>>={
 "1562720955.30":{style:"northCorner",refs:[
  "2025-09-15:1408507346_648872112_23_1758789898",
  "2025-09-15:1408509702_648873539_23_1758789693",
 ]},
 "1562720955.31":{style:"northWalkFace",refs:[
  "2025-09-15:1408505908_648868765_23_1758789705",
  "2026-09-15:1408506658_648871186_23_1788409830",
  "2025-09-15:1408509798_648869967_23_1758789906",
 ]},
 "4186446853.1":{style:"utilityDoorVents",refs:[
  "2026-09-15:1408511515_648862126_23_1788412099",
 ]},
};

/** Apply only the photographed face. All face rectangles form a disjoint
 * partition of the input plane; there is no superimposed sheet over the
 * original wall and no change to position, physical footprint or roof. */
export function paintKrasavinskayaCourtFace(s:Survey,id:string,index:number,w:Wall,origin:XZ=[0,0]):boolean {
 if(paintKrasavinskayaMintEnds(s,id,index,w,origin))return true;
 if(paintKrasavinskayaSilverRow(s,id,index,w,origin))return true;
 if(paintKrasavinskayaGreenCourt(s,id,index,w,origin))return true;
 const face=id+"."+index,evidence=krasavinskayaCourtFacades[face]??krasavinskayaNorthFacades[face];if(!evidence)return false;
 const [lo,hi,x,z,X,Z]=w,[ox,oz]=origin,dx=X-x,dz=Z-z,l=Math.hypot(dx,dz),h=hi-lo;
 if(l<3||h<2.5)return false;
 const n:XYZ=[dz/l,0,-dx/l],pt=(u:number,y:number):XYZ=>[x-ox+u*dx/l,lo+y,z-oz+u*dz/l];
 const key="kondratovo.krasavinskaya.b"+id+".w"+index;
 const lod=s.wholeDistrictPreview?"far":s.baseFacadeLod;
 const quad=(a:number,b:number,y0:number,y1:number,ink:Ink,kind:string)=>{
  if(b-a<1e-5||y1-y0<1e-5)return;
  s.quad(key+"."+kind,kind,ink,pt(a,y0),pt(b,y0),pt(b,y1),pt(a,y1),n);
 };
 function row(y0:number,y1:number,base:Ink,kind:string,spans:readonly Span[]=[]){
  let at=0;
  for(const [a,b,ink,label] of [...spans].sort((a,b)=>a[0]-b[0])){
   const begin=Math.max(at,a),end=Math.min(l,b);if(end-begin<1e-5)continue;
   quad(at,begin,y0,y1,base,kind);quad(begin,end,y0,y1,ink,label);at=end;
  }
  quad(at,l,y0,y1,base,kind);
 }
 function glass(a:number,b:number,panes:number,ink:Ink,kind:string):Span[]{
  if(lod==="far")return [[a,b,ink,kind]];
  const div=lod==="near"?panes:Math.min(panes,2),pitch=(b-a)/div,result:Span[]=[];
  for(let i=0;i<div;i++){
   const u=a+i*pitch,U=u+pitch,frame=Math.min(.056,pitch*.2);
   result.push([u,u+frame,"frame","krasavinskayaMullion"],[u+frame,U-frame,ink,kind],[U-frame,U,"frame","krasavinskayaMullion"]);
  }
  return result;
 }
 if(evidence.style==="utilityTwinDoors"){
  // Both blue doors are on the same road-facing signed plane. No labels,
  // readable signage, interior or inferred connection to the road.
  const doors:Span[]=[
   [l*.115,l*.334,"blue","krasavinskayaUtilityBlueDoor"],
   [l*.649,l*.874,"blue","krasavinskayaUtilityBlueDoor"],
  ];
  row(0,.12,"civicFoundation","krasavinskayaUtilityBase");
  row(.12,h*.75,"panelConcrete","krasavinskayaUtilityConcrete",doors);
  row(h*.75,h-.16,"panelConcrete","krasavinskayaUtilityConcrete");
  row(h-.16,h,"shopCharcoal","krasavinskayaUtilityCoping");
  return true;
 }

 if(evidence.style==="utilityDoorVents"){
  // Southwest view separates one full-height door from high/low louvres.
  // They are procedural visual planes, not openings into a utility interior.
  const plinth=h*.055,doorTop=h*.78,slotL=l*.705,slotR=l*.925;
  const grilles=[{a:h*.25,b:h*.43},{a:h*.56,b:h*.73}];
  row(0,plinth,"civicFoundation","krasavinskayaUtilityBase");
  // Partition by columns, so the narrow metal slats need not tessellate
  // the single large door or the concrete beside the two vent cutouts.
  for(const [a,b] of [[0,l*.24],[l*.46,slotL],[slotR,l]] as const)quad(a,b,plinth,doorTop,"baseGray","krasavinskayaNorthUtilityPanel");
  quad(l*.24,l*.46,plinth,doorTop,"blue","krasavinskayaNorthServiceDoor");
  let at=plinth;
  for(const g of grilles){
   quad(slotL,slotR,at,g.a,"baseGray","krasavinskayaNorthUtilityPanel");
   const slats=lod==="near"?7:lod==="mid"?3:1;
   const step=(g.b-g.a)/slats;
   for(let i=0;i<slats;i++){
    const a=g.a+i*step,b=a+step;
    quad(slotL,slotR,a,a+step*.59,"darkBlue","krasavinskayaNorthUtilityLouvre");
    quad(slotL,slotR,a+step*.59,b,"blue","krasavinskayaNorthUtilityLouvre");
   }
   at=g.b;
  }
  quad(slotL,slotR,at,doorTop,"baseGray","krasavinskayaNorthUtilityPanel");
  row(h*.78,h-.14,"baseGray","krasavinskayaNorthUtilityPanel");
  row(h-.14,h,"shopCharcoal","krasavinskayaUtilityCoping");
  return true;
 }

 if(evidence.style==="northCorner"||evidence.style==="northWalkFace"){
  const corner=evidence.style==="northCorner";
  const modules=(corner?[
   [.10,.24,2,false],[.284,.873,7,true],
  ]:[
   [.025,.179,3,false],[.252,.391,2,false],[.42,.545,2,false],[.578,.948,8,true],
  ]) as readonly (readonly [number,number,number,boolean])[];
  const levels=lod==="far"?3:7,dy=h/levels;
  for(let floor=0;floor<levels;floor++){
   const y=floor*dy,Y=y+dy,plinth=floor===0?.73:y;
   if(floor===0)row(y,plinth,"seamConcrete","krasavinskayaNorthCourtPlinth");
   const apron:Span[]=modules.filter(e=>e[3]).map(([a,b])=>[a*l,b*l,"baseGray","krasavinskayaNorthLoggiaApron"]);
   const panes=modules.flatMap(([a,b,n,loggia],i)=>glass(a*l,b*l,n,(i+floor)%6===1?"curtain":loggia?"smokeGlass":"glass3",loggia?"krasavinskayaNorthLoggia":"krasavinskayaNorthCasement"));
   row(plinth,y+dy*.39,"chalk","krasavinskayaNorthConcrete",apron);
   row(y+dy*.39,y+dy*.824,"chalk","krasavinskayaNorthConcrete",panes);
   row(y+dy*.824,Y-(lod==="near"?.024:0),"chalk","krasavinskayaNorthConcrete",apron);
   if(lod==="near")row(Y-.024,Y,"sill","krasavinskayaNorthPanelJoint");
  }
  return true;
 }

 const isReturn=evidence.style==="residentialReturn";
 // Repeated narrow kitchen windows are distinct from the wide glazed
 // loggias. The location of each bay is a visual approximation in the
 // permanent survey frame; no fabricated entrance coordinates are emitted.
 const slots= (isReturn?[
  [.082,.244,2,false],[.370,.530,2,false],[.668,.864,2,false],
 ]:[
  [.038,.172,7,true],[.213,.255,2,false],[.275,.380,5,true],
  [.407,.449,2,false],[.492,.625,7,true],[.674,.714,2,false],
  [.744,.833,5,true],[.854,.900,2,false],[.929,.979,2,false],
 ]) as readonly (readonly [number,number,number,boolean])[];
 const accent:readonly (readonly [number,number])[]=isReturn?[[.04,.94]]:[[.005,.030],[.184,.274],[.395,.475],[.639,.734],[.838,.987]];
 const levels=Math.round(h/3),count=lod==="far"?Math.min(3,levels):levels,dy=h/count;
 const portal:readonly (readonly [number,number,number])[]=isReturn?[]:[[.175,.305,5],[.739,.806,3]];
 for(let j=0;j<count;j++){
  const y=j*dy,top=y+dy,upper=j/(count-1)>=.48;
  const bands:Span[]=upper?accent.map(([a,b])=>[a*l,b*l,"civicGreen","krasavinskayaGreenUpperPanel"]):[];
  // A single sorted span table covers the material bays; pane color takes
  // precedence where a window cuts a green-painted panel.
  function striped(y0:number,y1:number,sp:readonly Span[]=[]){
   const edges=[0,l,...bands.flatMap(([a,b])=>[a,b]),...sp.flatMap(([a,b])=>[a,b])].sort((a,b)=>a-b);
   for(let i=1;i<edges.length;i++){
    const a=edges[i-1]!,b=edges[i]!,mid=(a+b)*.5;
    const [,,material,tag]=sp.find(([u,v])=>mid>u&&mid<v)??bands.find(([u,v])=>mid>u&&mid<v)??[0,l,"chalk","krasavinskayaConcretePanel"];
    quad(a,b,y0,y1,material,tag);
   }
  }
  const plinth=y===0?.34:y;
  if(j===0)row(y,plinth,"civicFoundation","krasavinskayaDarkPlinth");
  const balconyAprons:Span[]=slots.filter(e=>e[3]).map(([a,b])=>[a*l,b*l,"baseGray","krasavinskayaSilverApron"]);
  if(j===0&&portal.length>0&&lod!=="far"){
   const portals=portal.flatMap(([a,b,n])=>glass(l*a,l*b,n,"glass2","krasavinskayaVestibuleGlazing"));
   striped(plinth,y+.5,portal.map(([a,b])=>[a*l,b*l,"weatheredTealRoof","krasavinskayaVestibulePlinth"]));
   striped(y+.5,y+2.35,portals);
   striped(y+2.35,y+2.62,portal.map(([a,b])=>[a*l,b*l,"weatheredTealRoof","krasavinskayaVestibuleHeader"]));
   striped(y+2.62,top-.026);
  }else{
   const window=slots.flatMap(([a,b,n,loggia],i)=>glass(a*l,b*l,n,(j+i)%7===0?"glass3":loggia?"smokeGlass":"glass",loggia?"krasavinskayaLoggia":"krasavinskayaApartmentGlass"));
   striped(plinth,y+.28*dy,balconyAprons);
   striped(y+.28*dy,y+.77*dy,window);
   striped(y+.77*dy,top-.026,balconyAprons);
  }
  striped(top-.026,top,[]);
 }
 return true;
}
