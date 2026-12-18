import type {XYZ} from "../../../../../construction/observed-model";
import source from "./g6985986710.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";

const rim=source.parts[0]!.polys[0]!.rings[0]!;
const eave=2.49,top=3;
const at=([x,z]:number[],y:number):XYZ=>[x!/100,y,z!/100];
const [a,b,c,d]=rim.map(v=>at(v,eave)) as [XYZ,XYZ,XYZ,XYZ];
const mid=(p:XYZ,q:XYZ):XYZ=>[(p[0]+q[0])/2,top,(p[2]+q[2])/2];
const end=mid(b,c),start=mid(d,a);
// The low silver gable is visible in both directions. The original maximum
// archive height is retained; only the eave-ridge distinction is estimated.
const survey={...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id,
 pitched:{part:source.id,eaveM:eave,triangles:[[a,b,end],[a,end,start],[c,d,start],[c,start,end]],
 borders:[[a,b],[b,end,c],[c,d],[d,start,a]],risers:[]}} as unknown as VerifiedSource;
export const lowerVodoprovodnayaSilverGable=observedFrontage(survey,{
 heading:"Кондратово — низкий серебристый корпус на Водопроводной",
 category:"Дома",
 description:"Серебристая двускатная кровля и скромные панели со стороны улицы; высота исходной оболочки сохранена.",
 witnesses:["1408462601_648953289_23_1758789059","1408460364_648955647_23_1758789062"],
 mainInk:"baseGray",base:"seamConcrete",roof:"fadedZincRoof",gableInk:"zinc",
 partNamespace:"archiveLowerVodoprovodnayaSilverGable",
 draw(w,m){
  if(m==="archive"||(w.edge!==2&&w.edge!==3))return;
  const L=w.length;
  w.wall("eaveGutter","metalRoofFascia","zinc",0,L,2.38,2.466,.039);
  if(w.lod!=="far")for(let i=1,n=w.lod==="near"?11:5;i<n;i++){
   const x=L*i/n;w.wall("panelJoin"+i,"sheetCladdingSeam","seamConcrete",x-.013,x+.013,.46,2.38,.023);
  }
 },
});
