import {geoPoint} from "../../../../coords";
import {solveParkingCentre,type PublicStreetView} from "../../../../construction/parking-observation";
import type {XYZ,XZ} from "../../../../../../construction/observed-model";

/** These two nodes come verbatim from the source line. All metric section offsets
 * follow its genuine bearing, not the position of a summer photo car. Positive d
 * is south/right when facing east along the mapped road. */
const W:XZ=[-224.20,-71.81],J:XZ=[-191.19,-74.35],n=Math.hypot(J[0]-W[0],J[1]-W[1]);
export const east:XZ=[(J[0]-W[0])/n,(J[1]-W[1])/n],right:XZ=[east[1],-east[0]],baseJ=J;
export const drivePoint=(u:number,d:number,y:number):XYZ=>[J[0]+u*east[0]+d*right[0],y,J[1]+u*east[1]+d*right[1]];
const capture=[
 {key:"B",station:"1408387421_649003663_23_1691911381",lon:56.099340,lat:57.976872,yaw:87,pitch:-6,hfov:57,w:356,h:186},
 {key:"C",station:"1408388459_649003719_23_1691911385",lon:56.099514,lat:57.976867,yaw:81,pitch:-6,hfov:57,w:356,h:186},
 {key:"D",station:"1408389574_649003786_23_1691911389",lon:56.099701,lat:57.976861,yaw:267,pitch:-6,hfov:57,w:356,h:186},
 {key:"E",station:"1408390523_649004202_23_1691911463",lon:56.099860,lat:57.976824,yaw:267,pitch:-13,hfov:87,w:494,h:320},
] as const;
export const mixedDriveSurvey={road:"19391052",crosses:"18975695",tile:"15/21490/9903",cell:"x-3-z-1",photos:capture,
 hardscape:{photoYear:2023,retainedCrossWidthM:[1.15,1.58],railHeightRangeM:[.59,.92],nativeRoadWidthM:4.2,
 notes:"The street cameras and the mapped centreline disagree laterally by several metres. The immutable road and junction place the section; profile, curve and gaps come from the public views. Neither the street nor any building moved."},
 curbPhotoSamples:[
  {station:capture[1].station,yaw:111,pitch:-15,hfov:85,image:[494,320],inner:[[180,145],[203,181],[223,207],[236,216],[291,221],[271,252]],outer:[[201,141],[228,158],[255,174],[291,200],[347,231]],uninterruptedWalkPairs:[[203,181,255,174],[223,207,291,200]]},
  {station:capture[3].station,yaw:267,pitch:-13,hfov:87,image:[494,320],inner:[[282,137],[288,152],[297,182],[302,205],[296,221],[285,235],[262,251],[223,266],[175,278],[114,281]],outer:[[257,141],[247,166],[238,198],[214,216],[172,229],[88,226]]},
 ]}as const;
type Key=typeof capture[number]["key"];
function sight(k:Key,px:number,py:number){const a=capture.find(v=>v.key===k)!;
 const view:PublicStreetView={...a,at:geoPoint(a.lon,a.lat)};return{view,px:(px+.5)*784/a.w-.5,py:239.5+(py-(a.h-1)/2)*784/a.w};}
const matches=[
 {id:"kondratovo-nw-mixed-drive-parallel-west",pixels:[["B",74,125],["D",289,105],["E",340,130]],front:"east"},
 {id:"kondratovo-nw-mixed-drive-parallel-east",pixels:[["B",142,79],["C",116,105],["E",422,141]],front:"west"},
]as const;
/** The same pair remains on the north side across separate 2023 street captures.
 * Triangulate the two silhouettes independently. Recover each longitudinal station
 * from that fit. Only the road-normal component is reconciled to the retained
 * map alignment. Keep BOTH positions so a later survey can remove this correction.
 * A historical unmarked pose is not an entitlement to park, so spawning is off. */
export const mixedDriveParking=matches.map(r=>{
 const opt=solveParkingCentre(r.pixels.map(([k,x,y])=>sight(k,x,y)));
 const [x,,z]=opt.position,u=(x-J[0])*east[0]+(z-J[1])*east[1],position=drivePoint(u,-3.29,0);
 const yawDegrees=(Math.atan2(east[0],east[1])*180/Math.PI+(r.front==="east"?360:540))%360;
 return {id:r.id,position,yawDegrees,source:opt.source,sourceRoad:mixedDriveSurvey.road,
  kind:"observed-unmarked-space"as const,access:"not-surveyed"as const,evidence:"opposing-parked-poses-seen-from-three-public-stations"as const,
  opticalCentre:opt.position,crossViewResidualM:opt.crossViewResidualM,angularSeparationDeg:opt.angularSeparationDeg,
  adjustmentM:Math.hypot(position[0]-x,position[2]-z),autoPlace:false as const,
  uncertainty:{alongRoadM:2.1,acrossRoadM:1.2,yawDegrees:15,sourceToOpticalAlignment:"retained-archive-line-not-surveyed"as const},
  footprintCheck:{lengthM:4.10,widthM:1.72},tile:mixedDriveSurvey.tile};
});
