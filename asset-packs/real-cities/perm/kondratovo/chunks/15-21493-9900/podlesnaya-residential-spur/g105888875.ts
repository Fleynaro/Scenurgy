import source from "./g105888875.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
import {courtyardTowerFront} from "./tower-lattice";
const ref={...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource;
export const owner=observedFrontage(ref,{
 heading:"Подлесная: западная башня с ажурной лестничной полосой",category:"Дома",
 description:"Оригинальный замкнутый контур, высота 48 м. Бетонная решётка, круглый ритм и светлые лоджии замечены на уличных панорамах. Не моделируются вид под окнами и входы.",
 witnesses:["1408617369_648815162_23_1692013945","1408618347_648815027_23_1692013943"],
 useFacadeBudget:true,
 mainInk:"russet",base:"seamConcrete",roof:"weatheredAnthraciteRoof",gableInk:"pale",
 partNamespace:"archivePodlesnayaCourtyardTower",
 draw(w,mode){if(mode!=="archive")courtyardTowerFront(w,9,"a");},
});
