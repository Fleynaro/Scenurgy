import {partialSourceIds} from "./accepted-addresses.generated";
/** Presentation confidence is per source group and independent of camera/chunk mode.
 * The Kooperative drum is a street fixture, not the neighborhood's 95th house. */
const fixtures=new Set(["4165200289"]),partial:ReadonlySet<string>=new Set(partialSourceIds);
export function exteriorCoverage(ids:Iterable<string>){
 let reviewed=0,partiallyReviewed=0,streetFixtures=0;
 for(const id of new Set(ids))if(fixtures.has(id))streetFixtures++;else if(partial.has(id))partiallyReviewed++;else reviewed++;
 return {reviewed,partiallyReviewed,streetFixtures};
}
