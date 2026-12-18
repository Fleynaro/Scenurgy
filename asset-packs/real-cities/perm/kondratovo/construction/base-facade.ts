import type {Ink,Survey,XZ,XYZ} from "../../../construction/observed-model";

/** A small, directional panorama reading, not a fully surveyed facade.
 * The reviewed roof form never changes the signed shell or implies a new ridge. */
export interface BaseFacadeEvidence {
 wall?:Ink;roof?:Ink;accent?:Ink;glass?:Ink;floors?:number;
 roofForm?:"flat"|"pitched"|"gable"|"hip"|"unknown";
 accentPattern?:"upper-bays"|"vertical-bays"|"none";
 basis?:string;
}
export interface BaseFacadeStyle {
 wall:Ink;roof:Ink;accent:Ink;glass:Ink;moduleM:number;storeyM:number;seed:number;
 floors?:number;accentPattern:"upper-bays"|"vertical-bays"|"none";
}
const hash=(id:string)=>{let n=2166136261;for(let i=0;i<id.length;i++)n=Math.imul(n^id.charCodeAt(i),16777619);return n>>>0;};
const low=["pale","honey","kondratovoFivePeach","panelConcrete","kondratovoFourSand","warmBrick"] as const;
const tall=["chalk","baseGray","pale","panelConcrete","chalk","kondratovoFourSand"] as const;
const roof=["weatheredAnthraciteRoof","fadedZincRoof","weatheredGreenRoof","brownSlateRoof"] as const;
const accent=["mustardPanel","panelConcrete","warmBand","seamConcrete","sill","smokeGlass"] as const;
/** Select a material and degree of panel repetition without changing the source shape. */
export function baseFacadeStyle(id:string,height:number,grossWidth?:number,kind="",evidence?:BaseFacadeEvidence):BaseFacadeStyle {
 const seed=hash(id),wide=(grossWidth??0)>26,isTall=height>=12,civic=/public|commercial|edu|sport/.test(kind);
 const palette=isTall?tall:low;
 const floors=evidence?.floors;
 return {seed,wall:evidence?.wall??palette[(seed>>>8)%palette.length]!,roof:evidence?.roof??(isTall?"roof":roof[(seed>>>16)%roof.length]!),
  accent:evidence?.accent??accent[(seed>>>24)%accent.length]!,glass:evidence?.glass??((seed&4)?"glass":"smokeGlass"),
  moduleM:civic?3.9:isTall?(wide?3.8:3.3):(wide?3.35:2.65)+(seed%5)*.11,
  storeyM:civic?3.55:(!isTall&&height>4.5?2.95:3.1),
  ...(typeof floors==="number"&&Number.isFinite(floors)&&floors>0?{floors:Math.max(1,Math.min(33,Math.round(floors)))}:{}),
  accentPattern:evidence?.accentPattern??(isTall?(seed%3===0?"upper-bays":"vertical-bays"):"none")};
}
export interface BaseFacadeWall {
 id:string;a:XZ;b:XZ;outward:XZ;bottom?:number;top:number;
 /** Optional schematic aperture, measured along the segment from a. */
 entryAt?:number|null;entriesAt?:readonly number[];blank?:boolean;
}

/** Partition the original wall into non-overlapping rectangles exactly on its
 * plane. No z-fighting, no projecting trim, recesses or false collision meshes.
 * Far depicts only a few grouped bands; Mid omits fine frame and bay breakup. */
