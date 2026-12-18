import type {XYZ} from "../../../../../construction/observed-model";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
import source from "./g6985986800.source.json";

const eave=2.57, peak=3;
const [a,b,c,d]=source.parts[0]!.polys[0]!.rings[0]!.map(([x,z])=>[x!/100,eave,z!/100] as XYZ) as [XYZ,XYZ,XYZ,XYZ];
const top=(a:XYZ,b:XYZ):XYZ=>[(a[0]+b[0])/2,peak,(a[2]+b[2])/2];
const r=top(a,b),t=top(c,d);
const archive={...source,pitched:{part:source.id,eaveM:eave,triangles:[[a,r,t],[a,t,d],[b,c,t],[b,t,r]],
 borders:[[a,r,b],[b,c],[c,t,d],[d,a]],risers:[]}} as unknown as VerifiedSource;

export const zincGableOnOpenVerge=observedFrontage(archive,{
 heading:"Кондратово — светлая хозяйственная постройка на Водопроводной",
 category:"Дома",description:"Узнаваемая светлая торцевая плоскость и пологая двускатная кровля. Без выдуманных дверей или окон.",
 witnesses:["1408464868_648950864_23_1758789056","1408467003_648948629_23_1758789053"],
 mainInk:"baseGray",base:"seamConcrete",roof:"fadedZincRoof",gableInk:"zinc",
 partNamespace:"kondratovo.vodOpenVergeLightGable",
 draw(w,m){
  if(m==="archive"||w.outward[0]>-.4||w.lod==="far")return;
  w.wall("eave","roofFascia","zinc",.05,w.length-.05,2.50,2.57,.013);
  const n=w.lod==="near"?8:4;
  for(let i=1;i<n;i++){const x=w.length*i/n;w.wall("cladding"+i,"sheetJoint","seamConcrete",x-.014,x+.014,.49,2.50,.017);}
 },
});