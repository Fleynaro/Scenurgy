import source from "./g1580093514.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";

const ref={...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource;
const survey=observedFrontage(ref,{
 heading:"Встречная: светлый корпус за лесной полосой",category:"Дома",
 description:"Два открытых вида читают светлые части глухой обшивки выше кустов. Объём и шестиметровая высота исходные. За зеленью стены, низ и проёмы не додумывались.",
 witnesses:["1408594969_648884928_23_1759400284","1408593931_648888264_23_1759400282"],
 mainInk:"panelConcrete",base:"seamConcrete",roof:"fadedZincRoof",partNamespace:"archiveVstrechnayaLightCladding",
 draw(w,mode){
  if(mode==="archive"||(w.edge!==1&&w.edge!==2))return;
  const L=w.length;
  w.wall("brightUpper","vstrechnayaVerifiedLightCladding","blankDrum",.014,L-.014,2.45,5.975,.027);
  if(w.lod==="near"){
   const n=Math.max(2,Math.floor(L/1.53));
   for(let i=1;i<n;i++){
    const u=L*i/n;
    w.wall("seam"+i,"vstrechnayaShallowCladdingSeam","zinc",u-.009,u+.009,2.48,5.93,.031);
   }
  }
 },
});
export const owner={...survey,card:{...survey.card,category:"Пермь / Кондратово / Строения"}};
