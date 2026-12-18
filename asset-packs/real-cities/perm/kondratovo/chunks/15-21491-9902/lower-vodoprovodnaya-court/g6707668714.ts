import source from "./g6707668714.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";

export const lowerCourtSmallEnclosure=observedFrontage({...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource,{
 heading:"Кондратово — светлый металлический корпус во дворе",category:"Дома",
 description:"Низкий светлый корпус с ровной кровлей, видимыми створками и верхними/нижними жалюзи.",
 witnesses:["1408439933_648963081_23_1691907798","1408439372_648963340_23_1691907797","1408440404_648962868_23_1691907800"],
 mainInk:"shutterBuff",base:"seamConcrete",roof:"fadedZincRoof",partNamespace:"archiveLowerVodoprovodnayaKiosk",
 draw(w,mode){
  if(mode==="archive")return;
  if(w.edge!==2&&w.edge!==3)return;
  const l=w.length;
  w.wall("slimRoofRim","metalRoofFascia","fadedZincRoof",.013,l-.014,2.89,2.996,.054);
  if(w.edge===2)w.wall("identifiedPaleLeaf","observedUtilityExteriorLeaf","baseGray",l*.596,l*.81,.18,2.72,.039);
  // Only external shapes; no labels, electrical devices or interiors.
  for(const [i,t] of (w.edge===2?[.18]:[.30,.64]).entries()){
   const u=t*l;
   for(const [k,h] of [.55,1.69].entries()){
    w.wall("louvers"+i+"."+k,"sheetExteriorRecess","fadedZincRoof",u-.39,u+.39,h,h+.67,.047);
    if(w.lod!=="far")for(let j=1,n=w.lod==="near"?8:4;j<n;j++)
     w.wall("slat"+i+"."+k+"."+j,"louverSlat","seamConcrete",u-.363,u+.358,h+j*.64/n,h+j*.64/n+.021,.055);
   }
  }
 },
});
