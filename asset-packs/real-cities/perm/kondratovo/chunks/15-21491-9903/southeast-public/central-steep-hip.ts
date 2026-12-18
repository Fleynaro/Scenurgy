import source from "./central-steep-hip.source.json";
import {observedFrontage,windows,type VerifiedSource} from "../../../construction/observed-frontage";
import {hipPlanes,piecewiseObservedRoof} from "../../../construction/analytic-observed-roof";
import type {XZ} from "../../../../../construction/observed-model";

const fixed=source as unknown as VerifiedSource,part=fixed.parts[0]!;
const plan=part.polys[0]!.rings[0]!.map(([e,n]):XZ=>[e/100,n/100]);
// The uncut visible points around the roof peak constrain it to roughly
// 7.2–8.0 m on a nominal 2.2m camera model. The eave is approximate and
// appreciably lower. These measurements never replace the archive's 6 m.
const eave=3.50;
const roof=piecewiseObservedRoof(part,eave,hipPlanes(plan,[.9244,.3814],eave,7.61,2.82));

/** This isolated cream volume with a tall brown hip is at the edge of the
 * ordinary Centralnaya street. The dated public views confirm the upper
 * siding and one lateral window; the lower facade, usage and its screened
 * doorway are not inferred. The neighboring flower shop is a different ID. */
export const centralSteepHip=observedFrontage({...fixed,pitched:roof},{
 heading:"Кондратово • светлый дом с крутой крышей у Центральной",category:"Дома",
 description:"Белый низ, охристая обшивка верха и высокая тёмная четырёхскатная крыша. Контур и 6 м в Archive; форма и примерная высота крыши отдельно в Panorama.",
 witnesses:["1408450235_649012971_23_1759224409","1408447664_649013880_23_1759222390","1408453128_649011635_23_1759224416","1408449591_649016249_23_1759222386"],
 mainInk:"chalk",base:"baseGray",roof:"brownSlateRoof",gableInk:"chalk",
 draw(w,mode){
  if(mode==="archive")return;
  const l=w.length;
  w.wall("upperOcherSiding","horizontalSiding","mustardPanel",.01,l-.01,1.90,3.46,.047);
  w.solid("brownEaveFascia","roofFlashing","shopWalnut",l*.5,3.47,l-.023,.13,.22);
  if(w.lod!=="far")for(let i=1;i<12;i++){
   const y=1.91+.127*i;
   w.wall("horizontalBoardJoint"+i,"sidingJoint","warmBand",.025,l-.025,y,y+.016,.055);
  }
  if(w.edge===1){
   // Only the observed upper window is unoccluded in the clean view.
   const left=l*.29,right=l*.71;
   // Separate outer casing from glazing. A solid casing behind its face
   // would accidentally hide our pane and incorrectly read as dark siding.
   for(const [i,x] of [left-.065,right+.065].entries())
    w.wall("darkSashJamb"+i,"windowOuterFrame","shopWalnut",x-.065,x+.065,2.12,3.22,.084);
   w.wall("darkSashHead","windowOuterFrame","shopWalnut",left-.084,right+.084,3.10,3.22,.085);
   w.wall("darkSashBase","windowOuterFrame","shopWalnut",left-.084,right+.084,2.12,2.23,.085);
   windows(w,"brightUpperSash",l*.29,l*.71,2.23,3.10,3,"glass3","frame");
   w.solid("grayUpperSill","windowSill","stone",l*.5,2.19,2.50,.075,.17);
  }else if(w.edge===2){
   windows(w,"smallSideDaylight",l*.44,l*.68,2.26,3.02,2,"smokeGlass","frame");
  }
 }
});
