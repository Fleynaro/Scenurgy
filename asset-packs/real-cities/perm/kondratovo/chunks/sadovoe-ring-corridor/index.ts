import type {Ink,Survey,XZ,XYZ} from "../../../../construction/observed-model";
import {bush,crown} from "../../../../construction/street-plants";
import {roadSign} from "../../../../signs/public-street-signs";
import type {AreaTile,CM} from "../../area/types";
import data from "./connector.generated.json";
import east from "./east.generated.json";
import {ringEast2025} from "./east-survey";
import {drawSadovoeOutbound} from "./draw-outbound";
import {driveReturns,driveRoad,eastFootway,eastTile,ringAt,ringBushes,ringLamps,ringManhole,ringRoad,ringScuffs,ringTrees,ringWarning,westFootway,westTile} from "./survey";
const prefix="sadovoe.link.";
const yRoad=.025;
const yWalk=.052;
const yGreen=.004;
const cellAt=([e,n]:XZ)=>"x"+Math.floor(e/96)+"-z"+Math.floor(n/96);
const metres=(xy:readonly number[],y:number):XYZ=>{
 const [e,n]=xy;if(e===undefined||n===undefined)throw Error("Missing compiled ENU coordinate");
 return [e/1000,y,n/1000];
};
function gpoly(rings:readonly (readonly CM[])[],p:XZ){
 const x=p[0]*100,y=p[1]*100;let ok=false;
 for(const ring of rings)for(let a=ring.at(-1),i=0;i<ring.length;i++){
  const b=ring[i]!;if(a&&(a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])ok=!ok;a=b;
 }
 return ok;
}
function patch(d:Survey,id:string,kind:string,ink:Ink,y:number,triangles:readonly (readonly (readonly number[])[])[]){
 for(const [a,b,c] of triangles){
  if(!a||!b||!c)throw Error("Incomplete reviewed street triangle");
  d.tri(prefix+id,kind,ink,metres(a,y),metres(b,y),metres(c,y),[0,1,0]);
 }
}
const mid=([e,n]:XZ,[x,y]:XZ):XZ=>[(e+x)/2,(n+y)/2];
function beam(d:Survey,id:string,a:XZ,b:XZ,w:number,h:number){
 const e=b[0]-a[0],n=b[1]-a[1],l=Math.hypot(e,n);
 if(l<.033)return;
 const t:XZ=[e/l,n/l],v:XZ=[-n/l,e/l],p=mid(a,b);
 // One supported curb body per small facet. A near mortar groove is a
 // thin top inlay, not another solid from the ground to the curb top.
 // This keeps the photographed joints without hundreds of hidden faces.
 d.box(prefix+id+".body","publicCurb","sill",[p[0],yRoad+h*.5,p[1]],t,v,l,h,w);
 if(d.lod==="near"){
  const joints=Math.max(1,Math.round(l/.72)),y=yRoad+h+.0009;
  for(let i=1;i<joints;i++){
   const u=i/joints-.5;
   const P=(a:number,b:number):XYZ=>[p[0]+u*e+t[0]*a+v[0]*b,y,p[1]+u*n+t[1]*a+v[1]*b];
   d.quad(prefix+id+".joint."+i,"curbJoint","seamConcrete",P(-.004,-w*.48),P(.004,-w*.48),P(.004,w*.48),P(-.004,w*.48),[0,1,0]);
  }
 }
}
/** Procedural crowns follow photographed silhouette classes. Only stems anchor
 * to mapped ground; branches remain appearance, with low canopy kept above
 * the pedestrian strip where the crown is visibly overhanging. */
