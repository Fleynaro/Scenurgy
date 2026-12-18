import source from "./g7004502630.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
import {towerFront} from "./tower-front";
const ref={...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource;
export const owner=observedFrontage(ref,{
 heading:"Встречная: ступенчатые жилые секции",category:"Дома",
 description:"Все части и их высоты из MapToGame. Красная кладка и светлые лоджии по уличным видам, без выдуманного положения входов и без фототекстур.",
 witnesses:["1408608408_648833675_23_1727949245","1408609787_648837089_23_1759400324"],
 mainInk:"deepBrick",base:"seamConcrete",roof:"weatheredAnthraciteRoof",gableInk:"rust",
 useFacadeBudget:true,
 partNamespace:"archiveUpperMulyanskaTower",
 draw(w,mode){if(mode!=="archive")towerFront(w,1);},
});