export function paintBaseFacade(s:Survey,w:BaseFacadeWall,style:BaseFacadeStyle){
 const dx=w.b[0]-w.a[0],dz=w.b[1]-w.a[1],length=Math.hypot(dx,dz),bottom=w.bottom??0,height=w.top-bottom;
 if(length<.015||height<=0)return {windowCount:0,schematicEntrances:0};
 const tx=dx/length,tz=dz/length,normal:XYZ=[w.outward[0],0,w.outward[1]];
 const p=(u:number,y:number):XYZ=>[w.a[0]+tx*u,y,w.a[1]+tz*u];
 let idx=0,windowCount=0,schematicEntrances=0;
 const rect=(type:string,ink:Ink,x0:number,x1:number,y0:number,y1:number)=>{
  if(x1-x0<=1e-6||y1-y0<=1e-6)return;
  s.quad(w.id+".base."+type+"."+idx++,type,ink,p(x0,y0),p(x1,y0),p(x1,y1),p(x0,y1),normal);
 };
 const infill=(x0:number,x1:number,y0:number,y1:number)=>rect("baseWall",style.wall,x0,x1,y0,y1);
 const slotsForEntry=s.baseFacadeLod!=="far"&&!w.blank&&bottom<.2&&height>=2.55&&length>=2.4
  ? (w.entriesAt??(w.entryAt==null?[]:[w.entryAt])).filter(u=>Number.isFinite(u)&&u>=.57&&u<=length-.57).sort((a,b)=>a-b):[];
 const doorway=slotsForEntry.length>0;
 const baseHeight=doorway?Math.min(height*.76,2.25):Math.min(height*.38,height>.9?.34:0);
 if(doorway){
  let x=0;
  for(const u of slotsForEntry){
   const dw=Math.min(.57,length*.21),lo=u-dw,hi=u+dw;
   if(lo<x+.015&&x>0)continue;
   infill(x,lo,bottom,bottom+baseHeight);
   rect("schematicEntrance","shopCharcoal",lo,hi,bottom,bottom+baseHeight);schematicEntrances++;
   x=hi;
  }
  infill(x,length,bottom,bottom+baseHeight);
 }else rect("basePlinth","seamConcrete",0,length,bottom,bottom+baseHeight);
 const eave=Math.min(.20,height*.055),h0=bottom+baseHeight,h1=w.top-eave;
 rect("roofLip",style.roof,0,length,h1,w.top);
 if(w.blank||length<2.1||height<2.55||h1-h0<.8){infill(0,length,h0,h1);return {windowCount,schematicEntrances};}
 const nominal=style.floors??Math.max(1,Math.min(15,Math.round(height/style.storeyM)));
 const rows=s.baseFacadeLod==="far"?Math.min(2,Math.ceil(nominal*.38)):s.baseFacadeLod==="mid"?Math.min(7,Math.ceil(nominal*.64)):Math.min(16,nominal);
 const slots=Math.max(1,Math.min(s.baseFacadeLod==="near"?13:s.baseFacadeLod==="mid"?6:1,Math.round(length/(style.moduleM*(s.baseFacadeLod==="mid"?1.5:1)))));
 for(let j=0;j<rows;j++){
  const y0=h0+(h1-h0)*j/rows,y1=h0+(h1-h0)*(j+1)/rows;
  const glazing=s.baseFacadeLod==="far"?.23:s.baseFacadeLod==="mid"?.40:.51;
  const ya=y0+(y1-y0)*.20,yb=ya+(y1-y0)*glazing;
  const bay=length/slots;
  infill(0,length,y0,ya);
  for(let i=0;i<slots;i++){
   const from=bay*i,to=bay*(i+1),pad=s.baseFacadeLod==="near"?Math.max((bay-3.85)/2,bay*.18):Math.min(.85,bay*.12);
   const tinted=(i+style.seed%3)%4===1&&(style.accentPattern==="vertical-bays"||(style.accentPattern==="upper-bays"&&j>=Math.floor(rows*.60)));
   const wall=tinted?style.accent:style.wall;
   rect(tinted?"paintedPanel":"baseWall",wall,from,from+pad,ya,yb);
   if(s.baseFacadeLod==="near"&&to-from-2*pad>2.05){
    const c=(to+from)*.5;
    rect("schematicWindow",style.glass,from+pad,c-.028,ya,yb);
    rect("windowFrame","sill",c-.028,c+.028,ya,yb);
    rect("schematicWindow",style.glass,c+.028,to-pad,ya,yb);
   }else rect("schematicWindow",style.glass,from+pad,to-pad,ya,yb);
   windowCount++;
   rect(tinted?"paintedPanel":"baseWall",wall,to-pad,to,ya,yb);
   if(tinted)rect("paintedPanel",wall,from,to,yb,y1);else infill(from,to,yb,y1);
  }
 }
 return {windowCount,schematicEntrances};
}
