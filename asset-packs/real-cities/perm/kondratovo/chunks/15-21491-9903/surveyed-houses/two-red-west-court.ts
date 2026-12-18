import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {bank,field} from "../../../construction/registered-openings";
import type {ReviewedWall} from "../../../construction/surveyed-house";

/** Local frontage measurements in each ORIGINAL vmap wall frame, read
 * from the saved public route at E385 m. A frame remains a separate entrance
 * even if the outer shell had one similarly configured generic facade. */
export const sadovoeTwoCourtDoors={
 "2063142":{edge:24,u:2.21643,depth:.15832,width:2.84,canopy:1.35},
 "2063138":{edge:34,u:2.23903,depth:.040,width:3.26,canopy:1.50},
 "2063137":{edge:44,u:2.23901,depth:.040,width:2.99,canopy:1.45},
} as const;
export const sadovoeTwoCourtStations=[
 "1408448404_649029869_23_1691909283","1408448421_649029195_23_1691909285",
 "1408448439_649028634_23_1691909287","1408448463_649027646_23_1691909289",
 "1408448481_649027051_23_1691909291","1408448505_649026040_23_1691909295",
 "1408448535_649025007_23_1691909298","1408448469_649024423_23_1691909300",
] as const;
type Gallery={u:number;width:number;depth:number;dark:readonly number[];coldGround?:boolean};
type Face={red:number;rooms?:readonly number[];loggia?:Gallery;strip?:readonly [number,number,number]};
const gallery=(u:number,width:number,depth:number,dark:readonly number[],coldGround=false):Gallery=>({u,width,depth,dark,coldGround});
const fronts:Readonly<Partial<Record<number,Face>>>={
 20:{red:5.72,rooms:[1.32,4.46],strip:[3.10,5.75,8.35]},
 22:{red:5.72,loggia:gallery(2.11,4.03,.47,[2,4])},
 24:{red:5.69},
 26:{red:5.83,loggia:gallery(2.16,4.00,.48,[1,3],true)},
 28:{red:5.83,rooms:[1.71,4.50]},
 29:{red:5.83,rooms:[1.52,4.57],strip:[4.43,7.58,8.51]},
 30:{red:5.54,rooms:[1.79,4.55],strip:[0,2.95,8.39]},
 32:{red:5.54,loggia:gallery(2.10,3.98,.44,[2,4],true)},
 34:{red:5.71},
 36:{red:5.71,loggia:gallery(2.04,3.93,.48,[1])},
 38:{red:5.69,rooms:[1.55,4.54],strip:[.02,2.85,8.39]},
 39:{red:5.69,rooms:[1.46,4.56]},
 40:{red:5.64,rooms:[1.61,4.64],strip:[3.23,6.65,8.33]},
 42:{red:5.64,loggia:gallery(1.86,3.62,.50,[1],true)},
 44:{red:5.68},
 46:{red:5.57,loggia:gallery(2.05,4.08,.54,[2,3],true)},
 48:{red:5.57,rooms:[1.62,4.26],strip:[.27,3.07,8.37]},
 49:{red:5.57,rooms:[5.31]},
};
const floors=[2.06,4.78,7.53,10.25,12.99] as const;
const tagged=(w:ReviewedWall,y:number)=>y<w.h-.20;
function projectGallery(w:ReviewedWall,key:string,g:Gallery,y:number,row:number){
 if(!tagged(w,y+1.05))return;
 const a=Math.max(.04,g.u-g.width/2),b=Math.min(g.u+g.width/2,w.length-.04),width=b-a;
 const bottom=y-.99,rail=y-.33,head=y+.95;
 const dark=g.dark.includes(row),frame:Ink=dark?"shopWalnut":"blankDrum";
 const apron:Ink=g.coldGround&&row===0?"fadedZincRoof":"chalk";
 if(w.lod==="far"||!w.projectedQuad){
  w.rect(key+".apron","observedCourtBalconyApron",apron,a,b,bottom,rail,.062);
  w.rect(key+".glass","observedCourtBalconyGlazing",dark?"smokeGlass":"glass3",a,b,rail,head,.066);
  w.rect(key+".head","observedCourtBalconyRoof","chalk",a,b,head,head+.11,.070);
  return;
 }
 // These attached chamfer returns, undersides and copings close against the
 // original shell. Veneer is not a floating rectangle or an extra floor.
 const d=row===0?g.depth*.80:g.depth, c=w.lod==="near"?.36:.29;
 const path:readonly [number,number][]=[[a,-.014],[a+.08,d*.37],[a+c,d],
                                       [b-c,d],[b-.08,d*.40],[b,-.014]];
 const Q=w.projectedQuad;
 const at=(p:readonly [number,number],h:number,offset=0):XYZ=>[p[0],h,p[1]+offset];
 for(let k=1;k<path.length;k++){
  const p=path[k-1]!,q=path[k]!,tag=key+".piece"+k;
  const panel=(name:string,part:string,ink:Ink,lo:number,hi:number,v:number)=>
   Q(tag+"."+name,part,ink,[at(p,lo,v),at(q,lo,v),at(q,hi,v),at(p,hi,v)],"out");
  panel("apron","observedCourtBalconyApron",apron,bottom,rail,0);
  panel("frame","observedCourtBalconyFrame",frame,rail,head,0);
  panel("cap","observedCourtBalconyRoof","chalk",head,head+.13,0);
  const N=k===3?(w.lod==="near"?Math.max(3,Math.round(width/.49)):4):1;
  for(let i=0;i<N;i++){
   const f=(t:number):readonly [number,number]=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
   const p1=f((i+.07)/N),p2=f((i+.93)/N);
   const colors:readonly Ink[]=dark?["smokeGlass","curtain","glass3"]:["glass3","skyGlass","glass2","curtain"];
   Q(tag+".glass."+i,"observedCourtBalconyGlazing",colors[(i+2*k+row)%colors.length]!,
    [at(p1,rail+.050,.013),at(p2,rail+.050,.013),at(p2,head-.052,.013),at(p1,head-.052,.013)],"out");
  }
  Q(tag+".soffit","observedCourtBalconySoffit","sill",[at([p[0],-.018],bottom),at(p,bottom),at(q,bottom),at([q[0],-.018],bottom)],"down");
  Q(tag+".coping","observedCourtBalconyCap","chalk",[at([p[0],-.018],head+.13),at(p,head+.13),at(q,head+.13),at([q[0],-.018],head+.13)],"up");
 }
}
function drawPassage(w:ReviewedWall,doorId:string,entry:typeof sadovoeTwoCourtDoors[keyof typeof sadovoeTwoCourtDoors]){
 const u=entry.u,key="entry."+doorId+".witnessedCourt";
 const Q=w.projectedQuad;
 const a=u-entry.width/2,b=u+entry.width/2,leaf=Math.max(.090,entry.depth+.007);
 w.rect(key+".portal","observedCourtEntrancePortal","seamConcrete",a,b,.10,2.40,leaf-.027);
 w.rect(key+".leaf","observedCourtEntranceLeaf","door",u-.84,u+.84,.185,2.13,leaf);
 w.rect(key+".leafJoint","observedCourtDoorJoint","shopCharcoal",u-.019,u+.019,.19,2.13,leaf+.009);
 // Two outer concrete cheeks and red rolled-metal face, rather than a
 // duplicate of the generic gray visor. The old navigable thresholds stay.
 w.box(key+".visor","observedRedEntranceCanopy","russet",u,2.46,entry.width,.172,entry.canopy);
 if(Q&&w.lod!=="far"){
  for(const [i,t] of [a+.24,b-.24].entries())
   Q(key+".cheek"+i,"observedCourtEntranceCheek","panelConcrete",
    [[t,.08,.037],[t,.08,entry.canopy-.10],[t,2.37,entry.canopy-.10],[t,2.37,.037]],i?"left":"right");
 }
 w.box(key+".sill","observedCourtEntranceLanding","stone",u,.073,entry.width-.45,.146,.93);
}
export function twoWestCourtWall(w:ReviewedWall):number|undefined{
 const i=w.edgeIndex,face=fronts[i];
 if(!face&&(i<20||i>49))return undefined;
 const finish=face??{red:5.70};
 field(w,"westCourtCreamPrecast","chalk",0,w.length,w.plinth,w.h,.026);
 field(w,"westCourtLowerBrickPaint","salmonPanel",0,w.length,w.plinth,finish.red,.043);
 if(finish.strip)field(w,"westCourtUpperRedStack","salmonPanel",finish.strip[0],finish.strip[1],finish.red-.027,finish.strip[2],.046);
 w.rect("westCourtRustBase","observedCourtPlinth","darkBrick",0,w.length,.028,.30,.047);
 w.rect("westCourtPlinth","observedCourtPlinth","salmonPanel",0,w.length,.30,w.plinth+.018,.050);
 if(w.lod!=="far"){
  for(const y of [3.39,6.17,8.93,11.67,14.20])w.rect("westCourtHorizontalSeam"+y,"observedCourtPanelJoint","sill",0,w.length,y,y+.024,.049);
  if(w.length>5)for(const u of [w.length*.37,w.length*.69])
    w.rect("westCourtVerticalSeam"+u,"observedCourtPanelJoint","sill",u-.013,u+.013,.38,14.3,.048);
 }
 let n=0;
 for(const [j,y] of floors.entries()){
  if(finish.loggia){projectGallery(w,"westCourtGallery."+j,finish.loggia,y,j);n++;}
  for(const [k,u] of (finish.rooms??[]).entries())
   n+=bank(w,{id:"westCourtRoom."+j+"."+k,centre:u,centreY:y+.15,width:1.31,height:1.24,panes:2,glass:["skyGlass","glass3","glass2","curtain"]});
 }
 for(const [id,d] of Object.entries(sadovoeTwoCourtDoors))if(i===d.edge){
  drawPassage(w,id,d);
  for(const [j,y] of [3.94,6.70,9.42,12.15].entries())
   n+=bank(w,{id:"westCourtStairLight."+j,centre:d.u,centreY:y,width:2.18,height:.62,panes:3,
    surround:"shutterBuff",glass:["glass3","smokeGlass","curtain"]});
 }
 return n;
}
/** Low roof perimeter from the same opposing western views. The original
 * wall vertices are left alone. Bisector inset feet sit IN the existing flat
 * roof, including short technical returns, with no suspended rail segments. */
