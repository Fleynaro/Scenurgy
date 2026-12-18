import {multiStemDeciduous,type MultiStemShape} from "../../../../../../construction/multi-stem-deciduous";
import type {Survey} from "../../../../../../construction/observed-model";
/**
 * North of house no. 2, the public verge contains a visibly forked tree and
 * one shorter leafy shrub. The near camera sees both bases; two oblique views
 * corroborate their different canopy heights. No per-property tree pattern.
 * Original photographs stay in the local archive, never on a mesh.
 */
export const sadovyyVerge = {
 lawnSource:"2073399",cell:"x0-z-4",lens:{station:"1408418649_649032709_23_1759225491",enu:[89.59132524,-356.29473415],eye:2.2,heading:175.898,pitch:-5,hfov:65,width:480,height:260,
  // Pixels read at ground contact. Curb/terrain and lens height introduce decimetre uncertainty.
  pixels:[[56,214],[256,223]]},
 crossChecks:["1408415636_649032395_23_1759225496","1408421840_649032979_23_1759225486"],
} as const;
export const sadovyyPlants:readonly MultiStemShape[]=[
 {at:[93.44,-362.80],spread:[2.24,2.52],height:7.85,crownBase:1.55,stems:3,phase:2.4,seed:2035,drift:[.14,-.16]},
 {at:[89.76,-362.56],spread:[1.22,1.26],height:3.47,crownBase:.48,stems:3,phase:.54,seed:2036,drift:[-.09,.04]},
];
export function drawSadovyyVerge(s:Survey){for(const [i,p] of sadovyyPlants.entries())multiStemDeciduous(s,"sc.road20324980.verge"+i,p);}
