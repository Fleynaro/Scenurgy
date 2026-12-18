import source from "./twenty-hip.source.json";
import {observedFrontage,windows,type VerifiedSource} from "../../../construction/observed-frontage";
import {hipPlanes,piecewiseObservedRoof,type Plane} from "../../../construction/analytic-observed-roof";
import type {XZ} from "../../../../../construction/observed-model";

const fixed=source as unknown as VerifiedSource,part=fixed.parts[0]!;
const outline=part.polys[0]!.rings[0]!.map(([e,n]):XZ=>[e/100,n/100]);
const axis:XZ=[0,1],step=-12.65;
// The approximate height range (13–16 m ridge) includes the depth spread
// from two in-archive cameras. It is not a datum or a missing map value.
// The photographed south extension stays low; do not extrude the entire
// underlying L-shaped plan to the height of the northern brick body.
const steepMain=hipPlanes(outline,[.9977,-.0678],8.65,13.85,5.50,0,{axis,offsetM:step});
const lowCoveredWing:Plane=[0,.075,6.13];
const pitched=piecewiseObservedRoof(part,4.02,{axis,offsetM:step,upper:steepMain,lower:[lowCoveredWing]});

/** Archive home №20 remains a known footprint and unknown height. The
 * high hip, low glazed wing and brick face apply only to photo mode. */
export const houseWestTwentyHipped=observedFrontage({...fixed,pitched},{
 heading:"Кондратово • дом №20 с высокой вальмой",category:"Дома",
 description:"Кирпичный дом с большой серебристой вальмовой крышей и отдельной низкой застеклённой полосой. Высота только по фотографиям: в архиве есть контур, высотной отметки нет.",
 witnesses:["1408387463_648996364_23_1691910168","1408387254_648999710_23_1691910177","1408387129_649001653_23_1691910184","1408385983_649003034_23_1759223544"],
 mainInk:"russet",base:"stone",roof:"fadedZincRoof",gableInk:"rust",
 draw(w,mode){
  if(mode==="archive")return;
  const l=w.length;
  if(w.edge===1||w.edge===0){
   // Limit upper daylight openings to the photographed high body. The
   // known low wing's outline extends south under this wall line.
   for(const [i,p] of [.15,.40,.65,.86].entries()){
    const u=l*p;
    windows(w,"upperBrickSash"+i,u-.50,u+.50,6.65,7.85,2,"glass3","frame");
    windows(w,"lowerBrickSash"+i,u-.46,u+.46,3.00,4.10,2,"smokeGlass","frame");
   }
   w.wall("masonryBelt","brickCourse","warmBand",.07,l-.07,5.98,6.08,.044);
  }else if(w.edge===5||w.edge===10||w.edge===11){
   const n=Math.max(2,Math.floor(l/1.55));
   windows(w,"wingRibbon",.17,l-.17,3.36,4.52,n,"glass2","shopWalnut");
   if(w.lod!=="far")w.solid("lowWingDrip","shallowRoofFlashing","fadedZincRoof",l*.5,4.64,l-.07,.11,.27);
  }else if(w.edge===8){
   windows(w,"smallPavilionGlazing",.44,l-.43,1.30,2.37,2,"smokeGlass","frame");
  }
 }
});
