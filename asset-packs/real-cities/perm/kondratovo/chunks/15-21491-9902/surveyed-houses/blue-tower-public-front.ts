import type {Ink} from "../../../../../construction/observed-model";
import {sign} from "../../../construction/observed-frontage";
import {bank,field} from "../../../construction/registered-openings";
import type {ReviewedWall} from "../../../construction/surveyed-house";

export const blueTowerPublicWitnesses=[
 "1408443542_648995665_23_1789969490", // Short blue end directly from the public north approach.
 "1408437237_648998385_23_1759222412", // Blue end and long pale face in the same frame.
 "1408437839_649000474_23_1759222410", // Long pale facade and storefront.
 "1408438185_649001293_23_1759222408", // Alternate ordinary street angle of those same walls.
 "1408436730_648995050_23_1759222416",
] as const;
const tall="2003425267", shop="3908358660";
const levels=[4.08,6.91,9.76,12.58,15.43,18.26,21.10,23.94,26.80,29.64,32.46,35.30,38.16,40.93,43.72,46.49];
const stripes={w:"chalk",g:"baseGray",p:"salmonPanel",o:"warmBrick",a:"mustardPanel",b:"darkBlue",n:"pale"} as const satisfies Record<string,Ink>;
/** Upper pigment in the actual blue end, sampled from the two most legible
 * public directions. One short palette row is a surveyed design cue, not
 * random panel placement and not a claim that every brick was read.
 * U runs along the immutable archived edge orientation. */
const tiles:Readonly<Record<number,readonly string[]>>={
 9:["..w....","..o..p.","ao.w..n","pwnabpo","onwpawo","powgpa."],
 10:["n","p","w","a","b","n"],
 11:["..","..","..","na","pa","no"],
 12:["b","b","p","n","a","n"],
 13:["..b.","...w",".woa","gnao","wpnw","oaon"],
};
const west:{
 readonly [edge:number]:{ readonly windows?:readonly number[]; readonly gallery?:number;readonly apron?:Ink;readonly dep?:number }
}={
 14:{windows:[.30,.72]},16:{windows:[.13],gallery:.59,apron:"warmBand",dep:.49},
 18:{windows:[.25,.72]},20:{windows:[.83],gallery:.41,apron:"warmBand",dep:.43},
 22:{windows:[.28,.72]},25:{gallery:.51,apron:"honey",dep:.39},
 27:{windows:[.26,.70]},
};
export const blueTowerRegisteredNorth=[9,10,11,12,13] as const;
export const blueTowerRegisteredWest=[14,16,18,20,22,25,27] as const;
export const blueTowerRetailFaces=[8,9,11,13,14] as const;
const brightGlass=["skyGlass","glass2","curtain","smokeGlass"] as const;
type InlayRect=readonly [from:number,to:number,bottom:number,top:number];
type Inlay={tag:string;kind:string;ink:Ink;rect:InlayRect};

function coveredPieces(piece:InlayRect,cover:InlayRect):readonly InlayRect[]{
 const [a,b,y,z]=piece,lo=Math.max(a,cover[0]),hi=Math.min(b,cover[1]),
  foot=Math.max(y,cover[2]),top=Math.min(z,cover[3]);
 if(hi-lo<1e-7||top-foot<1e-7)return [piece];
 return ([[a,lo,y,z],[hi,b,y,z],[lo,hi,y,foot],[lo,hi,top,z]] as const).filter(r=>r[1]-r[0]>1e-7&&r[3]-r[2]>1e-7);
}
/** The photographed colours, close-coupled trims and flush windows are a
 * single face, not another stack of decals. At ordinary Models depth
 * precision 11 mm of physical offset between two painted quads still
 * causes striped tiles at long view. Cut the actual visible patches, use
 * one face plane and preserve the opening boundaries rather than pushing
 * the surfaces out into space or changing the camera. */
function insetSheet(w:ReviewedWall,depth:number){
 const layers:Inlay[]=[];
 function put(tag:string,kind:string,ink:Ink,from:number,to:number,bottom:number,top:number){
  const a=Math.max(.008,from),b=Math.min(to,w.length-.008),
   y=Math.max(w.plinth,bottom),t=Math.min(top,w.h-.045);
  if(b-a>.002&&t-y>.002)layers.push({tag,kind,ink,rect:[a,b,y,t]});
 }
 function cut(){
  for(const [i,l] of layers.entries()){
   let visible:readonly InlayRect[]=[l.rect];
   for(let j=i+1;j<layers.length&&visible.length;j++)visible=visible.flatMap(r=>coveredPieces(r,layers[j]!.rect));
   for(const v of visible)w.rect(l.tag,l.kind,l.ink,...v,depth);
  }
 }
 return {put,cut};
}
type Sheet=ReturnType<typeof insetSheet>;

