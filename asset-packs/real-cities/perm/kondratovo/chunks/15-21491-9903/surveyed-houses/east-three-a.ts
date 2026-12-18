import source from "./east-three-a.json";
import {type LOD,Survey} from "../../../../../construction/observed-model";
import type {HouseReview} from "../../../construction/surveyed-house";
import {eastResidence} from "./east-lod";
import {drawThreeAObservedWall} from "./east-three-a-observed";
import {drawThreeACourtyard} from "./east-three-a-front";

/** Source group 105898418. Compare the panel block and its independently
 * drawn public porch junctions without changing the address or street axes. */
const profile:HouseReview={
  description:"Дом №3А: пять этажей из светлых панелей, три раздельные остеклённые галереи, два крытых подъезда и узкий цветник со стороны двора. Высоту фасада сверили по панорамам; архивная отметка сохранена отдельно.",
  unobserved:{family:"plain",bayM:3.64,wall:"chalk",detail:"sill"},
  fronts:{},
  streetPlinth:"salmonPanel",
  floors:()=>5,
  sightings:["1408441740_649040344_23_1691909419","1408441758_649042028_23_1691909424","1408445534_649042578_23_1691909438"],
  facadeEvidence:"North court and east public corner registered to actual walls; occluded rear elevation remains provisional",
  calibratedFlat:{"105898418":{
    evidence:"multi-panorama-silhouette",sourceHeightM:15,visualHeightM:19.3,workingRangeM:[18.9,19.7],
    compared:[
      {station:"1408441740_649040344_23_1691909419",roofM:19.34},
      {station:"1408441806_649039861_23_1691909418",roofM:19.27},
      {station:"1408445534_649042578_23_1691909438",roofM:19.27},
    ],
  }},
  buildObservedWall:drawThreeAObservedWall,
};
const building=eastResidence(source,profile);
export const houseEastThreeA={
  card:{...building.card,async build(v:Parameters<typeof building.card.build>[0]){
    const body=await building.card.build(v);
    if(v.heightMode==="archive")return body;
    const lod:LOD=v.lod==="far"?"far":v.lod==="mid"?"mid":"near",d=new Survey(lod);
    drawThreeACourtyard(d,true);
    return {...body,meshes:[...body.meshes,...d.model().meshes]};
  }},
  place(d:Survey,mode:Parameters<typeof building.place>[1]="panorama"){
    const f=building.place(d,mode);
    if(mode==="panorama")drawThreeACourtyard(d);
    return f;
  },
};
