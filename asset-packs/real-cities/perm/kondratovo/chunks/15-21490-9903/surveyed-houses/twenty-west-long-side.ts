import type { Ink } from "../../../../../construction/observed-model";
import type {ReviewedWall,StudyHeightMode} from "../../../construction/surveyed-house";
import {bank} from "../../../construction/registered-openings";
import {twentyWestEvidence} from "./twenty-west-evidence";

type Bay=readonly[number,number,number];
// Fractions along each true source edge (south to north), not positions
// shared by a differently proportioned house. Columns are read independently.
const strip10:readonly Bay[]=[[.018,.365,8],[.383,.704,7],[.718,.993,6]];
const strip14:readonly Bay[]=[[.022,.365,7],[.379,.700,6],[.716,.991,6]];
// At seven storeys the six upper rows are front-glazed. Inside each bay a
// full-height lower panel may replace the opaque chocolate apron. It is an
// observed asymmetric property of that row, not random apartment noise.
const longLow10=["100","110","011","011","001","001"] as const;
const longLow14=["001","011","110","110","100","100"] as const;
// Curtains usually occupy an entire apartment bay. Do not scatter dark and
// light glass per pane as a checkerboard in a neutral overcast street view.
const overcast:readonly Ink[]=["smokeGlass","glass3","glass3","skyGlass"];
const frosted:readonly Ink[]=["curtain","curtain","skyGlass","curtain"];
const neutral:readonly Ink[]=["smokeGlass","glass2","skyGlass","glass3","curtain"];
const ground10:readonly(readonly[number,number])[]=[[.129,.052],[.270,.083],[.455,.082],[.597,.047],[.726,.046],[.856,.079]];
const ground14:readonly(readonly[number,number])[]=[[.156,.079],[.302,.045],[.432,.047],[.576,.083],[.763,.084],[.908,.045]];
function gallery(w:ReviewedWall,row:number,column:number,v:Bay,long:boolean){
 const L=w.length,lo=L*v[0],hi=L*v[1],scale=w.h/26.9,c=(7.10+3.16*row)*scale,h=1.67*scale;
 const bottom=c-h/2,top=c+h/2,ext=long?.98*scale:0,tag="westMeasured.gallery."+row+"."+column;
 const phase=(row+2*column+(w.edgeIndex===14?2:0)),count=w.lod==="near"?v[2]:w.lod==="mid"?Math.ceil(v[2]/1.8):2;
 // The projecting full bay is already expressed by the original metre plan;
 // a second one-metre protrusion here would lengthen the surveyed mass.
 const lighter=(w.edgeIndex===14&&row===5&&column===1)||(w.edgeIndex===10&&row===5&&column===2)
  ||(w.edgeIndex===10&&row===2&&column===0);
 const front=w.lod==="far"?.03:.061,panes=lighter?frosted:overcast;
 w.rect(tag+".frame","loggiaFrame","frame",lo,hi,bottom-ext,top,front);
 for(let i=0;i<count;i++){
  const a=lo+(hi-lo)*i/count,b=lo+(hi-lo)*(i+1)/count;
  const inner=w.lod==="far"?.022:.046;
  w.rect(tag+".light."+i,"loggiaGlazing",panes[(Math.floor(i/3)+phase)%panes.length]!,a+inner,b-inner,bottom+.036,top-.044,front+.011);
  if(long&&w.lod!=="far")w.rect(tag+".lower."+i,"lowerLoggiaPanel",frosted[(phase+Math.floor(i/3))%frosted.length]!,a+inner,b-inner,bottom-ext+.044,bottom-.044,front+.011);
 }
 if(long&&w.lod==="far")w.rect(tag+".lower.0","lowerLoggiaPanel","curtain",lo+.04,hi-.04,bottom-ext+.044,bottom-.044,front+.011);
 if(w.lod!=="far")w.box(tag+".sill","shallowWeatherSill","sill",(lo+hi)/2,bottom-ext-.024,hi-lo+.055,.072,.126);
}
function rowOfLights(w:ReviewedWall,tag:string,positions:readonly(readonly[number,number])[],row:number,y:number){
 let n=0;for(const [i,[at,width]]of positions.entries())n+=bank(w,{id:"westMeasured."+tag+"."+row+"."+i,
  centre:at*w.length,centreY:y,width:width*w.length,height:(row===0?1.64:1.55)*w.h/26.9,
  panes:width*w.length>1.45?2:1,depth:.078,glass:neutral});
 return n;
}
export function westLoggiaStreet(w:ReviewedWall,mode:StudyHeightMode):number|undefined{
 if(mode!=="panorama"||w.partId!==twentyWestEvidence.body||w.base!==0)return;
 const e=w.edgeIndex,returns=e===11||e===13;
 if(e!==10&&e!==12&&e!==14&&!returns)return;
 const sc=w.h/26.9,L=w.length,tag="westMeasured.";
 w.rect(tag+"ochre","observedOchreBrick","warmBrick",0,L,w.plinth,w.h,.018);
 w.rect(tag+"plinth","stoneSocle","seamConcrete",0,L,0,w.plinth,.019);
 if(e===12){
  // The two broad central W-casements, flanked by narrower rows, stay
  // separate from the loggias. No balcony or doorway in the inset.
  const places:readonly(readonly[number,number])[]=[[.142,.092],[.390,.139],[.720,.137],[.938,.096]];
  let n=rowOfLights(w,"centre",places,0,3.54*sc);
  for(let f=0;f<6;f++)n+=rowOfLights(w,"centre",places,f+1,(6.78+3.17*f)*sc);
  return n;
 }
 w.rect(tag+"upper","continuousChocolateBrick","darkBrick",0,L,4.83*sc,w.h-.06,.033);
 if(returns)return 0; // the shallow return is dark like its bank, not a row of false end windows
 const strips=e===10?strip10:strip14,aprons=e===10?longLow10:longLow14;
 let n=rowOfLights(w,"baseLights",e===10?ground10:ground14,0,3.49*sc);
 for(let row=0;row<6;row++)for(const [col,strip]of strips.entries()){
  gallery(w,row,col,strip,aprons[row]![col]==="1");n++;
 }
 return n;
}
