import {geoPoint,type PlanPoint} from "../../coords";
import {solveParkingCentre,sameHeightHeading,type PublicStreetView,type Sight} from "../../construction/parking-observation";
/** Ordinary public curb, not an establishment's private/campus parking. Positions here are
 * visual pose estimates for observed independently matching stationary objects. Moving/red
 * vehicles on the opposite through lane, pedestrians and unverified empty gaps are excluded.
 * The unmarked apron has NO surveyed parking-box boundaries, so use the supplied envelope
 * for collision checking, never as a claim of painted or legal rectangles. */
const a=geoPoint(56.103061,57.977484),n=geoPoint(56.103046,57.977230),c=geoPoint(56.103001,57.976955);
const make=(station:string,at:PlanPoint,yaw:number,pitch:number,hfov:number):PublicStreetView=>({station,at,yaw,pitch,hfov});
const A="1408409618_648996791_23_1759223974",N="1408409528_648999643_23_1759225575",C="1408409260_649002731_23_1759225568";
const views={a:make(A,a,207,-6,33),am:make(A,a,195,-4,29),n:make(N,n,325,-6,51),
 nm:make(N,n,275,-12,78),nw:make(N,n,315,-6,94),sw:make(N,n,250,-7,90),c:make(C,c,343,-3,31)};
type Key=keyof typeof views;type Mark=readonly [Key,number,number];
function at(points:readonly Mark[]):Sight[]{return points.map(([key,px,py])=>({view:views[key],px,py}));}
// The independently archived edge of the pedestrian path 14280480 bends southward.
// In the second observed position the long-axis wheel pair is obscured; face the
// actual path normal toward the building, not a blanket global angle for all parking.
const westFacingCurbNormal=(Math.atan2(-47.017,3.095)*180/Math.PI+360)%360;
const records:readonly {key:string;points:readonly Mark[];wheel?:readonly [Key,PlanPoint,PlanPoint];lawnReview?:true}[]=[
 {key:"north-tip",points:[["a",452,204],["n",447,246],["c",655,210]],wheel:["a",[381,277],[574,257]],lawnReview:true},
 {key:"north-inner",points:[["a",388,160],["n",326,211]]},
 {key:"middle-north",points:[["a",322,159],["n",128,239]],wheel:["nw",[338,283],[298,261]]},
 {key:"middle-south",points:[["am",419,188],["nm",132,218],["c",515,230]],wheel:["sw",[385,283],[424,255]]},
 {key:"south-end",points:[["sw",174,234],["c",321,237],["am",391,184]],wheel:["c",[389,291],[239,277]]},
];
export const northParkingSlots=records.map(r=>{
 const v=solveParkingCentre(at(r.points)),w=r.wheel,yawDegrees=w?sameHeightHeading(views[w[0]],w[1],w[2]):westFacingCurbNormal;
 return {id:"karl-marx-north-bay-"+r.key,...v,yawDegrees,
   tile:"15/21490/9902",sourceAreaId:"540457",evidence:"parked-in-multiple-panoramas" as const,
   yawEvidence:w?"observed wheel-pair on a common-height plane, direction toward nose":"normal to archive sidewalk 14280480; nose faces frontage",
   access:r.lawnReview?"clearance-review":"ordinary",autoPlace:!r.lawnReview,
   footprintCheck:{lengthM:3.8,widthM:1.62,kind:"conservative-test-envelope" as const},
   uncertainty:{centreM:.75,headingDegrees:w?16:20,boundaries:"unmarked; individual legal extent not surveyed"}};
});