function streetTree(d:Survey,s:(typeof ringTrees)[number]){
 const [e,n]=s.center,[le,ln]=s.lean,key=prefix+"tree."+s.id,m=s.height-s.firstLeaf;
 const P=(x:number,h:number,z:number):XYZ=>[e+x,yGreen+h,n+z];
 const stems=s.form==="round"?3:1;
 for(let j=0;j<stems;j++){
  const u=(j-1)*.13,f=.70+.10*j;
  d.rod(key+".trunk."+j,"treeTrunk","bark",P(u,0,-u),P(le+(j-1)*.73,s.firstLeaf+.49*m*f,ln+u*.78),s.height*(stems===1?.019:.012),s.height*.007,7);
 }
 const count=d.lod==="near"?(s.form==="light"?5:6):d.lod==="mid"?5:4;
 for(let i=0;i<count;i++){
  const a=i*2.399963+s.eRadius*.715,t=i/(count-1),span=s.form==="light"?.55:.55+.07*Math.sin(a*2),
   x=Math.cos(a)*s.eRadius*span*(1-.31*t),z=Math.sin(a)*s.nRadius*span*(1-.34*t),
   y=s.firstLeaf+m*(.38+.31*t+.035*Math.sin(i*1.57)),ry=y-s.firstLeaf;
  const ink:Ink=s.form==="autumn"&&i%3!==0?"vergeAutumnLeaf":i%3===1?"leaf2":i%3===2?"leaf":"leaf3";
  if(d.lod!=="far")d.rod(key+".limb."+i,"treeLimb","bark",P(le*.22,s.firstLeaf*.84,ln*.3),P(le+x,y,ln+z),s.height*.008,s.height*.0029,5);
  const lobe=Math.min(ry*(.53+.1*Math.cos(a)),(s.height-y-.034)/1.035);
  crown(d,key+".outer."+i,ink,P(le+x,y,ln+z),s.eRadius*(.43+.075*Math.sin(a)),lobe,s.nRadius*.47,3+i*7);
 }
 crown(d,key+".high",s.form==="autumn"?"vergeAutumnLeaf":"leaf2",P(le,s.firstLeaf+m*.75,ln-.12),s.eRadius*.56,m*.25,s.nRadius*.52,51);
}
/** Same ordinary single-arm concrete light family, with each confirmed
 * location and period height stored in the corridor survey. No wires or
 * active control/network equipment are inferred from the pictures. */
function streetMast(d:Survey,s:(typeof ringLamps)[number]){
 const x=s.center[0],z=s.center[1],h=s.height,key=prefix+"lamp."+s.id;
 const P=(dy:number,dn=0):XYZ=>[x,yGreen+dy,z+dn];
 d.box(key+".foot","poleFoot","seamConcrete",P(.153),[1,0],[0,1],.235,.306,.221);
 d.rod(key+".mast","lampMast","panelConcrete",P(.097),P(h-.37),.108,.061,6);
 d.rod(key+".arm","lampArm","zinc",P(h-.41),P(h-.06,s.arm*.76),.041,.028,6);
 d.rod(key+".shade","lampShade","baseGray",P(h-.09,s.arm*.56),P(h,s.arm),.081,.065,6);
 if(d.lod!=="far")d.rod(key+".lens","lampOptic","white",P(h-.125,s.arm*.68),P(h-.068,s.arm*.93),.055,.043,5);
}
/** Smooth irregular dark resurfacing streaks. These are non-semantic scuff
 * layers from one archived date, not road-axis paint. No actual rut or hole
 * is invented from dark pixels, and narrow decoration drops out at Far. */
function scuffs(d:Survey,owns:(p:XZ)=>boolean){
 let panels=0;
 for(const [index,rows] of ringScuffs.entries()){
  if(d.lod==="far"&&(index===1||index>3))continue;
  for(let j=1;j<rows.length;j++){
   const a=rows[j-1]!,b=rows[j]!,c=(row:readonly[number,number,number],side:number):XYZ=>{
    const [e,n]=ringAt(row[0],row[1]+row[2]*side);return [e,yRoad+.0074,n];
   };
   if(!owns(ringAt((a[0]+b[0])/2,(a[1]+b[1])/2)))continue;
   // No dense dark polygon over a full traffic lane: the dated surface
   // has isolated grain changes. Use the same tarmac pigment on open edges.
   const k=prefix+"asphaltWear."+index+"."+j,
    pigment=index%2===0&&j%3!==0?"roadWearDry":"roadWingTarmac";
   d.quad(k,"asphaltWear",pigment,c(a,1),c(b,1),c(b,-1),c(a,-1),[0,1,0]);panels++;
  }
 }
 return panels;
}
function serviceCover(d:Survey,{e,n,radius}:Readonly<{e:number;n:number;radius:number}>=ringManhole,k=prefix+"observedCover"){
 const p=(y:number):XYZ=>[e,y,n];
 const sides=d.lod==="near"?22:d.lod==="mid"?14:10;
 d.rod(k+".rim","coverRim","seamConcrete",p(.022),p(.033),radius,radius,sides);
 d.rod(k+".cap","serviceCover","black",p(.027),p(.038),radius*.88,radius*.88,sides);
 if(d.lod==="near")for(let i=-2;i<=2;i++){
  const e0=e+i*.071,n0=Math.sqrt(Math.max(0,(radius*.77)**2-(i*.071)**2))*.88;
  d.box(k+".groove"+(i+2),"coverGrip","baseGray",[e0,.040,n],[0,1],[1,0],n0*2,.004,.009);
 }
}
/** Reuse the dated material and the original ENU road edge on both sides of
 * the earlier seam. The new turn is bounded by clipped ground support, not
 * road-navigation or a second countryside extension. */
