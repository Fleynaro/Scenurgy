import source from "./g57230872.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
import {towerFront} from "./tower-front";
const ref={...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource;
export const owner=observedFrontage(ref,{
 heading:"Встречная: краснокирпичная башня с угловыми лоджиями",category:"Дома",
 description:"Все части и их высоты из MapToGame. Красная кладка и светлые лоджии по уличным видам, без выдуманного положения входов и без фототекстур.",
 witnesses:["1408605961_648841998_23_1727949341","1408608075_648843166_23_1759400318"],
 mainInk:"russet",base:"seamConcrete",roof:"weatheredAnthraciteRoof",gableInk:"rust",
 useFacadeBudget:true,
 partNamespace:"archiveUpperMulyanskaTower",
 draw(w,mode){if(mode!=="archive")towerFront(w,0);},
});
