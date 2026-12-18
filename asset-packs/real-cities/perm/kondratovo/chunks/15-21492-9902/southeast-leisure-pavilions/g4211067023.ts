import type {XYZ} from "../../../../../construction/observed-model";
import source from "./g4211067023.source.json";
import {observedFrontage,windows,type VerifiedSource} from "../../../construction/observed-frontage";

const main=source.parts.find(p=>p.h===6)!;
const r=main.polys[0]!.rings[0]!;
const eave=3.78,h=6;
const p=(q:number[],y:number):XYZ=>[q[0]!/100,y,q[1]!/100];
const [a,b,c,d]=r.map(q=>p(q,eave)) as [XYZ,XYZ,XYZ,XYZ];
const mid=(p:XYZ,q:XYZ):XYZ=>[(p[0]+q[0])/2,h,(p[2]+q[2])/2];
const front=mid(a,b),rear=mid(c,d);
const ref={...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id,
 pitched:{part:main.id,eaveM:eave,triangles:[[a,front,rear],[a,rear,d],[b,c,rear],[b,rear,front]],
 borders:[[a,front,b],[b,c],[c,rear,d],[d,a]],risers:[]}} as unknown as VerifiedSource;
export const owner=observedFrontage(ref,{
 heading:"Кондратово — светлый павильон с красным фронтоном",
 category:"Дома",
 description:"Уличный фронтон и тёмно-красная отделка по двум наземным видам, остальная отделка предварительная.",
 witnesses:["1408557657_648958365_23_1758190075","1408554907_648957803_23_1758190083"],
 mainInk:"chalk",base:"kondratovoFourSand",roof:"brownSlateRoof",gableInk:"chalk",
 partNamespace:"archiveSoutheastPavilion",
 openSide:(part)=>part!==main.id,
 draw(w,mode){
  if(mode==="archive")return;
  const L=w.length;
  if(w.part!==main.id){
   // The sheet-covered annex reads as an open porch in the near views.
   if(w.edge===0||w.edge===1){
    for(const [i,t] of [.038,.48,.957].entries())if(w.edge!==1||i>0)
     w.solid("porchPost"+i,"visiblePorchSupport","rust",L*t,1.495,.088,2.77,.088);
    w.wall("porchDripEdge","metalEave","rust",.008,L-.008,2.864,2.986,.046);
   }
   return;
  }
  if(w.edge!==0)return;
  // Broad planked face and red corner trim no copied signs or tiny text.
  for(const [i,t] of [[.006,.030],[.970,.994]].entries())
   w.wall("paintedCorner"+i,"paintedPlankTrim","rust",L*t[0]!,L*t[1]!,.43,eave,.048);
  if(w.lod!=="far")for(let j=1,n=w.lod==="near"?20:8;j<n;j++){
   const y=.43+3.26*j/n;w.wall("clapboard"+j,"weatheredHorizontalCladding","shutterBuff",.015,L-.015,y,y+.010,.017);
  }
  for(const [i,t] of [.215,.51,.788].entries()){
   const x=L*t;
   w.wall("groundWindowPaint"+i,"paintedWindowTrim","rust",x-.69,x+.69,.88,2.22,.041);
   windows(w,"groundWindow"+i,x-.59,x+.59,.993,2.124,i===2?2:1,"smokeGlass","frame");
  }
  const u=L*.5;
  w.wall("atticCenterTrim","paintedWindowTrim","rust",u-.68,u+.68,4.14,5.37,.047);
  windows(w,"atticCenter",u-.57,u+.57,4.24,5.29,2,"glass2","frame");
  for(const sign of [-1,1]){
   const x=u+sign*2.08;
   const a=x-.49,b=x+.49;
   w.plaque("atticPaint"+sign,"paintedWindowTrim","rust",[[a,4.05],[b,4.05],[b,sign<0?4.80:4.34],[a,sign<0?4.34:4.80]],.035,.030);
   w.plaque("atticGlass"+sign,"atticGlazing","glass2",[[a+.09,4.13],[b-.09,4.13],[b-.09,sign<0?4.66:4.28],[a+.09,sign<0?4.28:4.66]],.061,.014);
  }
 },
});