function drawEastJoin(d:Survey,tiles:readonly AreaTile[],cell?:string){
 const fact={ringEastFanM2:0,ringEastRampM2:0,ringEastCurbs:0,ringEastBushes:0,ringEastBoards:0,ringEastCovers:0};
 if(cell&&cell!==east.cell)return fact;
 const t=tiles.find(t=>t.available&&t.key===eastTile);
 if(!t)return fact;
 const has=(id:string,kind:string)=>t.streets.some(s=>s.id===id&&s.kind===kind);
 if(!has(ringEast2025.street,"road"))return fact;
 const grounded=(id:string,p:XZ)=>t.streets.some(s=>s.id===id&&s.kind==="green"&&s.polys?.some(q=>gpoly(q.rings,p)));
 const run=(id:string,p:readonly XZ[])=>{
  for(let i=1;i<p.length;i++){
   beam(d,"east."+id+"."+i,p[i-1]!,p[i]!,.136,.083);fact.ringEastCurbs++;
  }
 };
 // Exactly matching the endpoint, section dimensions and elevations of
 // the E297.15 curb on the existing strip. Nodes near the true junction
 // preserve its branching physical geometry. Don't bridge the driveway.
 const from=297.15,south=318.45;
 for(const [id,to,off] of [["north",333.13,3.255],["south",south,-3.249]] as const){
  const x=[from,...Array.from({length:Math.ceil((to-from)/2.75)-1},(_,i)=>from+(i+1)*2.75),to,311.26,
    ...(to>324.91?[324.91]:[])].sort((a,b)=>a-b);
  run(id,x.map(e=>ringAt(e,off)));
 }
 if(has(ringEast2025.drive,"road")){
  patch(d,"east.turn","road","roadWingTarmac",yRoad,east.driveFan.triangles);fact.ringEastFanM2=east.driveFan.areaM2;
  run("turnReturn",[ringAt(south,-3.249),...ringEast2025.returnCurb]);
  if(has("3873341","green"))run("island",ringEast2025.islandCurb);
 }
 for(const lip of east.lips)if(has(lip.path,"walk")){
  const [e,n]=lip.top,[q,s]=lip.direction;
  if(e===undefined||n===undefined||q===undefined||s===undefined)throw Error("Incomplete photographed approach");
  const l=Math.hypot(q-e,s-n),out=(pt:readonly number[])=>{
   const [x,z]=pt;if(x===undefined||z===undefined)throw Error("Incomplete ramp vertex");
   return ((e-x/1000)*(q-e)+(n-z/1000)*(s-n))/l;
  };
  const runway=Math.max(.06,...lip.triangles.flat().map(out));
  const point=(pt:readonly number[])=>metres(pt,yWalk-(yWalk-yRoad)*Math.max(0,Math.min(1,out(pt)/runway)));
  for(const [a,b,c] of lip.triangles)if(a&&b&&c)
   d.tri(prefix+"east.lip."+lip.path,"walk","footwayLinkPaving",point(a),point(b),point(c),[0,1,0]);
  fact.ringEastRampM2+=lip.areaM2;
 }
 const w=ringEast2025.warning;
 if(grounded(w.green,w.position)){
  roadSign(d,prefix+"east.warning.children","children-warning",...w.position,w.yaw,true,w.childrenY);
  roadSign(d,prefix+"east.warning.hump","hump-board",...w.position,w.yaw,false,w.humpY);
  fact.ringEastBoards=2;
 }
 serviceCover(d,ringEast2025.cover,prefix+"east.observedCover");fact.ringEastCovers=1;
 for(const z of ringEast2025.bushes)if(grounded(z.green,z.center)){
  const [e,n]=z.center;bush(d,prefix+"east.islandBush."+z.id,e,n,z.size,true);fact.ringEastBushes++;
 }
 return fact;
}
/** Render the date-matched ordinary public corridor in full or the actual two
 * gameplay cells. All additions require existing geographic ground records.
 * @param d Requested geometric LOD batch.
 * @param tiles Real source data or its already-clipped game payload.
 * @param cell Optional owner selector; each physical feature draws once.
 * @returns New ground/fixture facts, not surveyed sign obligations.
 */
