import {Survey,type Ink,type XZ,type XYZ} from "../../../../../construction/observed-model";

// Private-boundary treatments inferred relative to the photographed lower roofs.
// This short slice does not assert a surveyed fence, driveway or property layout.
const rows=[
 {id:"westCanopyScreen",a:[748.92,-650.15] as XZ,b:[751.46,-656.82] as XZ,ink:"agedBrownRibbedMetal" as Ink,photos:["1408484690_649060216_23_1759225114","1408485979_649063067_23_1759225118"],basis:"relative-to-visible-carport"},
 {id:"eastPavilionFence",a:[769.21,-665.06] as XZ,b:[766.04,-657.12] as XZ,ink:"warmBrick" as Ink,photos:["1408485979_649063067_23_1759225118","1408487154_649065840_23_1759225123"],basis:"relative-to-visible-pavilion"},
];
export const slobodyNikolskayaPerimeterSource=rows;
export const slobodyNikolskayaPerimeterCells=["x7-z-7"] as const;
export const slobodyNikolskayaPerimeterBounds:Readonly<Record<string,readonly number[]>>={"x7-z-7":[748.5,-665.7,769.6,-649.9]};
export function drawSlobodyNikolskayaPerimeter(s:Survey,activeGameCell?:string,overview=false){
 if(overview||activeGameCell&&activeGameCell!==slobodyNikolskayaPerimeterCells[0])return {fences:0,verges:0};
 const H=.010;
 for(const row of rows){
  const {a,b,ink,id}=row,l=Math.hypot(b[0]-a[0],b[1]-a[1]),du:XZ=[(b[0]-a[0])/l,(b[1]-a[1])/l],dn:XZ=[-du[1],du[0]],tag=`slobodyNikolskayaPerimeter.${id}`;
  const p=(u:number,y:number,d=0):XYZ=>[a[0]+u*du[0]+d*dn[0],y,a[1]+u*du[1]+d*dn[1]];
  const solid=id==="eastPavilionFence";
  const height=solid?1.46:1.55,th=solid?.23:.07;
  s.box(tag,solid?"observedBrickBoundary":"observedMetalScreen",ink,p(l*.5,H+height/2),du,dn,l,height,th);
  for(const t of [.04,.50,.96]){
   s.box(tag+".approxPiers","photographicFencePier","honey",p(l*t,H+(height+.24)/2),du,dn,.40,height+.24,.40);
   if(s.lod!=="far")s.box(tag+".approxPiersCap","photographicFenceCap","agedBrownRibbedMetal",p(l*t,H+height+.27),du,dn,.49,.068,.49);
  }
  if(solid){
   s.box(tag+".coping","observedBrickCoping","stone",p(l*.5,H+height+.011),du,dn,l,.085,.31);
   s.quad(tag+".verge","photoVisibleGrassMargin","roadsideTurf",p(0,.018,.13),p(l,.018,.13),p(l,.018,1.56),p(0,.018,1.56),[0,1,0]);
  }
 }
 return {fences:2,verges:1};
}
