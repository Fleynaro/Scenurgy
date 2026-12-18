import {Survey,type XZ,type XYZ} from "../../../../../construction/observed-model";

// The two closest photographed poles were matched when looking both forwards and backwards.
// Bearings reproduce plan approximately; actual camera elevations, fixtures and pole heights are not surveyed.
const pole=[
 {x:734.94,z:-617.37,photo:["1408483396_649057263_23_1759225109","1408484690_649060216_23_1759225114"],evidence:"two-bearings-approximate"},
 {x:745.22,z:-642.38,photo:["1408484690_649060216_23_1759225114","1408485979_649063067_23_1759225118"],evidence:"two-bearings-approximate"},
] as const;
// The two 1904 views agree on a pale masonry boundary and wrought vehicle gate. Only
// one view exposes both columns. This is a local sightline estimate (not a surveyed gate).
const gate={x:752.20,z:-619.75,width:4.04,photo:["1408483396_649057263_23_1759225109","1408484690_649060216_23_1759225114"],evidence:"photo-visible-approximate-position"} as const;
export const lowerSlobodskayaStreetSource={pole,gate};
export const lowerSlobodskayaStreetCells=["x7-z-7"] as const;
export const lowerSlobodskayaStreetBounds:Readonly<Record<string,readonly number[]>>={"x7-z-7":[733,-644,757,-615]};
const NS="lowerSlobodskayaStreet", h=.014;
const along:XZ=[.385,-.922],across:XZ=[-.922,-.385];

export function drawLowerSlobodskayaStreet(s:Survey,activeGameCell?:string,overview=false){
 if(overview||activeGameCell&&activeGameCell!==lowerSlobodskayaStreetCells[0])return {lamps:0,gates:0,verges:0};
 const offset=(o:{x:number;z:number},u:number,y:number,n=0):XYZ=>[o.x+along[0]*u+across[0]*n,y,o.z+along[1]*u+across[1]*n];
 // The two registered fixtures delimit the grass section; author an interior strip, not another road/fence axis.
 const e=(o:{x:number;z:number},n:number)=>offset(o,0,h,n);
 s.quad(NS+".verge","observedGrassVerge","roadsideTurf",e(pole[0],-.39),e(pole[1],-.39),e(pole[1],1.22),e(pole[0],1.22),[0,1,0]);
 for(const [i,p] of pole.entries()){
  const id=NS+".light"+i;
  s.rod(id+".pole","observedConcreteLightMast","panelConcrete",offset(p,0,h),offset(p,0,7.79),.155,.076);
  s.rod(id+".arm","observedCurvedRoadLight","zinc",offset(p,0,7.39),offset(p,0,7.71,-.18),.034,.032);
  s.rod(id+".arm","observedCurvedRoadLight","zinc",offset(p,0,7.71,-.18),offset(p,0,8.15,-.94),.032,.024);
  s.rod(id+".arm","observedCurvedRoadLight","zinc",offset(p,0,8.15,-.94),offset(p,0,8.14,-1.21),.024,.020);
  s.box(id+".housing","observedStreetLampFixture","black",offset(p,0,8.13,-1.28),along,across,.168,.132,.49);
  if(s.lod!=="far"){
   s.box(id+".underside","observedNeutralLampGlazing","sill",offset(p,0,8.05,-1.29),along,across,.114,.019,.32);
   for(let j=0;j<3;j++)s.box(id+".crossArm","observedPowerCrossArm","black",offset(p,0,7.30-j*.31),along,across,.4,.041,.045);
  }

 }
 const postWidth=.43,half=gate.width/2,id=NS+".gate";
 for(const side of [-1,1]){
  const fenceLength=4.2,center=side*(half+(postWidth+fenceLength)/2);
  s.box(id+".brickFence","visibleMasonryBoundary","honey",offset(gate,center,.91),along,across,fenceLength,1.81,.24);
  s.box(id+".fenceTrim","visibleFenceCap","stone",offset(gate,center,1.85),along,across,fenceLength,.084,.29);
  const cx=side*(half+postWidth*.5);
  s.box(id+".brickPier","visibleGatePier","goldBrick",offset(gate,cx,1.03),along,across,postWidth,2.06,postWidth);
  s.box(id+".pierCap","visibleGatePierCap","agedBrownRibbedMetal",offset(gate,cx,2.083),along,across,postWidth+.071,.082,postWidth+.07);
 }
 const lower=.31,span=gate.width-.11;
 s.box(id+".bottomRail","observedWroughtGateRail","black",offset(gate,0,lower),along,across,span,.056,.053);
 const count=s.lod==="near"?29:s.lod==="mid"?16:9;
 const top=(t:number)=>1.4+.30*Math.sin(Math.PI*(t%0.5)/.5);
 for(let j=0;j<count;j++){
  const t=(j+.5)/count,u=(t-.5)*span,y=top(t);
  s.rod(id+".picket","observedWroughtGatePicket","black",offset(gate,u,lower),offset(gate,u,y),.017,.017,4);
 }
 for(const side of [0,1])for(let i=0;i<8;i++){
  const a=side*.5+i/16,b=side*.5+(i+1)/16;
  s.rod(id+".topRail","observedWroughtGateRail","black",offset(gate,(a-.5)*span,top(a)),offset(gate,(b-.5)*span,top(b)),.024,.024,4);
 }
 return {lamps:2,gates:1,verges:1};
}