function northLight(w:ReviewedWall,sheet:Sheet,name:string,centre:number,y:number,width:number,
 height:number,count:number,projection=0,apron?:Ink):number {
 const a=Math.max(.035,centre-width/2),b=Math.min(w.length-.035,centre+width/2),
  mid=(a+b)*.5,span=b-a,foot=Math.max(w.plinth+.02,y-height/2),top=Math.min(w.h-.16,y+height/2);
 if(span<.41||top-foot<.34||!w.showAt(mid,(foot+top)*.5))return 0;
 const elevated=projection>0&&w.lod!=="far";
 let face=sheet;
 if(elevated){
  // The pane front is one cut sheet at the observed depth. Its metal
  // side returns meet that plane; a recessed solid substrate supports
  // the glass without drawing a second face directly behind every pane.
  const side=.035,lip=.06,inside=span-2*side,high=top-foot;
  w.box(name+".substrate","glazedLoggia","frame",mid,(foot+top)*.5,span,high,projection-.060);
  w.box(name+".returnL","glazedLoggia","frame",a+side*.5,(foot+top)*.5,side,high,projection);
  w.box(name+".returnR","glazedLoggia","frame",b-side*.5,(foot+top)*.5,side,high,projection);
  w.box(name+".head","glazedLoggia","frame",mid,top-lip*.5,inside,lip,projection);
  w.box(name+".sole","glazedLoggia","frame",mid,foot+lip*.5,inside,lip,projection);
  if(w.lod==="near")w.box(name+".drip","windowSill","sill",mid,foot-.030,span+.034,.055,projection+.063);
  face=insetSheet(w,projection);
  face.put(name+".casing","glazedLoggia","frame",a+side,b-side,foot+lip,top-lip);
 }else face.put(name+".casing",projection>0?"glazedLoggia":"windowFrame","frame",a,b,foot,top);
 if(apron&&foot-.50>=w.plinth){
  if(elevated)w.box(name+".apron","loggiaApron",apron,mid,foot-.25,span,.50,projection+.012);
  else face.put(name+".apron","loggiaApron",apron,a,b,foot-.50,foot);
 }
 const panes=Math.max(1,Math.min(w.lod==="far"?Math.min(2,count):count,Math.floor(span/.235)));
 const seed=Math.round(3*mid+4*top);
 for(let k=0;k<panes;k++)face.put(name+".pane."+k,"windowPane",brightGlass[(seed+k*2)%brightGlass.length]!,
  a+k*span/panes+.035,a+(k+1)*span/panes-.037,foot+.071,top-.062);
 if(elevated)face.cut();
 return 1;
}
function endWall(w:ReviewedWall):number{
 const L=w.length,e=w.edgeIndex,stacked=e===11,front=e===9,rings=tiles[e]!;
 const sheet=insetSheet(w,.043),f=(name:string,ink:Ink,a:number,b:number,y:number,h:number)=>
  sheet.put(name,"observedFinishField",ink,a,b,y,h);
 f("kamaBlueEnd","darkBlue",0,L,w.plinth,w.h-.57);
 f("kamaBlueEndEave","pale",0,L,w.h-.57,w.h);
 for(const [row,g] of rings.entries())for(let i=0;i<g.length;i++){
  const color=stripes[g[i] as keyof typeof stripes];if(!color||color==="darkBlue")continue;
  const start=(i+.02)*L/g.length,end=(i+.98)*L/g.length,y=32.78+row*2.39;
  f("kamaBlueColourPanel."+row+"."+i,color,start,end,y,y+2.35);
 }
 let n=0;
 for(const [row,y] of levels.entries()){
  if(stacked&&row>0)n+=northLight(w,sheet,"kamaEndLoggia."+row,L*.52,y,L*.88,1.55,5,.46,row===7?"pale":"warmBand");
  if(front)for(const [k,p] of [.26,.62].entries()){
   const u=L*p;
   if(row<12&&w.lod!=="far"&&(row===2||row===6||k===1&&row===8))
    f("kamaEndWindowSkirt."+k+"."+row,"pale",u-.68,u+.68,y-1.42,y-.75);
   n+=northLight(w,sheet,"kamaEndSingle."+k+"."+row,u,y,1.37,1.40,2);
  }
  if(e===10&&row>0)f("kamaFoldLightReturn."+row,"frame",L*.07,L*.72,y-.66,y+.65);
 }
 sheet.cut();
 return n;
}
function longWall(w:ReviewedWall):number{
 const L=w.length,e=w.edgeIndex,rule=west[e];
 // This elevation is pale panel with brown enclosed banks; the coloured
 // vertical patchwork belongs to the short end, not the long wall.
 field(w,"kamaWestPalePanel","chalk",0,L,w.plinth,w.h,.030);
 if(!rule)return 0;
 let n=0;
 for(const [row,y] of levels.entries()){
  if(w.lod!=="far")field(w,"kamaWestJoint."+row,"baseGray",0,L,y-1.26,y-1.223,.036);
  if(rule.gallery!==undefined&&row>0)n+=bank(w,{id:"kamaWestEnclosed."+row,centre:L*rule.gallery,centreY:y,
   width:L*(e===25?.76:.73),height:1.47,panes:e===25?4:5,depth:rule.dep??.44,
   apron:row===8?"baseGray":rule.apron,lowerPanelH:.49,glass:brightGlass});
  for(const [i,p] of (rule.windows??[]).entries())n+=bank(w,{id:"kamaWestPaired."+i+"."+row,centre:L*p,centreY:y,
   width:e===16?1.18:1.55,height:1.40,panes:2,glass:brightGlass});
 }
 return n;
}
function shopFace(w:ReviewedWall):number{
 const L=w.length,e=w.edgeIndex,id="kamaPublicShop",entry=e===8,corner=e===9,near=e===11,row=entry||corner?1.28:1.40;
 // The three-metre archive roof remains in place. Put the matching white
 // fascia and blue jambs on the street shell, not a fictional upper storey.
 field(w,id+".whiteCap","chalk",0,L,2.38,w.h,.064);
 if(entry||corner||near){
  field(w,id+".blueJamb0","darkBlue",.014,L*.14,w.plinth,2.58,.075);
  field(w,id+".blueJamb1","darkBlue",L*.87,L-.014,w.plinth,2.58,.075);
 }
 if(w.lod!=="far"&&(entry||corner))
  w.box(id+".thinCanopy","publicShopCanopy","chalk",L*.51,2.34,L*.94,.135,.34);
 // Clearly visible public glazing and display band only; no interior or
 // street-facing inference from the private rear wall.
 const deck=entry?.70:corner?.58:near?.50:e===13?.61:.56,bw=L*deck,li=(L-bw)*.5;
 w.rect(id+".shopGlazing","publicDisplayGlass","glass2",li,L-li,.14,2.20,.086);
 const count=w.lod==="far"?1:Math.max(3,Math.floor(bw/.91));
 for(let k=0;k<=count;k++){
  const u=li+k*bw/count;
  w.rect(id+".mullion."+k,"publicDisplayFrame","frame",u-.026,u+.026,.13,2.19,.097);
 }
 if(!entry)w.rect(id+".transom","publicDisplayFrame","frame",li,L-li,row-.024,row+.024,.097);
 if(entry){
  // Separate the two public glazed leaf silhouettes above the doorstep.
  // These are exterior sash geometry, not inferred playable entrances.
  const centre=L*.51,half=Math.min(1.0,bw*.30);
  if(w.lod!=="far"){
   for(const [k,u] of [centre-half,centre,centre+half].entries())
    w.rect(id+".entrySash."+k,"publicDisplayFrame","frame",u-.038,u+.038,.16,2.14,.108);
   w.rect(id+".entryHead","publicDisplayFrame","frame",centre-half,centre+half,1.77,1.85,.108);
  }
  for(const [k,[a,b]] of [[.11,.34],[.68,.89]].entries())
   w.rect(id+".fasciaRule."+k,"publicStoreBand","red",L*a!,L*b!,2.47,2.51,.086);
  // Readable lettering is geometric at Near/Mid and a muted red fascia
  // silhouette at Far. The archived public street sign showed this word.
  const reverse=w.tangent[0]*w.outward[1]-w.tangent[1]*w.outward[0]>0;
  sign({lod:w.lod,reverse,wall:w.rect},id+".letters","\u041c\u0410\u0413\u041d\u0418\u0422",L*.51,2.56,L*.61,.30,"red",.088);
 }
 return 1;
}
export function reviewBlueTowerPublicFront(w:ReviewedWall):number|undefined{
 if(w.partId===shop&&w.base===0&&blueTowerRetailFaces.some(e=>e===w.edgeIndex))return shopFace(w);
 if(w.partId!==tall||w.base!==0)return;
 if(blueTowerRegisteredNorth.some(e=>e===w.edgeIndex))return endWall(w);
 if(blueTowerRegisteredWest.some(e=>e===w.edgeIndex)||[15,17,19,21,23,24,26].includes(w.edgeIndex))return longWall(w);
 return undefined;
}