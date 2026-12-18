import type {ReviewedWall,StudyHeightMode} from "../../../construction/surveyed-house";
import type {Ink} from "../../../../../construction/observed-model";

/** This is the long L-house facing the playground, not the small same-numbered
 * building farther south. Both faces are in the original source outline. */
export const no2LongEvidence={
 group:"105902963",archivedHeightM:15,
 east:[7,11],west:[15],blindGable:11,
 westStations:["1408408013_649021133_23_1759225527","1408407768_649024187_23_1759225522","1408407542_649027354_23_1759225517"],
 eastStations:["1408411771_649026186_23_1691909084","1408411807_649025636_23_1691909082","1408411837_649025063_23_1691909081",
  "1408411932_649024390_23_1691909080","1408412057_649022638_23_1691909076"],
 coverage:"West street glazing above the tree line and opposite courtyard windows/brick end are observed. Tree-covered western lower storeys and noncourtyard returns remain provisional.",
} as const;
type Style="ivory"|"dark"|"wood"|"zinc";
const glazing:Record<Style,readonly [Ink,Ink,Ink]> = {
 ivory:["frame","skyGlass","sill"],dark:["zinc","smokeGlass","panelConcrete"],wood:["shopWalnut","glass2","seamConcrete"],zinc:["zinc","glass3","seamConcrete"],
};
type Bays={readonly a:number;readonly b:number;readonly seen:readonly [Style|null,Style|null,Style|null,Style|null]};
const westBands=[
 // Ranges follow the brick piers in the horizontal rectification, measured on
 // the archived western edge from south to north. Null levels are obscured.
 {a:.32,b:6.62,seen:[null,"dark","wood","ivory"]},
 {a:7.02,b:11.77,seen:[null,"ivory","dark","ivory"]},
 {a:12.18,b:16.87,seen:[null,null,"ivory","zinc"]},
 {a:17.32,b:21.75,seen:[null,null,null,"ivory"]},
 {a:39.65,b:45.17,seen:[null,null,"ivory","wood"]},
 {a:45.56,b:50.91,seen:["dark","ivory","wood","dark"]},
 {a:51.45,b:58.15,seen:["ivory","dark","ivory","zinc"]},
] as const satisfies readonly Bays[];
const courtyardColumns=[
 [2.28,1.63,"paired"],[5.13,1.45,"paired"],[7.06,.86,"landing"],[10.76,2.18,"paired"],[13.02,.92,"single"],
 [22.68,1.91,"paired"],[26.04,.98,"landing"],[27.92,1.43,"paired"],[31.57,1.45,"paired"],[34.66,1.39,"paired"],
] as const;
const courtyardLoggias=[
 {a:14.19,b:17.28,styles:["ivory","ivory","dark","ivory"]},
 {a:18.01,b:20.43,styles:["dark","ivory","zinc","ivory"]},
] as const satisfies readonly {a:number;b:number;styles:readonly Style[]}[];

