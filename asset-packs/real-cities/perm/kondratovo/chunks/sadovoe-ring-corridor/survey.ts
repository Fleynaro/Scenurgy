import type {XZ} from "../../../../construction/observed-model";
export const westTile="15/21490/9903",eastTile="15/21491/9903";
export const ringDate="2025-09-15";
export const ringWitnesses=[
 "1408431242_649033798_23_1759225472","1408434242_649034068_23_1759225466",
 "1408437326_649034360_23_1759225461","1408440434_649034607_23_1759225455",
] as const;
export const ringRoad="11852634",driveRoad="18982608",eastFootway="10020421",westFootway="18787653";
/** Exact archival road knots, retained on both sides of the 4 cm source cut.
 * Rendering adds only complements. Ground profiles do not edit route data. */
export const ringCentre=[
 [163.22,-362.70],[241.03,-370],[243.57,-370.24],[243.61,-370.24],[311.26,-375.71],[324.91,-376.66],[440.23,-386.51],
] as const satisfies readonly XZ[];
/** Evaluate the original straight portions at an east coordinate. The road
 * radius usually differs from north displacement by <1.5cm here. Use the
 * measured tangent to project the pavement edge in that same ENU frame. */
export function ringAt(e:number,lateralM=0):XZ{
 const [before,first,west,east,checker,drive,end]=ringCentre;
 const [a,b]=e<first[0]?[before,first]:e<243.59?[first,west]:e<checker[0]?[east,checker]:e<drive[0]?[checker,drive]:[drive,end];
 const grade=(b[1]-a[1])/(b[0]-a[0]);
 return [e,a[1]+grade*(e-a[0])+lateralM*Math.hypot(1,grade)];
}
/** Rail/road snapshots are not static legal permissions. The northern pole
 * matched the back plate in the reverse approach, not the nearby zebra sign. */
export const ringWarning={position:[230.62,-365.25],yaw:99,tile:westTile,green:"3873433",
 childrenY:3.47,humpY:2.18,positionUncertaintyM:.78,witnesses:[ringWitnesses[0],ringWitnesses[1]],
} as const;
/** Assembled from relative sidewalk/lawn order and close photos, not botanical
 * surveys. Mature crowns have different levels and split-trunk silhouettes. */
export const ringTrees=[
 {id:"broad-home-verge",center:[261.1,-362.33],green:"3689464",height:7.05,eRadius:3.58,nRadius:3.18,firstLeaf:2.31,lean:[-.37,.18],form:"round",pinCount:2,toleranceM:1.5},
 {id:"autumn-roadside",center:[279.02,-369.05],green:"4708400",height:7.65,eRadius:2.94,nRadius:2.59,firstLeaf:2.43,lean:[.65,.44],form:"autumn",pinCount:2,toleranceM:1.2},
 {id:"young-gap-tree",center:[287.04,-369.67],green:"4708400",height:3.72,eRadius:1.07,nRadius:.91,firstLeaf:1.66,lean:[.16,.10],form:"light",pinCount:1,toleranceM:1.5},
 {id:"broad-eastern-crown",center:[294.18,-369.20],green:"4708400",height:7.48,eRadius:3.54,nRadius:3.14,firstLeaf:2.27,lean:[-.31,.45],form:"round",pinCount:2,toleranceM:1.7},
] as const;
export const ringLamps=[
 {id:"short-concrete",center:[261.1,-375.35],green:"2073299",height:5.81,arm:.67,uncertaintyM:1.25,pinCount:1},
 {id:"long-curved-arm",center:[286.73,-379.75],green:"2073299",height:7.31,arm:.83,uncertaintyM:1.17,pinCount:2},
] as const;
export const ringBushes=[
 {id:"north-lawn-west",center:[229.55,-358.7],green:"3689558",tile:westTile,size:1.28},
 {id:"north-lawn-east",center:[239.43,-359.74],green:"3689558",tile:westTile,size:.94},
 {id:"narrow-autumn-edge",center:[269.15,-367.61],green:"4708400",tile:eastTile,size:1.36},
] as const;
export const ringManhole={e:247.9,n:-368.64,radius:.309,witness:ringWitnesses[1],
 positionUncertaintyM:.7,visualOnly:true,
} as const;
/** Surface scuffing visible after/around the junction, not road paint or a
 * generated wetness event. Dimensions are approximate worn areas only. */
export const ringScuffs=[
 [[240.1,-1.77,.022],[241.88,-1.68,.29],[244.96,-1.65,.38],[247.80,-1.53,.19],[248.36,-1.48,.021]],
 [[250.04,-1.54,.023],[251.38,-1.51,.29],[253.77,-1.48,.32],[255.19,-1.46,.034]],
 [[257.52,-1.47,.018],[259.34,-1.45,.25],[262.34,-1.40,.27],[266.81,-1.36,.018]],
 [[244.36,-2.60,.035],[248.28,-2.53,.30],[250.76,-2.47,.11],[251.67,-2.45,.017]],
 [[253.42,-2.46,.025],[254.74,-2.43,.25],[256.37,-2.49,.19],[258.43,-2.42,.023]],
 [[253.1,-.88,.025],[257.62,-.94,.18],[261.2,-.98,.09],[266.5,-1.06,.019]],
 [[272.3,-.51,.034],[275.1,-.65,.067],[280.1,-.71,.021]],
] as const;
export const driveReturns=[
 [[235.6,-372.74],[236.12,-373.78],[236.91,-375.48],[237.43,-377.45]],
 [[246.94,-373.80],[245.62,-374.67],[244.82,-376.50],[244.31,-377.82]],
] as const satisfies readonly (readonly XZ[])[];
