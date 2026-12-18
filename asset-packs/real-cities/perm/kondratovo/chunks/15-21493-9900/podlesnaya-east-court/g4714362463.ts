import type {XYZ} from "../../../../../construction/observed-model";
import source from "./g4714362463.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";

const ring=source.parts[0]!.polys[0]!.rings[0]!;
const [ne,se,sw,nw]=ring.map(([x,z])=>[x!/100,2.66,z!/100] as XYZ) as [XYZ,XYZ,XYZ,XYZ];
const midpoint=(a:XYZ,b:XYZ):XYZ=>[(a[0]+b[0])/2,3,(a[2]+b[2])/2];
const east=midpoint(ne,se),west=midpoint(nw,sw);
// True plan stays at the archive eaves. The street views distinguish the
// small blue-gray roof from the separate blue-panel structure in front of it.
const ref={
 ...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id,
 pitched:{part:source.id,eaveM:2.66,triangles:[[ne,nw,west],[ne,west,east],[east,west,sw],[east,sw,se]],
  borders:[[ne,east,se],[se,sw],[sw,west,nw],[nw,ne]]}
} as unknown as VerifiedSource;
const survey=observedFrontage(ref,{
 heading:"Подлесная: светлый низкий объём с серо-синей крышей",category:"Дома",
 description:"Простой светлый объём за отдельным синим зданием. Цвет и силуэт кровли подтверждены публичной съёмкой, уклон оценочный. Измеренные 3 м по коньку и план сохранены. Неуверенные проёмы опущены.",
 witnesses:["1408611944_648831265_23_1727949063","1408613432_648827171_23_1758367498","1408611314_648829350_23_1759400341"],
 mainInk:"chalk",base:"panelConcrete",roof:"weatheredTealRoof",gableInk:"chalk",partNamespace:"archivePodlesnayaPalePitched",
 draw(w,mode){
  if(mode==="archive")return;
  const L=w.length;
  w.wall("metalEave","verifiedPaleRoofEave","fadedZincRoof",.004,L-.004,2.59,2.66,.018);
  if(w.lod!=="far")w.wall("lightFoot","verifiedPalePaintedPlinth","pale",.015,L-.015,.17,.48,.012);
 },
});
export const owner={...survey,card:{...survey.card,category:"Пермь / Кондратово / Строения"}};