export function drawTwoCourtRoofRails(d:Survey,plan:readonly XZ[],origin:XZ){
 if(d.lod==="far")return;
 const f=(i:number):XZ=>{
  const a=plan[i]!,b=plan[i+1]!,de=b[0]-a[0],dn=b[1]-a[1],l=Math.hypot(de,dn);
  return [dn/l,-de/l]; // inward for this archived clockwise ring
 };
 const near=d.lod==="near",sides=near?6:4,seat=.22,stem="kondratovo.105885168.westCourtRoofRail.";
 const inset=(i:number):XZ=>{
  const p=plan[i]!,a=f(i-1),b=f(i),ratio=Math.min(.33,seat/Math.max(.67,1+a[0]*b[0]+a[1]*b[1]));
  return [p[0]+(a[0]+b[0])*ratio-origin[0],p[1]+(a[1]+b[1])*ratio-origin[1]];
 };
 for(let i=20;i<=49;i++){
  const a=inset(i),b=inset(i+1),len=Math.hypot(b[0]-a[0],b[1]-a[1]);
  if(len<.060)continue;
  const P=(u:number,y:number):XYZ=>[a[0]+(b[0]-a[0])*u,y,a[1]+(b[1]-a[1])*u];
  const rows=near?[15.29,15.58]:[15.58];
  for(const [j,y] of rows.entries())d.rod(stem+i+".beam"+j,"observedWestRoofSafetyRail","zinc",P(0,y),P(1,y),.012,.012,sides);
  const div=Math.max(1,Math.ceil(len/(near?2.45:3.35)));
  for(let j=0;j<div;j++) d.rod(stem+i+".post"+j,"observedWestRoofSafetyPost","zinc",P(j/div,14.986),P(j/div,15.60),.018,.018,sides);
  if(i===49)d.rod(stem+i+".terminal","observedWestRoofSafetyPost","zinc",P(1,14.986),P(1,15.60),.018,.018,sides);
 }
}
