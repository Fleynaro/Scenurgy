import type { HeightSurvey } from "../houses/vertical-survey";

/** Six independent public stations. The first pair sees each street bank almost
 * square on; the four other angles establish the side, footprint and stepped
 * skyline. Evidence IDs are not textures, camera textures or spawn positions. */
export const twentyWestEvidence={
 group:"57228228",body:"105874559",publicEdges:[10,12,14],lowerEdgeReturns:[11,13],
 west:["1408385721_649007503_23_1759223609","1408385637_649010602_23_1759223615","1408385906_649004134_23_1759223601"],
 east:["1408394621_649009804_23_1759223672","1408394848_649006717_23_1759223682","1408394317_649012802_23_1759223663"],
 limit:"West loggia banks and central setback only. Curtains, exact frame condition and distant lower openings are approximate. No interior, parking, footway or entrance locations are inferred.",
}as const;
const {west,east}=twentyWestEvidence;
/** Heights are never applied to the archive edition. Read the broad west roof
 * on its own surveyed planes and each eastern stair-cap separately at its
 * visible highest silhouette: there is no building-wide multiplier. Pano
 * pose, slight grade and antialiasing set a metre-scale uncertainty. */
export const twentyWestHeights:HeightSurvey={
 "105874559":{evidence:"multi-panorama-silhouette",sourceHeightM:21,visualHeightM:26.9,workingRangeM:[25.3,28.5],
  compared:[{station:west[0],roofM:26.8},{station:west[1],roofM:27.5}]},
 "6984255280":{evidence:"multi-panorama-silhouette",sourceHeightM:24,visualHeightM:28.4,workingRangeM:[27.3,30.2],
  compared:[{station:east[0],roofM:29.43},{station:east[1],roofM:28.42},{station:east[2],roofM:28.02}]},
 "6984255390":{evidence:"multi-panorama-silhouette",sourceHeightM:24,visualHeightM:27.9,workingRangeM:[26,29.3],
  compared:[{station:east[0],roofM:27.87},{station:east[1],roofM:28.12},{station:east[2],roofM:26.51}]},
};
