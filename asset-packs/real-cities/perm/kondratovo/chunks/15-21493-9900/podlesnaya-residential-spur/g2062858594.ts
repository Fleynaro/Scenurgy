import source from "./g2062858594.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
import {courtyardTowerFront} from "./tower-lattice";
const ref={...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource;
export const owner=observedFrontage(ref,{
 heading:"Подлесная: восточная башня с ажурной лестничной полосой",category:"Дома",
 description:"Оригинальный замкнутый контур, высота 48 м. Бетонная решётка, круглый ритм и светлые лоджии замечены на уличных панорамах. Не моделируются вид под окнами и входы.",
 witnesses:["1408620602_648814713_23_1692013935","1408619910_648814814_23_1692013937"],
 useFacadeBudget:true,
 mainInk:"deepBrick",base:"seamConcrete",roof:"weatheredAnthraciteRoof",gableInk:"pale",
 partNamespace:"archivePodlesnayaCourtyardTower",
 draw(w,mode){if(mode!=="archive")courtyardTowerFront(w,1,"b");},
});
