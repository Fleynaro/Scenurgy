import {geoPoint,type PlanPoint} from "../../../../coords";
import {sameHeightHeading,solveParkingCentre,type PublicStreetView} from "../../../../construction/parking-observation";

/** Local evidence is a reproducible projection and ray correspondence, not an
 * embedded panorama. +X east/+Z north; the actual building/road NEVER moves. */
const archive={
 D:["1408389574_649003786_23_1691911389",56.099701,57.976861],
 E:["1408390523_649004202_23_1691911463",56.099860,57.976824],
 F:["1408390553_649003685_23_1691911462",56.099865,57.976870],
 G:["1408390583_649003135_23_1691911460",56.099870,57.976919],
 S:["1408390493_649004718_23_1691911465",56.099855,57.976778],
}as const;
const frame=(k:keyof typeof archive,yaw:number,pitch:number,hfov:number,w=410,h=260)=>{
 const [station,lon,lat]=archive[k];const view:PublicStreetView={station,at:geoPoint(lon,lat),yaw,pitch,hfov};
 return {view,w,h};};
const D=frame("D",108,0,20),Dw=frame("D",105,-7,68,430,278),E=frame("E",105,-1,33),Ew=frame("E",131,-13,70),
 F=frame("F",121,-1,35),G=frame("G",138,-1,35),S=frame("S",78,-1,35),Sw=frame("S",70,-8,92,430,278);
type Frame=typeof D;
function pixel(f:Frame,x:number,y:number):PlanPoint{return[(x+.5)*784/f.w-.5,239.5+(y-(f.h-1)/2)*784/f.w];}
const sight=(f:Frame,x:number,y:number)=>{const [px,py]=pixel(f,x,y);return{view:f.view,px,py};};
export const eastApronSurvey={road:"19391052",crosses:"18975695",tile:"15/21490/9903",cell:"x-2-z-1",
 stations:Object.values(archive).map(v=>v[0]),rearWallSource:"105867266",northNotchSource:"3689586",southKerbSource:"1850473",
 corner:{survey:[-172.11,-83.56]as PlanPoint,optical:solveParkingCentre([sight(S,386,58),sight(F,199,52),sight(E,239,55),sight(G,125,76)])},
 enclosure:{masonryWings:2,openTo:"south",back:"pale-sheet-screen",covered:false,bins:3},
 photographYear:2023,notes:"An unpainted paved apron, two brick wings, pale rear screen and public bins. The corner of the original ochre exterior anchors the common photo-to-map correction. Captures do not document present-day parking permissions."}as const;
const c=eastApronSurvey.corner,dx=c.survey[0]-c.optical.position[0],dz=c.survey[1]-c.optical.position[2];
const whiteAngle=sameHeightHeading(E.view,pixel(E,288,228),pixel(E,148,231));
const suvAngle=sameHeightHeading(Ew.view,pixel(Ew,282,171),pixel(Ew,174,225));
/** A white sedan and a dark SUV are separately visible by their roof centres.
 * Behind them the roofs overlap, but each of the two remaining front lamps is
 * visible separately from THREE street stations. Keep the lamp-to-centre offset
 * explicit, rather than picking two arbitrary adjacent car-size grid cells. */
const poses=[
 {k:"west",p:[sight(Sw,210,160),sight(Ew,224,116),sight(Dw,304,126)],method:"roof"as const,angle:suvAngle,l:4.03},
 {k:"near",p:[sight(S,280,162),sight(F,257,149),sight(E,224,162),sight(G,217,138),sight(Dw,236,115)],method:"roof"as const,angle:whiteAngle,l:4.11},
 {k:"middle",p:[sight(F,145,170),sight(E,116,196),sight(D,108,217)],method:"near-front-lamp"as const,angle:whiteAngle,l:3.98},
 {k:"far",p:[sight(F,90,168),sight(E,83,184),sight(D,66,212)],method:"near-front-lamp"as const,angle:whiteAngle,l:4.03},
]as const;
export const northwestEastApronParking=poses.map(s=>{
 const optical=solveParkingCentre(s.p),r=s.angle*Math.PI/180,edge=s.method==="near-front-lamp",forward=edge?-1.57:0,right=edge?.68:0;
 const x=optical.position[0]+forward*Math.sin(r)+right*Math.cos(r),z=optical.position[2]+forward*Math.cos(r)-right*Math.sin(r);
 return {id:"kondratovo-nw-east-apron-"+s.k,position:[x+dx,0,z+dz]as const,yawDegrees:s.angle,sourceRoad:eastApronSurvey.road,
  kind:"observed-unmarked-space"as const,access:"not-surveyed"as const,autoPlace:false as const,evidence:s.method,
  source:optical.source,opticalLandmark:optical.position,opticalCentre:[x,0,z]as const,crossViewResidualM:optical.crossViewResidualM,
  angularSeparationDeg:optical.angularSeparationDeg,adjustmentM:Math.hypot(dx,dz),uncertainty:{positionM:edge?1.35:1.00,yawDegrees:edge?24:14,
   heading:edge?"aligned with the observed row; individual wheels obscured":"matching wheel centres at street level"},
  footprintCheck:{lengthM:s.l,widthM:1.70},tile:eastApronSurvey.tile};});
