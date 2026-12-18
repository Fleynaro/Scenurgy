import type {Survey,XZ} from "../../../../../construction/observed-model";
import source from "./fence.source.json";
type Box=readonly [number,number,number,number];
type Slice=readonly [XZ,XZ];
const cells:Record<string,Slice[]>={};
const bounds:Record<string,Box>={};
const points=source.activeAxis as unknown as readonly XZ[];
const cellSize=96;
function place(a:XZ,b:XZ){
 const e=(a[0]+b[0])/2,n=(a[1]+b[1])/2,k="x"+Math.floor(e/cellSize)+"-z"+Math.floor(n/cellSize);
 (cells[k]??=[]).push([a,b]);
 const v:Box=[Math.min(a[0],b[0])-.051,Math.min(a[1],b[1])-.051,Math.max(a[0],b[0])+.051,Math.max(a[1],b[1])+.051];
 const o=bounds[k];bounds[k]=o?[Math.min(o[0],v[0]),Math.min(o[1],v[1]),Math.max(o[2],v[2]),Math.max(o[3],v[3])]:v;
}
for(let i=1;i<points.length;i++){
 const a=points[i-1]!,b=points[i]!,cuts=[0,1];
 for(const j of [0,1] as const){
  const n=b[j]-a[j],lo=Math.min(a[j],b[j]),hi=Math.max(a[j],b[j]);if(Math.abs(n)<1e-8)continue;
  for(let m=(Math.floor(lo/cellSize)+1)*cellSize;m<hi;m+=cellSize){
   const f=(m-a[j])/n;if(f>1e-6&&f<1-1e-6)cuts.push(f);
  }
 }
 cuts.sort((a,b)=>a-b);
 const at=(f:number):XZ=>[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];
 for(let j=1;j<cuts.length;j++)if(cuts[j]!-cuts[j-1]!>1e-6)place(at(cuts[j-1]!),at(cuts[j]!));
}
export const krasavinskayaConstructionFenceBounds:Readonly<Record<string,Box>>=Object.freeze(bounds);
export const krasavinskayaConstructionFenceEvidence={
 source:source.source,activeLengthM:source.activeLengthM,roadClearanceM:source.roadClearanceM,excludedOverlapM:source.excludedOverlapM,
};

/** The photo-supported southern strip only. The conflicting northern strip
 * is not shifted or emitted on top of the published lane. */
export function drawKrasavinskayaConstructionFence(s:Survey,cell?:string):number{
 if(s.lod==="far"||s.wholeDistrictPreview)return 0;
 let n=0;
 for(const [id,slices] of cell?(cells[cell]?[[cell,cells[cell]!] as const]:[]):Object.entries(cells)){
  for(const [a,b] of slices){
   const key="kondratovo.krasavinskaya.constructionFence.484."+id;
   const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),u:XZ=[dx/len,dz/len],v:XZ=[dz/len,-dx/len];
   s.box(key+".sill","constructionFenceFoot","seamConcrete",[(a[0]+b[0])/2,.068,(a[1]+b[1])/2],u,v,len,.136,.092);
   const count=s.lod==="near"?Math.ceil(len/2.1):1;
   for(let j=0;j<count;j++){
    const f=(j+.5)/count;
    s.box(key+".panel","constructionCorrugatedSheet",j%4===0?"zinc":"fadedZincRoof",[a[0]+dx*f,1.016,a[1]+dz*f],u,v,len/count,1.76,.051);
    n++;
   }
  }
 }
 return n;
}