export function drawSadovoeRingCorridor(d:Survey,tiles:readonly AreaTile[],cell?:string){
 const get=(id:string,tile?:string)=>tiles.filter(t=>t.available&&(!tile||t.key===tile)).flatMap(t=>t.streets.filter(f=>f.id===id)),
  owns=(p:XZ)=>!cell||cell===cellAt(p),green=(i:string,t:string,p:XZ)=>
    get(i,t).some(f=>f.kind==="green"&&f.polys?.some(g=>gpoly(g.rings,p)));
 let walk=0,corner=0,join=0,curb=0,tree=0,shrubs=0,lamps=0,boards=0,wear=0,covers=0;
 const base=get(ringRoad).some(f=>f.kind==="road");
 if(base&&(!cell||cell===data.cell)&&get(ringRoad,westTile).length&&get(ringRoad,eastTile).length){
  patch(d,"sourceJoin","road","roadWingTarmac",yRoad,data.sourceJoin.triangles);join=data.sourceJoin.areaM2;
  if(get(westFootway,westTile).length&&get(eastFootway,eastTile).length){
   patch(d,"sidewalkLink","walk","footwayLinkPaving",yWalk,data.foot.triangles);walk=data.foot.areaM2;
  }
  if(get(driveRoad,westTile).length){
   patch(d,"driveFan","road","roadWingTarmac",yRoad,data.corner.triangles);corner=data.corner.areaM2;
   for(const [i,points] of driveReturns.entries())for(let j=1;j<points.length;j++){
    beam(d,"driveReturn."+i+"."+j,points[j-1]!,points[j]!,.131,.079);curb++;
   }
  }
 }
 if(base){
  for(const [id,start,end,offset] of [["north",230.32,297.15,3.255],
   ["southBefore",228.35,235.68,-3.249],["southAfter",247.11,297.15,-3.249]] as const){
   // At the archive boundary the additional curb follows the unchanged
   // underlying point rather than restarting its architectural rhythm.
   const cuts=[start,...Array.from({length:Math.ceil((end-start)/2.75)-1},(_,i)=>start+2.75*(i+1)),end];
   for(let i=1;i<cuts.length;i++){
    const a=ringAt(cuts[i-1]!,offset),b=ringAt(cuts[i]!,offset);
    if(!owns(mid(a,b)))continue;
    beam(d,id+".curb."+i,a,b,.136,.083);curb++;
   }
  }
  wear=scuffs(d,owns);
  if(owns([ringManhole.e,ringManhole.n])&&get(ringRoad,eastTile).length){serviceCover(d);covers=1;}
 }
 const w=ringWarning;
 if(owns(w.position)&&green(w.green,w.tile,w.position)){
  const [e,n]=w.position;
  roadSign(d,prefix+"warning.children","children-warning",e,n,w.yaw,true,w.childrenY);
  roadSign(d,prefix+"warning.hump","hump-board",e,n,w.yaw,false,w.humpY);boards=2;
 }
 for(const t of ringTrees)if(owns(t.center)&&green(t.green,eastTile,t.center)){streetTree(d,t);tree++;}
 for(const s of ringBushes)if(owns(s.center)&&green(s.green,s.tile,s.center)){bush(d,prefix+"bush."+s.id,s.center[0],s.center[1],s.size,true);shrubs++;}
 for(const l of ringLamps)if(owns(l.center)&&green(l.green,eastTile,l.center)){streetMast(d,l);lamps++;}
 return {...drawEastJoin(d,tiles,cell),...drawSadovoeOutbound(d,tiles,cell),ringFootwayM2:walk,ringFanM2:corner,ringArchiveJoinM2:join,ringCurbRuns:curb,ringTrees:tree,ringBushes:shrubs,ringLamps:lamps,ringBoards:boards,ringWearSpans:wear,ringServiceCovers:covers};
}
