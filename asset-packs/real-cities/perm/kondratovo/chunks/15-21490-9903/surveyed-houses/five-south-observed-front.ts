import type {ReviewedWall,StudyHeightMode} from "../../../construction/surveyed-house";
import type {Ink} from "../../../../../construction/observed-model";

type Glazing="white"|"timber"|"dullSilver"|"olive"|"blue";
type Tier=readonly [Glazing,Glazing?]|null;
type Stack={
 readonly edge:number;
 /** Floor 2 to roof. Unseen lower tier is null, not a synthesized glazed loggia. */
 readonly levels:readonly [Tier,Tier,Tier,Tier];
 readonly split?:number;
};
const observedStacks=[
 // East to west follows the actual source ring, not an arbitrary sequence of rectangles.
 {edge:1,levels:[["dullSilver"],["white"],["white"],["dullSilver"]]},
 {edge:5,levels:[null,["olive","dullSilver"],["white","white"],["dullSilver","white"]],split:.50},
 {edge:9,levels:[["dullSilver","white"],["white","white"],["dullSilver","white"],["white","dullSilver"]],split:.53},
 {edge:13,levels:[["white","dullSilver"],["blue","timber"],["white","white"],["dullSilver","dullSilver"]],split:.50},
 {edge:17,levels:[null,["dullSilver","timber"],["white","olive"],["white","dullSilver"]],split:.47},
 {edge:21,levels:[null,["dullSilver","white"],["timber","white"],["white","dullSilver"]],split:.52},
 {edge:25,levels:[null,["dullSilver","white"],["olive","white"],["dullSilver","timber"]],split:.49},
 {edge:29,levels:[null,["dullSilver","white"],["white","timber"],["white","white"]],split:.54},
 {edge:33,levels:[null,null,["white"],["dullSilver"]]},
] as const satisfies readonly Stack[];
const byEdge=new Map<number,Stack>(observedStacks.map(row=>[row.edge,row]));
const entryEdges=new Set([3,7,11,15,19,23,27,31]);
const shortReturns=new Set([0,2,4,6,8,10,12,14,16,18,20,22,24,26,28,30,32,34]);
export const no5SouthEvidence={
 group:"105867342",
 stations:["1408415452_649020370_23_1691909057","1408413626_649018697_23_1759224290","1408416722_649019124_23_1759224298",
  "1408419782_649019404_23_1759224306","1408422681_649019640_23_1759224313","1408425765_649019876_23_1759224324","1408429058_649019842_23_1759224332"],
 frontage:"lane 2293416, only visible southern surfaces",
 confirmedStackEdges:observedStacks.map(o=>o.edge),
 glazedUnits:observedStacks.reduce((s,stack)=>s+stack.levels.reduce((n,f)=>n+(f?.length??0),0),0),
 coverage:"The balcony footprint steps and upper glazing rhythms are observed; shadowed ground-level apertures stay provisional. Original archived roof height and the other walls are unchanged.",
} as const;
const finish:Record<Glazing,{frame:Ink;glass:Ink;rail:Ink;slots:number}> = {
 white:{frame:"frame",glass:"skyGlass",rail:"panelConcrete",slots:4},
 timber:{frame:"shopWalnut",glass:"smokeGlass",rail:"seamConcrete",slots:4},
 dullSilver:{frame:"zinc",glass:"glass3",rail:"sill",slots:3},
 olive:{frame:"frame",glass:"smokeGlass",rail:"vergeAutumnLeaf",slots:4},
 blue:{frame:"frame",glass:"glass2",rail:"darkBlue",slots:3},
};
function flatWindow(w:ReviewedWall,id:string,u:number,y:number,width:number,dy:number,bath:boolean) {
 const a=u-width/2,b=u+width/2,l=y-dy/2,h=y+dy/2;
 if(a<.14||b>w.length-.12||l<w.plinth+.03||h>w.h-.19||!w.showAt(u,y))return 0;
 w.rect(id+".frame","streetObservedFrame",bath?"zinc":"frame",a,b,l,h,.027);
 const count=w.lod==="far"||bath?1:2;
 for(let j=0;j<count;j++){
  const ww=width/count,q=a+ww*j;
  w.rect(id+".pane"+j,"streetObservedPane",bath||j===1?"smokeGlass":"glass",q+.055,q+ww-.050,l+.057,h-.055,.043);
 }
 if(w.lod==="near")w.box(id+".sill","panelWindowSill","sill",u,l-.029,width+.087,.061,.092);
 return 1;
}
function relief(w:ReviewedWall,g:Glazing,n:number,u:number,v:number,deckY:number,storey:number){
 const a=finish[g],width=v-u,centre=(u+v)/2,key="sc5.loggia."+storey+"."+n;
 const head=deckY+2.10,railTop=deckY+.84,topFrame=head-.060,out=.288,shade=g==="dullSilver"?.128:.171;
 // Projection is measured from the fixed outside wall: a visibly set-back glass plane,
 // with solid returns and a real floor slab attached to the archive plane.
 w.box(key+".deck","sc5BalconyBearingSlab","seamConcrete",centre,deckY-.011,width+.030,.161,out+.024);
 w.box(key+".parapet","sc5BalconyOuterApron",a.rail,centre,(deckY+railTop)*.5,width,.831,out);
 w.box(key+".top","sc5BalconySupportBeam","panelConcrete",centre,head,width+.044,.131,out+.014);
 if(w.lod!=="far")for(const [part,x] of [["left",u+.039],["right",v-.039]] as const)
  w.box(key+"."+part,"sc5BalconyReturn","panelConcrete",x,(head+railTop)*.5,.088,head-railTop,out);
 const border=w.lod==="near"?.064:.078,left=u+border,right=v-border,top=topFrame;
 w.rect(key+".frame","sc5GlazingFrame",a.frame,left,right,railTop+.013,top,shade);
 const slots=w.lod==="near"?a.slots:w.lod==="mid"?2:1,ww=(right-left)/slots;
 for(let j=0;j<slots;j++){
  const start=left+j*ww,ink=j===1&&g==="timber"?"curtain":a.glass;
  // Positive depth leaves the original wall weather-tight; visible glass is recessed
  // behind the lip, not painted over the outer faces of the balcony.
  w.rect(key+".glazing"+j,"sc5LoggiaGlass",ink,start+.029,start+ww-.032,railTop+.073,top-.051,shade+.013);
 }
 if(w.lod==="near"&&g==="timber")w.rect(key+".transom","sc5TimberTransom",a.frame,left,right,top-.335,top-.286,shade+.017);
}
export function buildFiveSouthObservedWall(w:ReviewedWall,mode:StudyHeightMode):number|undefined {
 if(mode==="archive"||w.partId!==no5SouthEvidence.group)return;
 if(shortReturns.has(w.edgeIndex)){
  // Narrow 0.3–0.7m joins carry the solid returns, never a repeated starter window.
  if(w.length<.88){if(w.lod!=="far")for(let i=1;i<5;i++){const y=.15+w.h*.188*i;
   w.rect("sc5.panelJoin."+i,"precastPanelJoint","seamConcrete",0,w.length,y,y+.026,.010);}return 0;}
  return;
 }
 const stack=byEdge.get(w.edgeIndex);
 if(!stack&&!entryEdges.has(w.edgeIndex))return;
 if(w.outward[1]>-.96)return;
 let count=0;
 const step=w.h*.187,windowCentre=w.h*.120,doorFloor=w.base+.0;
 for(let i=1;i<5;i++){
  const y=doorFloor+.46+i*step;
  w.rect("sc5.course."+i,"precastPanelJoint","seamConcrete",.013,w.length-.013,y,y+.032,.009);
 }
 if(entryEdges.has(w.edgeIndex)){
  // Stair/service openings vary in width; the original indexed entrance is still
  // built by the shared host at its exact archived point below the wall face.
  for(let f=0;f<5;f++){
   const cy=windowCentre+step*f,bath=f%2===0;
   count+=flatWindow(w,"sc5.core."+f+".e",w.length*.166,cy,1.35,1.19,false);
   count+=flatWindow(w,"sc5.core."+f+".m",w.length*.504,cy+(bath?.15:.04),bath?.64:.84,bath?.65:.93,bath);
   count+=flatWindow(w,"sc5.core."+f+".w",w.length*.815,cy-.035,1.46,1.22,false);
  }
  return count;
 }
 const t=stack!;
 const left=.135,right=w.length-.127;
 count+=flatWindow(w,"sc5.base.ordinaryE",w.length*.24,windowCentre,1.36,1.13,false);
 if(w.length>5)count+=flatWindow(w,"sc5.base.ordinaryW",w.length*.74,windowCentre,1.47,1.14,false);
 t.levels.forEach((g,i)=>{
  if(g===null){
   // Foliage hides this lower tier. Preserve an unconfirmed ordinary opening,
   // but do not assign custom balcony detail unsupported by the public view.
   count+=flatWindow(w,"sc5.provisional."+i+".e",w.length*.26,windowCentre+step*(i+1),1.48,1.24,false);
   if(w.length>5)count+=flatWindow(w,"sc5.provisional."+i+".w",w.length*.73,windowCentre+step*(i+1),1.54,1.24,false);
   return;
  }
  const deckY=w.h*.255+step*i;
  if(g[1]){
   const split=left+(right-left)*(t.split??.5);
   relief(w,g[0],0,left,split-.042,deckY,i+2);relief(w,g[1],1,split+.043,right,deckY,i+2);count+=2;
  }else{relief(w,g[0],0,left,right,deckY,i+2);count++;}
 });
 return count;
}
