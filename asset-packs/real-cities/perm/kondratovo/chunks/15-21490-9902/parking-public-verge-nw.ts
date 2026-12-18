import {geoPoint,type PlanPoint} from "../../coords";
import {solveParkingCentre,sameHeightHeading,type PublicStreetView,type Sight} from "../../construction/parking-observation";

/** Historical observations on the public street verge, not current occupancy, a stall
 * inventory, or a right to park on the adjoining premises. Three independent public
 * views agree here; no people, imagery, vehicles or regular grid is part of the asset. */
const poses=[
 ["1408387588_648995219_23_1691910163",56.099368,57.977624,56.0184],
 ["1408389419_648994949_23_1691910157",56.099675,57.977648,-66.6273],
 ["1408387463_648996364_23_1691910168",56.099347,57.977522,31.1798],
] as const;
const views:PublicStreetView[]=poses.map(([station,lon,lat,yaw])=>({station,at:geoPoint(lon,lat),yaw,pitch:-9,hfov:67}));
const specs=[
 {id:"kondratovo-nw-verge-west",centres:[[246,228],[465,218],[349,193]],leading:[[331,243],[359,230],[379,196]],side:0,rear:[139,268],front:[259,294]},
 {id:"kondratovo-nw-verge-east",centres:[[353,223],[516,253],[418,199]],leading:[[418,244],[387,274],[444,198]],side:1,rear:[609,286],front:[451,300]},
] as const;
const fit=(pixels:readonly PlanPoint[])=>solveParkingCentre(pixels.map(([px,py],i):Sight=>({view:views[i]!,px,py})));
export const northwestPublicParkingSlots=specs.map(r=>{
 const centre=fit(r.centres), leading=fit(r.leading),yawDegrees=sameHeightHeading(views[r.side]!,r.rear,r.front);
 // The axis from the independently projected front to the independently fitted centre
 // checks the sign and rejects an accidental 180-degree reversal of the wheel pair.
 const [x,,z]=centre.position,[fx,,fz]=leading.position,frontHeading=(Math.atan2(fx-x,fz-z)*180/Math.PI+360)%360;
 return {id:r.id,...centre,yawDegrees,frontHeading,tile:"15/21490/9902",sourceAreaId:"2195638",
  kind:"observed-unmarked-space" as const,access:"not-surveyed" as const,
  evidence:"stationary-in-three-public-panoramas" as const,
  footprintCheck:{lengthM:3.8,widthM:1.70,kind:"conservative-test-envelope" as const},
  uncertainty:{centreM:.85,headingDegrees:12,boundaries:"No painted or official space extent asserted."}};
});
