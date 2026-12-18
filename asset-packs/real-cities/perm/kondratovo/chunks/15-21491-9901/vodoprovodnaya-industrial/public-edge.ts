import type {Survey,XYZ,XZ} from "../../../../../construction/observed-model";

/** A measured gap between adjacent renderers of the SAME mapped sidewalk.
 * The 4 cm archive cut discrepancy is not a new route. Widths match the
 * two renderers at their respective ends; the 5 mm Y change is visual only. */
export const industrialSidewalkSeam={
 id:"1681789",southTile:"15/21491/9902",northTile:"15/21491/9901",northIndex:195,
 stations:[[688.855,588.416],[688.8550769155294,588.4552497554331],[699.112,598.830]],
 widthsM:[1.55,1.6],cell:"x7-z6",
} as const;
/** The front side of the opaque industrial boundary only. Archive #435 is
 * a slim MultiPolygon: take its original outer vertex and midpoint between
 * opposite vertices at the bend. Do not join around unseen gates or yards. */
export const industrialFenceEdge={
 tile:"15/21491/9901",layer:"fence_a",index:435,
 vectorSha256:"85596d4e58254913342159fe3fd785baef5ad4f1691f2000baddfef1b56215af",
 endFlanks:[[741.67875,684.03033],[741.36133,684.34763]],begin:[677.90052,620.50719],
 styleEvidence:["1408482471_648932873_23_1758789029","1408486879_648928325_23_1758789022"],
 approxHeightM:1.55,cell:"x7-z6",
} as const;
function strip(a:XZ,b:XZ){
 const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
 const u:XZ=[(b[0]-a[0])/length,(b[1]-a[1])/length],n:XZ=[-u[1],u[0]];
 return {length,u,n};
}
const [sa,,sb]=industrialSidewalkSeam.stations,s=strip(sa,sb);
const fenceStart=industrialFenceEdge.begin,[f0,f1]=industrialFenceEdge.endFlanks;
const fenceEnd:XZ=[(f0[0]+f1[0])*.5,(f0[1]+f1[1])*.5];
const f=strip(fenceStart,fenceEnd);
export const industrialFenceLength=f.length;
export const industrialSidewalkLength=s.length;
export const industrialFrontEdgeBounds={
 "x7-z6":[fenceStart[0]-.21,sa[1]-.65,fenceEnd[0]+.21,fenceEnd[1]+.21],
} as const;
export function drawIndustrialFrontEdge(survey:Survey,cell?:string){
 if(cell!==undefined&&cell!==industrialFenceEdge.cell)return;
 const walkPt=(p:XZ,u:number,y:number,n:number):XYZ=>[p[0]+s.u[0]*u+s.n[0]*n,y,p[1]+s.u[1]*u+s.n[1]*n];
 // The source seam join approaches the next part almost collinearly. Two
 // short overlaps of 2 cm bridge cut rounding; never redraw a long segment.
 const [w0,w1]=industrialSidewalkSeam.widthsM;
 survey.quad("kondratovo.vodoprovodnaya-industrial.walk-seam.1681789","sourceFootway","seamConcrete",
  walkPt(sa,-.02,.047,-w0*.5),walkPt(sb,.02,.052,-w1*.5),
  walkPt(sb,.02,.052,w1*.5),walkPt(sa,-.02,.047,w0*.5),[0,1,0]);
 const h=industrialFenceEdge.approxHeightM;
 const at=(d:number,y:number):XYZ=>[fenceStart[0]+f.u[0]*d,y,fenceStart[1]+f.u[1]*d];
 const suffix="kondratovo.vodoprovodnaya-industrial.fence435";
 if(survey.lod==="far"){
  survey.box(suffix+".low","archivedFence","panelConcrete",at(f.length/2,h/2),f.u,f.n,f.length,h,.14);
  return;
 }
 const intervals=Math.round(f.length/3.15),bay=f.length/intervals;
 for(let i=0;i<intervals;i++){
  const center=(i+.5)*bay;
  survey.box(suffix+".section","archivedFence",i%7===4?"stone":"panelConcrete",at(center,h/2),f.u,f.n,bay-.11,h,.135);
  if(survey.lod==="near")
   survey.box(suffix+".coping","fenceCap","seamConcrete",at(center,h-.025),f.u,f.n,bay-.11,.07,.155);
 }
 for(let i=0;i<=intervals;i++)
  survey.box(suffix+".spine","concreteFencePost","stone",at(i*bay,h*.5+.035),f.u,f.n,.15,h+.07,.175);
}