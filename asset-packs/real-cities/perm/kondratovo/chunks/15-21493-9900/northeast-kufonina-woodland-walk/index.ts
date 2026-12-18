import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

const up:XYZ=[0,1,0];
export const kufoninaWoodlandSource=source;
export const kufoninaWoodlandMetrics=baked.metrics;
export const kufoninaWoodlandBounds=baked.bounds;

/** Verified source ground with independent visual tree approximations, never
 * part of the archive-building visibility toggle. */
export function drawKufoninaWoodland(s:Survey,cell?:string):void{
 const colors={terrain:["seamConcrete",-.04],green:["roadsideTurf",.018],walk:["footwayLinkPaving",.032]} as const;
 for(const [id,block] of Object.entries(baked.cells)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [kind,ts] of Object.entries(block)){
   const [ink,h]=colors[kind as keyof typeof colors],p=(a:readonly number[]):XYZ=>[a[0]!/1000,h,a[1]!/1000];
   for(const [a,b,c] of ts)s.tri("kondratovo.kufoninaWestWoodland."+id+"."+kind,
    kind==="terrain"?"neutralPreviewGround":kind==="walk"?"sourceWoodlandPath":"sourceWoodlandLandcover",ink,p(a!),p(b!),p(c!),up);
  }
 }
 for(const [i,t] of baked.trees.entries()){
  if(cell!==undefined&&cell!==t.cell)continue;
  const {h,r,e,n}=t,k="kondratovo.kufoninaWestWoodland.tree."+i;
  const lod=s.baseFacadeLod,steps=lod==="near"?8:lod==="mid"?6:4,twist=(i%9)*.458;
  s.rod(k+".trunk","schematicWoodlandTree","bark",[e,.018,n],[e+.12,h*.58,n-.07],.09+h*.012,.025,steps);
  const organic=[.37,.56,.78,.96];
  const radii=[.30,1,.88,.12];
  const points=organic.map((a,j)=>Array.from({length:steps},(_,m):XYZ=>{
   const ang=m*Math.PI*2/steps+twist+j*.27,v=(1+(Math.sin((m+1)*1.76*i+j)*.11))*r*radii[j]!;
   return [e+Math.cos(ang)*v+j*.073,a*h,n+Math.sin(ang)*v-j*.049];
  }));
  for(let j=0;j<points.length-1;j++){
   const L=points[j]!,U=points[j+1]!;
   for(let m=0;m<steps;m++){
    const a=L[m]!,b=L[(m+1)%steps]!,c=U[(m+1)%steps]!,d=U[m]!;
    s.quad(k+".crown."+j+"."+m,"schematicWoodlandCanopy",j===0?"canopyOlive":"canopyLeafTip",a,b,c,d,
     [Math.sin(twist+m*Math.PI*2/steps+Math.PI*.5),0,Math.sin(twist+m*Math.PI*2/steps)]);
   }
  }
  const cap=points.at(-1)!;
  for(let i=0;i<cap.length;i++)
   s.tri(k+".crownTop."+i,"schematicWoodlandCanopy","canopyLeafTip",cap[i]!,cap[(i+1)%cap.length]!,[e+.21,h,n-.14],up);
 }
}
