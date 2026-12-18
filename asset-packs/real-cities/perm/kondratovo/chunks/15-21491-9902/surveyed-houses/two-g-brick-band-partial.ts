import source from "./two-g-brick-band-partial.json";
import {ordinaryExterior} from "../../../construction/ordinary-exterior";
import type {HouseReview,ReviewedWall} from "../../../construction/surveyed-house";
import {field} from "../../../construction/registered-openings";

export const twoGBrickBandEvidence={
 status:"partial",
 sourceGroup:source.group,
 station:"1408443542_648995665_23_1789969490",
 observed:"upper southwest brick field and dark fascia",
 shellAndHeight:"archive unchanged",
} as const;

function photoMatchedFinish(w:ReviewedWall):number{
 // This wall faces the same public panorama station as the existing orange
 // street box. The rest is screened or off-frame. Projected brick rays
 // intersect the first ~0.41 of this one side; reserve the occlusion margin.
 if(w.outward[0]<-.72&&w.outward[1]<-.43&&w.length>8){
  const end=w.length*.35;
  field(w,"visibleBrickPatch","umber",.035,end,1.04,w.h-.16,.021);
  field(w,"visibleDarkFascia","darkBrick",.035,end,w.h-.24,w.h-.052,.024);
 }
 return 0; // No matching windows, entrance, chimney, or roof profile in this study.
}
const design:HouseReview={
 description:"Видимая с улицы верхняя часть красно-бурой кирпичной стены и тёмный пояс. Остальные фасады не подтверждены, контур и высота оставлены по карте. Не обмер всего здания.",
 limitedFrontage:true,
 facadeEvidence:"partial: one corroborated wall fragment in a single frame; source shell unchanged",
 unobserved:{family:"plain",wall:"panelConcrete",detail:"seamConcrete",bayM:6},
 fronts:{},sightings:[twoGBrickBandEvidence.station],floors:()=>1,
 streetPlinth:"baseGray",buildObservedWall:photoMatchedFinish,
};
const partial=ordinaryExterior(source,"2Г · видимый фрагмент",design);
export const twoGBrickBandPartial={...partial,
 card:{...partial.card,category:"Пермь / Кондратово / Частично сверено",tags:[...partial.card.tags,"partial"]},
};
