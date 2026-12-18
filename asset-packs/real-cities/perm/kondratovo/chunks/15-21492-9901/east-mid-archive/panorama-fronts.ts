
import type {Ink, Survey, XYZ, XZ} from "../../../../../construction/observed-model";
import {paintBaseFacade, type BaseFacadeStyle, type BaseFacadeWall} from "../../../construction/base-facade";

interface Front {
 readonly kind:"open-loggia"|"lime-link"|"shop-front"|"shop-annex";
 readonly floors:number;
 readonly groundM:number;
 readonly baysM:number;
 readonly oliveEnd?:number;
 readonly retail?:readonly [number,number];
 readonly shopDoorU?:number;
}
const visible:Readonly<Record<string,Front>>={
 // 1408524562- and 1408519557-series: grey opaque apron panels, white glazed
 // bands, and narrow olive-painted piers across the block's stepped volumes.
 "4555972141/6":{kind:"open-loggia",floors:14,groundM:3.0,baysM:3.45,oliveEnd:2.55},
 "4295745888/3":{kind:"open-loggia",floors:9,groundM:3.0,baysM:3.2},
 "4295745888/5":{kind:"lime-link",floors:9,groundM:3.0,baysM:3.1},
 "4555972341/3":{kind:"open-loggia",floors:7,groundM:3.0,baysM:3.25},
 "4555972341/1":{kind:"lime-link",floors:7,groundM:3.0,baysM:2.7},
 // 1408523160-series: the sidewalk-facing shop run. Only the right-hand
 // door is clearly legible. The exact source entrance records remain separate.
 "4595906013/1":{kind:"shop-front",floors:16,groundM:3.65,baysM:2.7,retail:[.65,4.35],shopDoorU:2.15},
 "4595906013/3":{kind:"shop-front",floors:16,groundM:3.65,baysM:3.1,retail:[.6,11.67]},
 "4595906013/5":{kind:"shop-front",floors:16,groundM:3.65,baysM:2.55,retail:[.37,4.2]},
 "4595906013/11":{kind:"shop-front",floors:16,groundM:3.65,baysM:3.3,retail:[.51,11.15]},
 "6981247390/2":{kind:"shop-annex",floors:1,groundM:3.55,baysM:2.8,retail:[.48,5.25]},
};

type Count={windowCount:number;schematicEntrances:number};
/** A continuous street-view facade partition. Geometry only goes inward from
 * the archived plane and never alters a survey footprint, roof, or entrance. */
