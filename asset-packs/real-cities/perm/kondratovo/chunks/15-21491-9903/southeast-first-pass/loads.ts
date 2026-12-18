import type {Place} from "../../../stream/owners.generated";
/** No eagerly loaded geometry or neighbouring district in the stream startup. */
export const southeastDraftLoads:Record<string,()=>Promise<Place>>={
 "105861557":()=>import("./residential-three").then(m=>m.residentialThree.place),
 "1580506084":()=>import("./cream-brick-annex").then(m=>m.creamBrickAnnex.place),
 "3095703761":()=>import("./retail-two-a").then(m=>m.retailTwoA.place),
 "3904628370":()=>import("./dark-pitched-pavilion").then(m=>m.darkPitchedPavilion.place),
 "4164973759":()=>import("./faceted-street-drum").then(m=>m.facetedStreetDrum.place),
 "4320688758":()=>import("./inner-yard-small-volume").then(m=>m.innerYardSmallVolume.place),
 "6986000330":()=>import("./screened-east-volume").then(m=>m.screenedEastVolume.place),
};
