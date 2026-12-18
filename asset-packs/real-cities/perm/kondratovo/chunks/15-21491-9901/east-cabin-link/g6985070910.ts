import source from "./g6985070910.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";

export const eastPassagePaleCabin=observedFrontage({...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource,{
 heading:"Кондратово — светлый низкий корпус у восточного прохода",
 category:"Дома",
 description:"Светлое плоское ограждение сложено по архивному плану; видимая кромка покрытия и стыки панелей уточнены.",
 witnesses:["1408500778_648917105_23_1758788993","1408502687_648914668_23_1758788989"],
 mainInk:"blankDrum",base:"seamConcrete",roof:"weatheredAnthraciteRoof",partNamespace:"archiveEastPassagePaleCabin",
 draw(w,m){
  if(m==="archive")return;
  const L=w.length;
  w.wall("paleRoofRim","metalRoofFascia","baseGray",0,L,2.86,2.99,.028);
  if(w.edge!==0&&w.edge!==1)return;
  // Only tame variations of the seen outer finish. No instruments, signs,
  // power-network equipment, lock details, interiors or obscured access.
  w.wall("coolJointBand","baseTrim","baseGray",.025,L-.025,.46,.59,.023);
  if(w.lod!=="far")for(let i=1,n=w.lod==="near"?7:4;i<n;i++){
   const x=L*i/n;w.wall("seam"+i,"sheetCladdingSeam","baseGray",x-.012,x+.012,.59,2.86,.017);
  }
 },
});
