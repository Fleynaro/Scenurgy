import type {Survey,XZ,XYZ,Ink} from "../../../../../construction/observed-model";

/** Average the paired flanks of the original source polygon before cap taper.
 * This is the visible closed end of the published road, not a lane extension. */
const A=[499.216394,54.145759] as const;
const B=[513.49964,55.099792] as const;
const span=Math.hypot(B[0]-A[0],B[1]-A[1]);
const u:XZ=[(B[0]-A[0])/span,(B[1]-A[1])/span],n:XZ=[-u[1],u[0]];
export const slobodskayaTerminusWall={
 sourceTile:"15/21491/9902",archiveIndex:650,street:"16017385",ownerCell:"x5-z0",
 endpoints:[A,B],lengthM:span,profileDepthM:.3174,
 observations:["1408459976_648988852_23_1759224881","1408459296_648985820_23_1759224874"],
 /* Ratios and finishes are a visual reading of the north-facing panel pattern,
  * not measurements of hardware or a declaration of public access. */
 panels:[
  {from:0,to:.208,height:1.88,ink:"panelConcrete"},
  {from:.208,to:.367,height:1.90,ink:"stone"},
  {from:.367,to:.444,height:1.82,ink:"pale"},
  {from:.444,to:.629,height:1.93,ink:"panelConcrete"},
  {from:.629,to:.817,height:1.91,ink:"stone"},
  {from:.817,to:1,height:1.92,ink:"panelConcrete"},
 ],
} as const satisfies {sourceTile:string;archiveIndex:number;street:string;ownerCell:string;endpoints:readonly XZ[];
 lengthM:number;profileDepthM:number;observations:readonly string[];panels:readonly {from:number;to:number;height:number;ink:Ink}[]};
const id="kondratovo.slobTerminus.wall650.";
const pt=(d:number,Y:number,D=0):XYZ=>[A[0]+u[0]*d+n[0]*D,Y,A[1]+u[1]*d+n[1]*D];

/** Static exterior only, entirely disconnected from control/input and traffic. */
export function drawSlobodskayaTerminusWall(s:Survey,cell?:string):number{
 if(cell&&cell!==slobodskayaTerminusWall.ownerCell)return 0;
 const base=.105;
 s.box(id+"plinth","concreteWallPlinth","seamConcrete",pt(span*.5,base*.5),u,n,span,base,.237);
 let count=0;
 for(const [i,p] of slobodskayaTerminusWall.panels.entries()){
  const a=p.from*span,b=p.to*span,c=(a+b)*.5,w=b-a,depth=i===2?.143:.164+(i%3)*.008;
  s.box(id+"panel"+i,"observedClosedEndWallPanel",p.ink,pt(c,(base+p.height)*.5),u,n,w,p.height-base,depth);
  s.box(id+"head"+i,"shallowWallCoping",i===2?"sill":"seamConcrete",pt(c,p.height-.031),u,n,w-.014,.070,depth+.029);
  if(s.lod!=="far"&&i!==2){
   // Minor cast shape on the witnessed street face, not a second partition.
   for(const [j,Y] of [.54,1.35].entries()){
    const l=pt(a+.09,Y,depth*.5+.002),r=pt(b-.09,Y,depth*.5+.002),
     H=pt(b-.09,Y+.034,depth*.5+.002),K=pt(a+.09,Y+.034,depth*.5+.002);
    s.quad(id+"relief"+i+"."+j,"subtleCastConcreteRib",i%2?"panelConcrete":"stone",l,r,H,K,[n[0],0,n[1]]);
   }
  }
  if(i){
   const h=Math.min(p.height,slobodskayaTerminusWall.panels[i-1]!.height)-.011;
   s.box(id+"upright"+i,"castPanelEdge","seamConcrete",pt(a-.006,h*.5),u,n,.075,h,.211);
  }
  count++;
 }
 return count;
}