export function paintObservedStreetFront(
 s:Survey, group:string, part:string, poly:number,ring:number,edge:number,
 wall:BaseFacadeWall, style:BaseFacadeStyle,
):Count|undefined{
 if((group!=="4556209861"&&group!=="4595906213")||poly!==0||ring!==0||s.lod==="far")return undefined;
 const data=visible[part+"/"+edge];if(!data)return undefined;
 const bottom=wall.bottom??0,top=wall.top,dx=wall.b[0]-wall.a[0],dz=wall.b[1]-wall.a[1],L=Math.hypot(dx,dz);
 const ground=Math.min(top-.15,bottom+data.groundM);
 if(L<2.1||top<bottom+1.6)return undefined;
 const u:XZ=[dx/L,dz/L], n=wall.outward;
 const p=(x:number,y:number,d=0):XYZ=>[wall.a[0]+x*u[0]-d*n[0],y,wall.a[1]+x*u[1]-d*n[1]];
 const normal:XYZ=[n[0],0,n[1]];
 const rect=(name:string,ink:Ink,x0:number,x1:number,y0:number,y1:number,d=0)=>{
  if(x1-x0<=1e-5||y1-y0<=1e-5)return;
  s.quad(wall.id+"."+name,name,ink,p(x0,y0,d),p(x1,y0,d),p(x1,y1,d),p(x0,y1,d),normal);
 };
 const join=(name:string,ink:Ink,a:number,b:number,y0:number,y1:number,d:number)=>{
  if(d<=0)return;
  const id=wall.id+"."+name;
  s.quad(id,name,ink,p(a,y0),p(a,y0,d),p(a,y1,d),p(a,y1),[u[0],0,u[1]]);
  s.quad(id,name,ink,p(b,y0,d),p(b,y0),p(b,y1),p(b,y1,d),[-u[0],0,-u[1]]);
  s.quad(id,name,ink,p(a,y1),p(b,y1),p(b,y1,d),p(a,y1,d),[0,-1,0]);
  s.quad(id,name,ink,p(a,y0,d),p(b,y0,d),p(b,y0),p(a,y0),[0,1,0]);
 };
 let windows=0,entryCount=0;
 const split=(name:string,glass:Ink,a:number,b:number,y0:number,y1:number,div:number,recess:number)=>{
  if(b-a<.16||y1-y0<.12)return;
  const frame:Ink="frame",o=Math.min(.063,(b-a)*.10);
  join(name+"Reveal","baseGray",a,b,y0,y1,recess);
  rect(name+"Frame",frame,a,b,y0,y0+o,recess);
  rect(name+"Frame",frame,a,b,y1-o,y1,recess);
  const xw=(b-a-2*o)/div,mullion=s.lod==="near"?.041:.060;
  rect(name+"Frame",frame,a,a+o,y0+o,y1-o,recess);
  rect(name+"Frame",frame,b-o,b,y0+o,y1-o,recess);
  for(let m=0;m<div;m++){
   const x=a+o+m*xw,hi=m===div-1?b-o:x+xw-mullion;
   const shade:Ink=glass==="smokeGlass"?glass:((m+Math.round(y0))%6===0?"glass3":(m+Math.round(y0))%5===0?"smokeGlass":glass);
   rect(name+"Pane",shade,x,hi,y0+o,y1-o,recess);
   if(m<div-1)rect(name+"Frame",frame,hi,x+xw,y0+o,y1-o,recess);
   windows++;
  }
 };

 if(!data.retail||wall.entriesAt?.length||wall.entryAt!=null){
  // Faithfulness rule: never hide an actual ground-level entrance behind
  // a generic shopfront pattern. Reuse its exact local wall offset.
  const plinth=data.kind==="lime-link"?"yablokovaMuralOlive":style.wall;
  const g=paintBaseFacade(s,{...wall,id:wall.id+".residentialGround",top:ground},{...style,wall:plinth,floors:1,accentPattern:"none"});
  windows+=g.windowCount;entryCount+=g.schematicEntrances;
 }else{
  const lo=Math.max(.15,data.retail[0]),hi=Math.min(L-.15,data.retail[1]);
  const signHi=ground-.04,signLo=signHi-.48, glazingHi=signLo-.075;
  rect("retailFoundation","baseGray",0,L,bottom,bottom+.14);
  rect("retailPlinth","shopCharcoal",0,lo,bottom+.14,signLo);
  rect("retailPlinth","shopCharcoal",hi,L,bottom+.14,signLo);
  const signCenter=data.shopDoorU??(lo+hi)/2, signA=Math.max(lo,signCenter-.62), signB=Math.min(hi,signCenter+.62);
  rect("retailFascia","shopCharcoal",0,signA,signLo,signHi);
  rect("retailFascia","shopCharcoal",signB,L,signLo,signHi);
  rect("retailWordmarkBlank","seamConcrete",signA,signB,signLo,signHi);
  rect("retailWeatherCap","seamConcrete",0,L,signHi,ground);
  const shops=Math.max(1,Math.round((hi-lo)/2.6));
  const centers=data.shopDoorU===undefined
   ? Array.from({length:shops},(_,j)=>lo+(hi-lo)*(j+.5)/shops)
   :[Math.min(hi-.7,Math.max(lo+.7,data.shopDoorU))];
  let at=lo;
  for(const c of centers){
   const isDoor=data.shopDoorU!==undefined;
   const a=Math.max(at,c-(isDoor?.63:.73)),b=Math.min(hi,c+(isDoor?.63:.73));
   const sill=bottom+(isDoor?.14:.72),name=isDoor?"streetShopDoor":"streetShopWindow";
   rect("retailMasonry","baseGray",at,a,bottom+.14,glazingHi);
   rect("retailKneeWall","shopCharcoal",a,b,bottom+.14,sill);
   split(name,"smokeGlass",a,b,sill,glazingHi,s.lod==="near"?2:1,isDoor?.18:.10);
   if(isDoor&&s.lod==="near"){
    // Stainless vertical pull, behind the facade edge.
    const handle=p(a+(b-a)*.58,bottom+1.03,.15);
    s.box(wall.id+".shopDoorPull","shopDoorPull","zinc",handle,u,n,.027,.24,.029);
   }
   at=b;
  }
  rect("retailMasonry","baseGray",at,hi,bottom+.14,glazingHi);
  rect("retailSoffit","seamConcrete",lo,hi,glazingHi,signLo);
 }
 if(data.kind==="shop-annex"){
  rect("retailParapet","baseGray",0,L,ground,top);
  return {windowCount:windows,schematicEntrances:entryCount};
 }

 const roofBand=Math.min(.25,(top-ground)*.08),rh=(top-ground-roofBand)/(data.floors-1);
 rect("facadeCoping","baseGray",0,L,top-roofBand,top);
 const olive=Math.min(L*.3,data.oliveEnd??0);
 const rails=data.kind==="lime-link"?"yablokovaMuralOlive":"baseGray";
 const cladding=data.kind==="shop-front"?"baseGray":"chalk";
 const slots=Math.max(1,Math.round((L-olive)/data.baysM));
 for(let j=0;j<data.floors-1;j++){
  const y=ground+j*rh,z=y+rh, bands=data.kind!=="lime-link";
  if(olive>0){
   const a=olive*.28,b=olive*.72;
   rect("olivePier","yablokovaMuralOlive",0,olive,y,y+rh*.36);
   rect("olivePier","yablokovaMuralOlive",0,a,y+rh*.36,y+rh*.73);
   rect("olivePier","yablokovaMuralOlive",b,olive,y+rh*.36,y+rh*.73);
   rect("olivePier","yablokovaMuralOlive",0,olive,y+rh*.73,z);
   split("pierWindow","glass",a,b,y+rh*.36,y+rh*.73,1,.045);
  }
  for(let b=0;b<slots;b++){
   const x0=olive+(L-olive)*b/slots,x1=olive+(L-olive)*(b+1)/slots,w=x1-x0;
   const trim=bands?Math.min(.33,w*.13):w*.29;
   const a=x0+trim,bx=x1-trim;
   const apronY=y+rh*(data.kind==="shop-front"?.45:.41),ribbonHi=y+rh*.80;
   rect("loggiaApron",rails,x0,x1,y,apronY);
   rect("panelBand",cladding,x0,a,apronY,ribbonHi);
   rect("panelBand",cladding,bx,x1,apronY,ribbonHi);
   rect("panelHead",cladding,x0,x1,ribbonHi,z);
   const div=bands?(s.lod==="near"?Math.min(4,Math.max(2,Math.round((bx-a)/.76))):2):1;
   split(bands?"loggia":"stairwell","glass",a,bx,apronY,ribbonHi,div,s.lod==="near"?.081:.041);
  }
 }
 return {windowCount:windows,schematicEntrances:entryCount};
}
