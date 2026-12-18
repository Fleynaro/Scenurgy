import type {Survey,XZ,XYZ,Ink} from "../../../../../construction/observed-model";
import source from "./source.json";

/** Small faceted street enclosure. Two years show the same ring and
 * overhanging gray top. Its actual use and obscured doors are not inferred.
 */
export const sadovoeGrayKioskId="4164955899";
const q=source.archive["4164955899"][0]!.polys[0]![0]!.slice(0,-1).map(p=>[p[0]!,p[1]!] as XZ);
const mean:XZ=[q.reduce((n,p)=>n+p[0],0)/q.length,q.reduce((n,p)=>n+p[1],0)/q.length];
const point=(i:number,h:number,inset:number):XYZ=>{
 const v=q[i]!;
 return [mean[0]+(v[0]-mean[0])*inset,h,mean[1]+(v[1]-mean[1])*inset];
};
const orient=q.reduce((n,a,i)=>{const b=q[(i+1)%q.length]!;return n+a[0]*b[1]-b[0]*a[1]},0)<0?-1:1;
const id="sadovoe.retailGrayKiosk."+sadovoeGrayKioskId;
export function drawSadovoeGrayKiosk(s:Survey){
 for(let i=0;i<q.length;i++){
  const j=(i+1)%q.length,a=q[i]!,b=q[j]!,e=b[0]-a[0],z=b[1]-a[1],len=Math.hypot(e,z);
  const u:XZ=[e/len,z/len],n:XZ=[orient*u[1],-orient*u[0]],v:XYZ=[n[0],0,n[1]];
  const shape=(key:string,role:string,ink:Ink,lo:number,up:number,bottom:number,top:number)=>
   s.quad(id+"."+key,role,ink,point(i,lo,bottom),point(j,lo,bottom),point(j,up,top),point(i,up,top),v);
  shape("foundation","streetEnclosureGroundPlinth","panelConcrete",.013,.115,.83,.88);
  shape("wall","verticalPaleMetalEnclosure","blankDrum",.115,1.99,.872,.872);
  shape("hoodReturn","largeFacetedHoodTransition","fadedZincRoof",1.985,2.067,.872,.986);
  shape("head","overhangingGrayTopBox","fadedZincRoof",2.067,2.938,.986,.986);
  shape("cornice","foldedOuterHoodEdge","sill",2.938,2.991,.986,1);
  shape("capRim","smallUpperCoverFlashing","fadedZincRoof",2.991,3,1,.977);
  s.tri(id+".top","plainSealedMetalTop","fadedZincRoof",[mean[0],3,mean[1]],point(i,3,.977),point(j,3,.977),[0,1,0]);
  if(s.lod!=="far"){
   const middle=point(i,0,.874),w=.872*len,num=Math.floor(w/(s.lod==="near"?.105:.185));
   for(let k=1;k<num;k++){
    const t=k*w/num;
    s.box(id+".fold","narrowVerticalMetalFold",k%4===0?"sill":"seamConcrete",[middle[0]+u[0]*t,1.041,middle[2]+u[1]*t],u,n,.017,1.80,.018);
   }
  }
 }
 return q.length;
}
