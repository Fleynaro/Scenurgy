import type {Survey,Ink,XZ,XYZ} from "../../../../../construction/observed-model";
import {roadSign} from "../../../../../signs/public-street-signs";
import type {AreaTile} from "../../../area/types";
const tileKey="15/21490/9902";
export const eightWestCrossingCells=new Set(["x0-z1","x0-z2"] as const);
export const eightWestCrossingIds=new Set(["13257790","17412876"]);
type Post={at:XZ;h:number;az:number};
type Review={id:string;cell:string;axis:readonly[XZ,XZ];bars:number;width:number;run:number;band:number;paint:"alternate"|"white";posts:readonly[Post,Post];stations:readonly string[]};
// cm-exact crosswalk axes are NOT resurveyed from potentially offset camera
// positions. Multiple independent camera registers supply visible paint and
// sign placement. These studies do not change navigation or road collisions.
export const eightWestCrossings:readonly Review[]=[
 {id:"13257790",cell:"x0-z1",axis:[[4.10,136.52],[11.44,136.20]],bars:12,width:5.89,run:3.71,band:.375,paint:"alternate",
 posts:[{at:[3.33,138.83],h:2.50,az:2.7},{at:[12.33,133.24],h:2.34,az:182.7}],
 stations:["1408410017_648986932_23_1759223872","1408410214_648983698_23_1759223867","1408410399_648980599_23_1759223863"]},
 {id:"17412876",cell:"x0-z2",axis:[[6.64,213.05],[14.61,212.74]],bars:8,width:6.42,run:3.19,band:.415,paint:"white",
 posts:[{at:[3.65,214.80],h:2.55,az:2.7},{at:[15.86,209.73],h:2.64,az:182.7}],
 stations:["1408410584_648977455_23_1759223858","1408410817_648974322_23_1759223477","1408412636_648974210_23_1759223474","1408409397_648974378_23_1759223479"]},
];
function paint(d:Survey,key:string,ink:Ink,at:(u:number,v:number)=>XYZ,x:number,z:number,w:number,h:number,kind="zebraMarking"){
 const p=(u:number,v:number)=>at(x+u*w*.5,z+v*h*.5);
 d.quad(key,kind,ink,p(-1,-1),p(1,-1),p(1,1),p(-1,1),[0,1,0]);
}
function pair(d:Survey,id:string,p:Post){
 const [x,z]=p.at,a=p.az*Math.PI/180;
 roadSign(d,id+".front","crossing",x,z,p.az,true,p.h);
 // Each of these four poles was seen carrying the green-bordered blue
 // plate from both road directions. Share a post between its two faces.
 roadSign(d,id+".reverse","crossing",x-.06*Math.sin(a),z-.06*Math.cos(a),p.az+180,false,p.h);
}
type SourceTile=Pick<AreaTile,"key"|"available"> & {readonly streets:readonly {readonly id:string;readonly kind:string}[]};
export function drawEightWestCrossings(d:Survey,tiles:readonly SourceTile[],gameCell?:string){
 let crossings=0,bands=0,postCount=0,checkerSquares=0;
 const t=tiles.find(t=>t.available&&t.key===tileKey);
 if(t)for(const e of eightWestCrossings){if(gameCell&&gameCell!==e.cell)continue;
  const feature=t.streets.find(f=>f.id===e.id&&f.kind==="crossing");if(!feature)continue;
  const a=e.axis[0],b=e.axis[1],l=Math.hypot(b[0]-a[0],b[1]-a[1]),ux=(b[0]-a[0])/l,uz=(b[1]-a[1])/l,
   cx=(a[0]+b[0])*.5,cz=(a[1]+b[1])*.5,key="nc8.westCross."+e.id;
  const at=(u:number,v:number):XYZ=>[cx+u*ux-v*uz,.048,cz+u*uz+v*ux];
  for(let i=0;i<e.bars;i++){const u=(i/(e.bars-1)-.5)*(e.width-e.band);
   const ink=e.paint==="alternate"&&i%2?"roadPaintFadedYellow":"roadPaintFadedWhite";
   // Three small rubbed-out patches in the north white bars are visible in
   // the close oblique. Limit them to the painted area; do not model holes.
   if(e.paint==="white"&&[2,4,5].includes(i)){const cut=(i%2?.11:-.09)*e.run,lo=-e.run/2,hi=e.run/2;
    paint(d,key+".bar."+i,ink,at,u,(lo+cut-.105)/2,e.band,cut-.105-lo);
    paint(d,key+".bar."+i,ink,at,u,(hi+cut+.105)/2,e.band,hi-cut-.105);
    paint(d,key+".bar."+i,ink,at,u-e.band*.36,cut,e.band*.28,.21);
   }else paint(d,key+".bar."+i,ink,at,u,0,e.band,e.run);
   bands++;
  }
  for(const [j,p] of e.posts.entries()){pair(d,key+".crossingPost."+j,p);postCount++;}
  if(e.paint==="alternate"){
   // Facing either way one sees a separate two-checker warning to the north,
   // not white paint mixed into the zebra and not a new physics speed bump.
   for(const [j,v] of [10.2,12.1].entries())for(let row=0;row<2;row++)for(let q=row;q<16;q+=2){
    paint(d,key+".checker."+j+"."+row+"."+q,"roadPaintFadedWhite",at,(q-7.5)*.360,v+(row-.5)*.30,.351,.286,"checkerRoadMark");checkerSquares++;
   }
   roadSign(d,key+".humpBoard","hump-board",16.82,146.49,182.7,true,2.38);postCount++;
  }else{
   // The yellow diamond is legible from the south approach; its back side is
   // gray from the reverse approach. Do not duplicate the front on that side.
   const x=15.91,z=201.58,k=182.7*Math.PI/180,n:XZ=[Math.sin(k),Math.cos(k)],t:XZ=[-Math.cos(k),Math.sin(k)];
   roadSign(d,key+".priority","priority",x,z,182.7,true,2.57);postCount++;
   d.box(key+".priority.lower","supplementaryTrafficPlate","blankDrum",[x,1.76,z],t,n,.66,.48,.034);
   const P=(u:number,y:number,offset=.025):XYZ=>[x+t[0]*u+n[0]*offset,y,z+t[1]*u+n[1]*offset];
   d.quad(key+".priority.leg","priorityRouteDiagram","black",P(-.18,1.54),P(-.115,1.54),P(-.115,1.86),P(-.18,1.86),[n[0],0,n[1]]);
   d.quad(key+".priority.turn","priorityRouteDiagram","black",P(-.18,1.82),P(.26,1.82),P(.26,1.88),P(-.18,1.88),[n[0],0,n[1]]);
  }
  crossings++;
 }
 return {crossings,bands,postCount,checkerSquares};
}
