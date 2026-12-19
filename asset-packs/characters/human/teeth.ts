import type {Draft,V} from "@scenurgy/asset-sdk/skinned-mesh";
import {expressions} from "@scenurgy/characters-deprecated-pack/kit";
import type {Portrait} from "./facial";

/** @param draft - Current rig. @param f - Measured mouth and facial actions.
 * Both arches use the actual deformed lip centre and lie behind its seam;
 * tusks and lower teeth must agree on their jaw parent and direction.
 * These tiny inner surfaces are host additions, not a changed CC0 skin.
 */
export function dental(draft:Draft,f:Portrait){
 const {lips:[x,y,z],scale}=f.shape;
 const mm=scale/100;
 for(const side of [1,-1] as const){
   const label=side>0?"upper":"lower";
   const center:V=[x,y+side*5*mm,z-12*mm];
   draft.part("mouth."+label+".teeth","teeth","mouth",center,"enamel",2,(mesh,level)=>{
     mesh.grid(([24,12,6] as const)[level],2,(u,v)=>{
       const t=2*u-1;
       const groove=0.5+0.5*Math.cos(16*Math.PI*u);
       const dx=t*f.lips*0.97;
       const dy=side*(0.7+v*9+t*t+groove*0.45);
       const dz=-12-13*t*t-0.8*groove-v;
       const delta=expressions(f,[dx,f.mouth+dy,90+dz],dx,{jaw:side<0?1:0});
       return mesh.vertex([x+dx*mm,y+dy*mm,z+dz*mm],"head",delta);
     },false,side<0);
   });
 }
}
