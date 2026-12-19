import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import type {WestKamskayaShape} from "./index";
import {sheetShell} from "./quadrilateral-shell";
export const annexId="3904269000";
/** Opposite street rays (2608/2612) resolve two oxide doors along the southwest
 * long face. These are not doors on the neighboring strip-window facade. */
export function drawBrickAnnex(s:Survey,g:WestKamskayaShape,o:XZ){
 const a=g.walls[3],k="kondratovo.west-kamskaya.observed.b"+annexId;
 if(!a||g.walls.length!==4||g.tops.length!==2||g.plans.length||Math.abs((g.walls[0]?.[2]??0)+273.044)>.004||g.tops.some(t=>t[0]!==3))return false;
 sheetShell(s,g,o,k,"russet","weatheredAnthraciteRoof",()=>3.02);
 if(s.lod!=="far"){
  const [,,x,z,X,Z]=a as [number,number,number,number,number,number],len=Math.hypot(X-x,Z-z),u:XZ=[(X-x)/len,(Z-z)/len],n:XZ=[u[1],-u[0]];
  for(const [i,f] of [.36,.75].entries()){
   const pos=(h:number,d:number):XYZ=>[x+u[0]*f*len+n[0]*d-o[0],h,z+u[1]*f*len+n[1]*d-o[1]];
   s.box(k+".door"+i,"observedOxideMetalDoor","kamskayaOxideDoor",pos(1.09,.025),u,n,2.25,2.16,.045);
  }
 }
 return true;
}
