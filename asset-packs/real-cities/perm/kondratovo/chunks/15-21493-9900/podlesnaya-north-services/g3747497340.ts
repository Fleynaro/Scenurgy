import source from "./g3747497340.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";

const ref={...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource;
const survey=observedFrontage(ref,{
 heading:"Подлесная: белый объём под плоским тёмным карнизом",category:"Дома",
 description:"Низкий светлый кирпичный объём у дороги и парковки. Съёмка с двух направлений подтверждает кровельный карниз; геометрия входов и невидимых частей не выдумана.",
 witnesses:["1408625750_648826946_23_1758367439","1408626888_648828085_23_1727948586","1408622690_648827092_23_1758367442"],
 mainInk:"pale",base:"pale",roof:"brownSlateRoof",partNamespace:"archivePodlesnayaLowPaleMasonry",
 draw(w,mode){
  if(mode==="archive")return;
  const L=w.length;
  w.wall("lowCap","surveyedDarkFlatCornice","brownSlateRoof",.002,L-.002,1.825,1.998,.054);
  w.wall("underLowCap","surveyedCorniceShadow","seamConcrete",.005,L-.005,1.776,1.828,.027);
  if(w.lod!=="far")w.wall("masonryFoot","surveyedMasonryPlinth","panelConcrete",.01,L-.01,.058,.175,.012);
 },
});

// These are street structures, not residential assets.
export const owner={...survey,card:{...survey.card,category:"Пермь / Кондратово / Строения"}};
