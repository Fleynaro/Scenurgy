import type {Survey} from "../../../construction/observed-model";
import type {StudyHeightMode} from "../construction/surveyed-house";
import {flowerOneA} from "./15-21491-9903/kama-frontages/flower-one-a";
import {eastGroceryOneB} from "./15-21491-9903/kama-frontages/east-grocery-one-b";
import {brickRowOneV} from "./15-21491-9903/kama-frontages/brick-row-one-v";
import {kamaTwoOne} from "./15-21491-9903/kama-frontages/kama-two-one";
import {kamaProduceStall} from "./15-21491-9903/kama-frontages/produce-stall";
import {kamaCrossingSideStall} from "./15-21491-9903/kama-frontages/crossing-side-stall";
import {kulturaCakeStall} from "./15-21491-9903/kama-frontages/cake-stall";

/** A verified local street ensemble; distinct geographic owners remain independent cards and should
 * replace only their same archived owner group, never a neighbor or duplicated tile fragment. */
export const kamaFrontages=[flowerOneA,eastGroceryOneB,brickRowOneV,kamaTwoOne,kamaProduceStall,kamaCrossingSideStall,kulturaCakeStall] as const;
export const kamaFrontageSourceIds=kamaFrontages.map(o=>o.id);
export const kamaFrontageCards=kamaFrontages.map(o=>o.card);
export function drawKamaFrontages(scene:Survey,mode:StudyHeightMode="panorama"){
 let portions=0,publicViews=0;
 for(const object of kamaFrontages){const r=object.place(scene,mode);portions+=r.archivedParts;publicViews+=r.verifiedPublicStations;}
 return {kamaFrontageOwners:kamaFrontages.length,kamaArchivePortions:portions,kamaReferenceCount:publicViews};
}