function window(w:ReviewedWall,key:string,u:number,cy:number,width:number,dy:number,paired:boolean,fallback=false) {
 const a=u-width/2,b=u+width/2,y=cy-dy/2,t=cy+dy/2;
 if(a<.114||b>w.length-.115||y<w.plinth+.028||t>w.h-.14||!w.showAt(u,cy))return 0;
 w.rect(key+".frame",fallback?"approxCourtyardSash":"observedExteriorSash",fallback?"zinc":"frame",a,b,y,t,.032);
 const n=paired&&w.lod!=="far"?2:1,span=width/n;
 for(let j=0;j<n;j++)
  w.rect(key+".pane"+j,"outsideGlazing",j===1?"skyGlass":"smokeGlass",a+span*j+.054,a+span*(j+1)-.048,y+.062,t-.055,.048);
 if(w.lod==="near"&&!fallback)w.box(key+".sill","observedWindowSill","sill",u,y-.027,width+.093,.059,.096);
 return 1;
}
function bay(w:ReviewedWall,id:string,style:Style,a:number,b:number,f:number,wide:boolean){
 const y=w.h*(.235+(f-1)*.19),top=y+2.06,rail=y+.77,u=(a+b)/2,width=b-a,d=wide?.166:.242,
 [frame,glass,apron]=glazing[style],front=d*.69+.016;
 // Street bands sit shallower than the localized court loggias. Each is
 // mounted to, and not a separate copy of, the exact source wall.
 w.box(id+".ledge","sc2BalconyBearingLedge","seamConcrete",u,y+.021,width+.045,.119,d+.034);
 w.box(id+".apron","sc2ExteriorApron",apron,u,(y+rail)/2,width,.74,d);
 if(!wide||w.lod!=="far")w.box(id+".head","sc2ExternalLintel","pale",u,top,width+.045,.092,d+.023);
 if(w.lod!=="far")for(const [side,x] of [["a",a+.046],["b",b-.042]] as const)
  w.box(id+".return."+side,"sc2BrickReturn","pale",x,(rail+top)*.5,.085,top-rail,d);
 const l=a+.064,r=b-.066;
 w.rect(id+".frame","sc2LoggiaFrame",frame,l,r,rail+.019,top-.042,front);
 const panes=w.lod==="far"?1:w.lod==="mid"?wide?4:2:Math.min(10,Math.max(3,Math.round((r-l)/.59)));
 for(let j=0;j<panes;j++){
  const ww=(r-l)/panes,x=l+ww*j;
  w.rect(id+".glass"+j,"sc2RecessedLoggiaGlazing",style==="wood"&&j%3===1?"curtain":glass,x+.026,x+ww-.027,rail+.079,top-.087,front+.013);
 }
 if(w.lod==="near"&&style==="wood")w.rect(id+".rail","sc2WoodTransom",frame,l,r,top-.433,top-.394,front+.016);
}
export function buildTwoSouthObservedWalls(w:ReviewedWall,mode:StudyHeightMode):number|undefined {
 if(mode==="archive"||w.partId!==no2LongEvidence.group||![7,11,15].includes(w.edgeIndex))return;
 let n=0;
 const west=w.edgeIndex===15,step=w.h*.187,centre=w.h*.118,skin=west?"panelConcrete":"pale";
 w.rect("sc2.facing","sc2ObservedCourtyardWall",skin,.009,w.length-.008,w.plinth,w.h,.010);
 if(w.edgeIndex===11){
  // Close public photographs show masonry and the external dark rain strip,
  // but no openings at any height on this terminal face.
  const x=w.length*.436;
  w.box("sc2.gable.strip","sc2ObservedDrainTrim","roof",x,w.h*.502,.074,w.h-.29,.069);
  if(w.lod==="near")for(const y of [2.11,4.76,7.42,10.21,12.85])
   w.box("sc2.gable.collar","sc2DrainSupport","zinc",x,y,.126,.055,.086);
  w.rect("sc2.gable.plinth","sc2BlindGablePlinth","seamConcrete",.013,w.length-.013,.12,.87,.018);
  return 0;
 }
 for(let f=1;f<5;f++){
  const cy=.35+step*f;
  w.rect("sc2.belt."+f,"sc2FacadeCourse","seamConcrete",.02,w.length-.02,cy,cy+(west?.079:.025),.018);
 }
 if(west){
  // Only measured band spans get geometric loggias. Under foliage keep a
  // neutral window study instead of borrowing the whole glazed upper facade.
  for(const [i,t] of westBands.entries()){
   t.seen.forEach((s,f)=>{
    if(s){bay(w,"sc2.west.band"+i+"."+(f+2),s,t.a,t.b,f+1,true);n++;}
    else for(const q of [.27,.72])n+=window(w,"sc2.west.provisional"+i+"."+(f+2)+"."+q,t.a+(t.b-t.a)*q,centre+step*(f+1),1.37,1.23,true,true);
   });
   for(const q of [.27,.72])n+=window(w,"sc2.west.provisional"+i+".base."+q,t.a+(t.b-t.a)*q,centre,1.35,1.17,true,true);
  }
  for(const u of [24.42,27.82,31.61,35.04,38.39])
   for(let f=0;f<5;f++)n+=window(w,"sc2.west.hidden"+u+"."+f,u,centre+step*f,1.42,1.20,true,true);
  return n;
 }
 for(const [u,b,type] of courtyardColumns)for(let f=0;f<5;f++){
  const landing=type==="landing",raised=landing?.125:0;
  n+=window(w,"sc2.court.window"+u+"."+f,u,centre+step*f+raised,b,landing?.63:1.26,type==="paired");
 }
 for(const [i,t] of courtyardLoggias.entries()){
  t.styles.forEach((s,j)=>{bay(w,"sc2.court.loggia"+i+"."+(j+2),s,t.a,t.b,j+1,false);n++;});
  n+=window(w,"sc2.court.lower"+i,(t.a+t.b)*.5,centre,1.47,1.20,true,true);
 }
 // Continuous visible darker line above the two actual door anchors; no
 // operational details are supplied. The entry builder itself is unchanged.
 if(w.lod!=="far")w.box("sc2.court.trim","sc2ObservedExteriorTrim","roof",w.length/2,w.h*.202,w.length-.17,.048,.066);
 return n;
}
