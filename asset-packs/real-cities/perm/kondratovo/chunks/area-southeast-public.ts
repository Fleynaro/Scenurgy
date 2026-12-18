import type {Survey} from "../../../construction/observed-model";
import type {StudyHeightMode} from "../construction/surveyed-house";
import {southGroceryThreeOne} from "./15-21491-9903/southeast-public/grocery-three-one";
import {southCourtyardWhiteAnnex} from "./15-21491-9903/southeast-public/courtyard-white-annex";
import {cultureTwoBOne} from "./15-21491-9903/southeast-public/culture-two-b-one";
import {cultureTwoBTwo} from "./15-21491-9903/southeast-public/culture-two-b-two";

/** One card/placed builder per archive owner. The two touching Kultura café
 * records are present independently; no model is copied into its neighbor. */
export const southeastPublic=[southGroceryThreeOne,southCourtyardWhiteAnnex,cultureTwoBOne,cultureTwoBTwo] as const;
export const southeastPublicIds=southeastPublic.map(o=>o.id);
export const southeastPublicCards=southeastPublic.map(o=>o.card);
export function drawSoutheastPublic(scene:Survey,mode:StudyHeightMode="panorama"){
 let parts=0,witnesses=0;
 for(const owner of southeastPublic){const facts=owner.place(scene,mode);parts+=facts.archivedParts;witnesses+=facts.verifiedPublicStations;}
 return {southeastPublicOwnerCount:southeastPublic.length,southeastPublicArchiveParts:parts,southeastPublicWitnesses:witnesses};
}
