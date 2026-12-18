import {Survey,type XYZ,type XZ} from "../../../../../construction/observed-model";
import layout from "./layout.json";
export const centralTownhouseApproachSource=layout;
export const centralTownhouseApproachCells=Object.keys(layout.cells);
export const centralTownhouseApproachBounds:Readonly<Record<string,readonly number[]>>=layout.bounds;
type Patch={source:string;kind:string;center:number[];rings:number[][][];roof:number[];extra?:number[][]};
const patches=layout.cells as Readonly<Record<string,readonly Patch[]>>;
const P=(a:number[],y:number):XYZ=>[a[0]!/100,y,a[1]!/100];
/** The already modeled streets remain the only drive approach. The visibly landscaped
 * corners and fence rail are independent objects, not changes to street ownership. */
export function drawCentralTownhouseApproach(s:Survey,activeGameCell?:string,overview=false){
 const count={verges:0,fences:0,brush:0};if(overview)return count;
 for(const [cell,list] of Object.entries(patches)){
  if(activeGameCell&&cell!==activeGameCell)continue;
  for(const [i,p] of list.entries()){
   const wall=p.kind==="fence",tag=`centralTownhouseApproach.${p.source.replace(":",".")}.${cell}.${i}`,y=wall?1.57:.012;
   const verts=[...p.rings.flat(),...(p.extra??[])];
   for(let j=0;j<p.roof.length;j+=3){
    const [a,b,c]=p.roof.slice(j,j+3).map(k=>P(verts[k]!,y));s.tri(tag,wall?"observedPublicFacingFence":"archivedCornerLawn",wall?"agedBrownRibbedMetal":"roadsideTurf",a!,b!,c!,[0,1,0]);
   }
   if(wall){
    count.fences++;
    let style:[XYZ,XYZ,number]|undefined;
    for(const ring of p.rings)for(let k=0;k<ring.length;k++){
     const a=P(ring[k]!,.008),b=P(ring[(k+1)%ring.length]!,.008),dx=b[0]-a[0],dz=b[2]-a[2],d=Math.hypot(dx,dz);
     if(d<.015)continue;if(!style||d>style[2])style=[a,b,d];
     s.quad(tag,"observedPublicFacingFence","agedBrownRibbedMetal",a,b,[b[0],y,b[2]],[a[0],y,a[2]],[dz/d,0,-dx/d]);
    }
    if(style&&s.lod!=="far"){
     const [a,b,d]=style,du:XZ=[(b[0]-a[0])/d,(b[2]-a[2])/d],dn:XZ=[-du[1],du[0]],n=Math.floor(d/3.2);
     for(let k=0;k<n;k++){
      const t=(k+.5)/n;
      s.box(tag+".approxPier","photographicFencePier","warmBrick",[a[0]+(b[0]-a[0])*t+dn[0]*.15,.84,a[2]+(b[2]-a[2])*t+dn[1]*.15],du,dn,.43,1.68,.74);
     }
    }
   }else{
    count.verges++;
    if(s.lod==="far")continue;
    // Contemporary photos show a thick planted edge. These two crowns represent
    // the local grouping only; neither is an asserted survey of an individual tree.
    const [x,z]=p.center;count.brush++;
    for(let k=0;k<(s.lod==="near"?4:2);k++){
     const a=2.399*k+i*.82,dx=Math.sin(a)*.26,dz=Math.cos(a)*.26;
     s.rod(tag+".approxBrush","observedCornerBrush",k%2?"canopyOlive":"canopyCool",[x!+dx,.23,z!+dz],[x!+dx*1.6,1.04+k*.13,z!+dz*1.6],.51,.13,s.lod==="near"?7:5);
    }
   }
  }
 }
 return count;
}
