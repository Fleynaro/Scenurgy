import type { CrownKnot } from "../../../../../construction/foliage-envelope";
import type {XZ} from "../../../../../construction/observed-model";

/** Four distinct street stations, not four crops of the same view. The municipal map
 * supplies the four-dimensional context (owner, street, lawn and survey frame), not
 * individual trees here. Retain the difference between confirmed trunks and crown bands. */
export const vergeEvidence={
 tile:"15/21490/9902",cell:"x-1-z-1",sourceRoad:"6492848",sourceHouse:"57228419",
 observations:["1408399339_648996319_23_1759223920","1408401499_648996319_23_1759223912",
  "1408404476_648996533_23_1759223903","1408407631_648996735_23_1759223895"],
 lawns:["4708167","3873106","3836228"],season:"leaf-on, early autumn",
 limit:"A visual estimate of the public street edge, not a tree census. Occluded bases and species are not inferred.",
}as const;
export type PlantBand={
 key:string;lawn:typeof vergeEvidence.lawns[number];tone:"cool"|"warm";
 /** east, north, approximate crown half-width, top, lower foliage limit (all m). */
 knots:readonly CrownKnot[];
};
export const vergeBands:readonly PlantBand[]=[
 {key:"shopPocket",lawn:"4708167",tone:"cool",knots:[[-96.02,-5.7,.26,2.52,1.30],[-94.92,-5.50,.95,4.23,1.44],
  [-93.87,-5.49,1.48,4.69,1.48],[-92.65,-5.64,.69,3.54,1.58],[-92.17,-5.83,.24,2.92,1.70]]},
 {key:"sparseFork",lawn:"3873106",tone:"cool",knots:[[-88.48,-2.62,.24,3.23,2.13],[-87.39,-2.65,.91,4.61,1.96],
  [-86.53,-2.80,1.39,5.87,1.82],[-85.65,-2.86,1.10,5.13,1.87],[-84.35,-3.04,.27,3.50,2.03]]},
 // Between these two lawns there is a genuine open crossing/entrance into the public path.
 // Neither plane, curb, road nor an invented decorative tree is placed over the gap.
 {key:"westernGroup",lawn:"3836228",tone:"warm",knots:[[-76.1,-4.58,.26,3.15,1.73],[-74.15,-4.86,1.39,4.59,1.59],
  [-72.64,-5.05,1.89,6.00,1.55],[-70.52,-4.57,2.06,5.64,1.43],[-68.50,-4.36,1.34,4.55,1.70],[-67.02,-3.88,.42,3.45,1.90]]},
 {key:"steppedMiddle",lawn:"3836228",tone:"cool",knots:[[-67.37,-3.81,.32,3.32,1.86],[-65.20,-3.63,1.05,4.94,1.43],
  [-63.18,-3.85,1.64,5.80,1.54],[-60.48,-4.06,1.78,6.44,1.65],[-58.67,-4.46,1.73,6.13,1.53],
  [-56.73,-5.06,1.10,4.56,1.60],[-55.48,-5.20,.34,3.76,1.81]]},
 {key:"yellowJunction",lawn:"3836228",tone:"warm",knots:[[-56.14,-5.10,.36,3.47,1.75],[-54.52,-5.64,1.15,5.19,1.52],
  [-53.17,-5.81,1.58,6.02,1.59],[-51.55,-5.70,1.45,5.40,1.63],[-50.26,-5.36,.70,4.12,1.74],[-49.80,-5.32,.23,3.18,1.73]]},
 {key:"denseEasternGroup",lawn:"3836228",tone:"cool",knots:[[-50.11,-5.47,.40,3.47,1.83],[-48.28,-5.38,1.51,5.87,1.47],
  [-45.98,-5.61,1.83,6.46,1.42],[-44.15,-5.70,1.58,5.70,1.44],[-42.38,-5.87,1.52,5.88,1.69],
  [-40.78,-6.20,1.20,4.83,1.69],[-39.42,-6.34,.32,3.75,1.81]]},
 {key:"finalForks",lawn:"3836228",tone:"cool",knots:[[-40.02,-6.40,.33,3.43,1.77],[-38.01,-6.44,1.43,5.91,1.53],
  [-36.29,-6.71,1.77,6.28,1.47],[-34.61,-6.66,1.92,6.64,1.50],[-33.11,-6.79,1.41,5.80,1.57],
  [-31.62,-7.26,1.47,5.56,1.51],[-30.12,-7.49,.89,4.42,1.65],[-28.85,-7.65,.26,3.34,1.74]]},
];
/** Single visible root estimates use a public eye-height ground plane and are approximate.
 * The three eastern registrations use the two *opposed* public street views C and D;
 * do not claim independent residuals from two intersecting bearings. */
export const vergeTrunks=[
 {band:"sparseFork",at:[-86.5,-2.80],fork:1.55,radius:.085,lean:[.19,.13],pair:false},
 {band:"westernGroup",at:[-72.26,-4.91],fork:1.35,radius:.097,lean:[-.16,.12],pair:false},
 {band:"steppedMiddle",at:[-59.09,-3.93],fork:1.39,radius:.119,lean:[-.22,.20],pair:false},
 {band:"yellowJunction",at:[-53.23,-6.33],fork:1.53,radius:.077,lean:[-.16,.18],pair:false},
 {band:"denseEasternGroup",at:[-45.93,-5.52],fork:1.52,radius:.088,lean:[.13,.14],pair:false},
 {band:"finalForks",at:[-37.95,-6.37],fork:1.61,radius:.093,lean:[.13,.11],pair:true},
 {band:"finalForks",at:[-34.63,-6.57],fork:1.60,radius:.097,lean:[-.15,-.13],pair:true},
 {band:"finalForks",at:[-31.58,-7.34],fork:1.48,radius:.091,lean:[-.08,.09],pair:true},
] as const satisfies readonly{band:string;at:XZ;fork:number;radius:number;lean:XZ;pair:boolean}[];
