import {Survey,type XYZ} from "../../../../../construction/observed-model";
import {slide,bar,y0} from "./equipment";
/** Public street photographs show an open, painted yellow play cottage with a red gable roof.
 * The hull of a closed block would wrongly erase its two large openings. */
export function drawEastFixtures(s:Survey){
 const base="nw.play.s209585",id=base+".playhouse",x=-64.15,z=-47.42;
 const P=(dx:number,y:number,dz:number):XYZ=>[x+dx,y,z+dz];
 const block=(p:string,ink:"red"|"blue"|"yellow"|"creamSlat",dx:number,y:number,dz:number,w:number,h:number,d:number)=>s.box(id+"."+p,"playhouseWoodJoinery",ink,P(dx,y,dz),[1,0],[0,1],w,h,d);
 for(const a of [-1,1])for(const b of [-1,1])block("post","blue",.81*a,.84,.60*b,.105,1.51,.105);
 for(const side of [-1,1]){
   const dz=.6*side;block("windowSill","yellow",0,.48,dz,1.62,.50,.085);block("windowHead","yellow",0,1.44,dz,1.66,.25,.085);
   if(s.lod!=="far")block("lowerWindowEdge","blue",0,.735,dz,1.65,.055,.115);
 }
 block("outerEnd","yellow",-.808,.85,0,.07,1.48,1.14);
 if(s.lod!=="far")block("openEndHeader","yellow",.808,1.42,0,.085,.24,1.14);
 for(const side of [-1,1]){
  const a=P(-1.04,1.54,side*.77),b=P(1.04,1.54,side*.77),c=P(1.04,2.08,0),d=P(-1.04,2.08,0);
  s.quad(id+".roof","paintedPlayhouseRoof","red",a,b,c,d,[0,.82,.57*side]);
  s.quad(id+".soffit","paintedRoofUnderside","red",d,c,b,a,[0,-.82,-.57*side]);
  if(s.lod!=="far"){bar(s,id+".fascia","paintedRidge","red",a,b,.038);
   for(const sign of [-1,1])bar(s,id+".gable","roofBargeboard","red",P(sign*1.04,1.54,side*.77),P(sign*1.04,2.08,0),.045);}
 }
 if(s.lod==="near")bar(s,id+".ridge","roofRidge","red",P(-1.065,2.08,0),P(1.065,2.08,0),.045);
 // The separate, low enclosure is sand, not the larger natural dirt surfacing.
 const sx=-70.17,sz=-42.81,b=base+".sandbox";
 s.box(b+".fill","loosePlaySand","courtyardPaver",[sx,.122,sz],[1,0],[0,1],2.20,.072,1.89);
 for(const sign of [-1,1]){
  s.box(b+".end","sandboxSeatBoard","yellow",[sx+sign*1.14,.224,sz],[1,0],[0,1],.13,.23,2.15);
  s.box(b+".side","sandboxSeatBoard","red",[sx,.224,sz+sign*1.01],[1,0],[0,1],2.16,.23,.13);
 }
 slide(s,base+".slide",[-75.06,-45.96],[-73.52,-46.32],1.22);
}

