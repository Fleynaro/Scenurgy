import type {ReviewedWall,StudyHeightMode} from "../../../construction/surveyed-house";
import type {Ink} from "../../../../../construction/observed-model";

/** Independently matched interior corner of the original L-block. E32–E36 of
 * the north-facing wing and E39–E43 of the west-facing wing are seen from the
 * public court. The large north terminal blade (E47) really is blind masonry. */
export const no12CourtEvidence={
 group:"105880519",
 edges:[32,34,36,39,41,43,47],
 northWing:[32,34,36],
 westWing:[39,41,43,47],
 blankEdge:47,
 stations:["1408411932_649024390_23_1691909080","1408411807_649025636_23_1691909082","1408411741_649026759_23_1691909085",
  "1408414330_649026242_23_1691909133","1408414235_649027399_23_1691909136","1408414139_649027814_23_1691909137",
  "1408411819_649027982_23_1691909144","1408413244_649028095_23_1691909141","1408413853_649028128_23_1691909139","1408414366_649025636_23_1691909131"],
 coverage:"Two faces inside the publicly visible L-shaped yard, original entrances and blind section preserved; low areas screened by foliage and all other elevations retain provisional treatment.",
} as const;
type Column=readonly [fraction:number,width:number,aspect:"double"|"single"|"landing",rise:number];
const brickOpenings:Readonly<Record<number,readonly Column[]>>={
 32:[[.277,1.63,"double",0],[.515,.92,"landing",.09],[.777,1.33,"double",.013],[.910,.87,"single",.025]],
 36:[[.127,1.42,"double",.015],[.370,1.47,"double",0],[.603,.88,"landing",.125],[.818,1.26,"double",0],[.939,.90,"single",.01]],
 39:[[.149,1.12,"single",.025],[.347,1.60,"double",0],[.584,1.43,"double",0],[.744,.89,"landing",.14],[.913,1.38,"double",.046]],
 43:[[.170,1.72,"double",.012],[.391,.86,"landing",.15],[.597,1.53,"double",.022],[.738,.98,"single",.021],[.896,1.41,"double",0]],
};
type Exhibit={from:number;to:number;frames:readonly ("pvc"|"silver"|"wood")[]};
const narrowStacks:Readonly<Record<number,readonly Exhibit[]>>={
 // Parallax and leaves hide part of E34. Model only the overlap supported by
 // both views, and never distribute window banks over its adjoining masonry.
 34:[{from:.47,to:.947,frames:["pvc","silver","pvc","pvc"]}],
 41:[{from:.225,to:.649,frames:["pvc","wood","pvc","silver"]},{from:.712,to:.961,frames:["silver","pvc","silver","pvc"]}],
};

