import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import type {WestKamskayaShape} from "./index";
import {sheetShell} from "./quadrilateral-shell";

/** Row 763 shares the archive's building group, not the photographed green
 * roof. Back-projection from 2615 and 2612 identifies the lower brick body. */
export function drawNorthernBrickBody(s:Survey,g:WestKamskayaShape,o:XZ,k:string){
 const [a,b]=g.walls;
 if(!a||!b||g.walls.length!==4||g.tops.length!==2||a[2]!==-285.099||b[2]!==-295.571)return false;
 const n:XZ=[-.618,.786];
 sheetShell(s,g,o,k,"russet","fadedZincRoof",(x,z)=>2.21+.027*((x+295.571)*-n[0]+(z-1157.958)*-n[1]));
 if(s.lod!=="far"){
  const [,,x,z,X,Z]=a as [number,number,number,number,number,number],len=Math.hypot(X-x,Z-z),u:XZ=[(X-x)/len,(Z-z)/len];
  const pos=(f:number,h:number,d:number):XYZ=>[x+u[0]*f*len+n[0]*d-o[0],h,z+u[1]*f*len+n[1]*d-o[1]];
  // Two short, high slots survive the neighboring fence's occlusion. Do not
  // fill in a doorway lower down or repeat these on the other faces.
  for(const [i,t] of [.65,.88].entries()){
   s.box(k+".rim"+i,"observedWorkshopSlotTrim","deepBrick",pos(t,1.52,.012),u,n,.87,.38,.033);
   s.box(k+".slot"+i,"observedWorkshopSlot","glass2",pos(t,1.52,.034),u,n,.73,.265,.022);
  }
 }
 return true;
}