function aperture(w:ReviewedWall,id:string,u:number,cy:number,b:number,h:number,n:number,timber=false){
 const lo=cy-h/2,hi=cy+h/2,a=u-b/2,c=u+b/2;
 if(a<.065||c>w.length-.061||lo<w.plinth+.028||hi>w.h-.155||!w.showAt(u,cy))return 0;
 const frame:Ink=timber?"shopWalnut":"frame";
 w.rect(id+".frame","courtWindowFrame",frame,a,c,lo,hi,.033);
 const paneWidth=b/n;
 for(let j=0;j<n;j++){
  const pq=a+paneWidth*j;
  w.rect(id+".pane."+j,"courtWindowPane",j===1?"skyGlass":"smokeGlass",pq+.046,pq+paneWidth-.044,lo+.050,hi-.048,.049);
 }
 if(w.lod==="near")w.box(id+".sill","pressedWindowSill","sill",u,lo-.037,b+.08,.052,.098);
 return 1;
}
function fittedLoggia(w:ReviewedWall,s:Exhibit,i:number,level:number){
 const a=w.length*s.from,b=w.length*s.to,mid=(a+b)*.5,width=b-a,base=w.h*.236+w.h*.191*level,top=base+2.06,
 type=s.frames[level]!,frame:Ink=type==="wood"?"shopWalnut":type==="silver"?"zinc":"frame",
 tint:Ink=type==="wood"?"smokeGlass":type==="silver"?"glass3":"skyGlass",key="sc12.loggia."+i+"."+(level+2);
 // All ledges begin at the source wall and the glazing is recessed behind
 // the ledger and apron; there is no image, stand-alone plane, or duplicated mesh.
 w.box(key+".ledger","courtLoggiaBearingSlab","seamConcrete",mid,base,width+.046,.135,.258);
 w.box(key+".apron","courtLoggiaApron",type==="wood"?"seamConcrete":"sill",mid,base+.42,width,.746,.223);
 w.box(key+".head","courtLoggiaHead","pale",mid,top,width+.045,.118,.254);
 const low=base+.81,hi=top-.064,matDepth=type==="wood"?.121:.149;
 if(w.lod!=="far")for(const [n,u] of [["a",a+.046],["b",b-.046]] as const)
  w.box(key+".jamb."+n,"courtLoggiaBrickJamb","pale",u,(top+low)*.5,.090,top-low,.221);
 w.rect(key+".frame","courtLoggiaFrame",frame,a+.065,b-.068,low,hi,matDepth);
 const n=w.lod==="far"?1:w.lod==="mid"?2:Math.max(2,Math.round((width-.13)/.59)),di=(width-.133)/n;
 for(let j=0;j<n;j++){
  const u=a+.065+j*di;
  w.rect(key+".glass."+j,"courtLoggiaGlass",tint,u+.028,u+di-.026,low+.046,hi-.052,matDepth+.016);
 }
 if(w.lod==="near"&&type==="wood")w.rect(key+".transom","courtTransom",frame,a+.066,b-.068,hi-.27,hi-.22,matDepth+.018);
}
export function buildTwelveCourtObservedWall(w:ReviewedWall,mode:StudyHeightMode):number|undefined {
 if(mode==="archive"||w.partId!==no12CourtEvidence.group||!no12CourtEvidence.edges.some(i=>i===w.edgeIndex))return;
 const y=w.h*.208,course=w.h*.193,n=w.edgeIndex,tag="sc12.brick";
 // The older generic field remains behind this thin outside facing. Keep the
 // original structural profile, and leave the actually unobserved facades alone.
 w.rect(tag+".facing","observedSandLimeBrick","pale",.004,w.length-.004,w.plinth,w.h,.010);
 if(n===no12CourtEvidence.blankEdge){
  w.rect(tag+".blindFoot","observedBlindGablePlinth","seamConcrete",.013,w.length-.013,.12,.87,.022);
  if(w.lod==="near")w.box(tag+".blindThinCap","observedGableDrip","sill",w.length/2,w.h-.264,w.length-.038,.077,.059);
  return 0;
 }
 // Raised horizontal dark line that is visible above multiple entrances.
 // This is surface finish only, not a reconstruction of live utilities.
 w.rect(tag+".belt","observedMortarCourse","seamConcrete",.015,w.length-.015,y-.15,y+.028,.016);
 if(w.lod!=="far"){
  w.box(tag+".bandTop","observedDarkExteriorTrim","roof",w.length/2,y-.034,w.length-.154,.046,.066);
  w.box(tag+".bandBottom","observedDarkExteriorTrim","seamConcrete",w.length/2,y-.136,w.length-.157,.034,.057);
 }
 let count=0;
 for(const [u,b,type,rise] of brickOpenings[n]??[]){
  for(let f=0;f<5;f++){
   const h=type==="landing"?.64:type==="single"?1.17:1.27;
   // Small intermediate stair lights on offset landings, not balconies.
   const cy=w.h*.122+course*f +(type==="landing"?rise+(f===0?.049:.107):rise);
   const id="sc12.window."+Math.round(u*1000)+"."+f;
   count+=aperture(w,id,w.length*u,cy,b,h,type==="double"&&w.lod!=="far"?2:1,f===2&&n===39&&u<.20);
  }
 }
 for(const [i,s] of (narrowStacks[n]??[]).entries()){
  s.frames.forEach((_,level)=>fittedLoggia(w,s,i,level));
  count+=s.frames.length;
 }
 return count;
}
