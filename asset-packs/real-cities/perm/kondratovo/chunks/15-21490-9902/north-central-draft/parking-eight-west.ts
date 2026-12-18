import {solveParkingCentre,type PublicStreetView} from "../../../construction/parking-observation";
const view:readonly PublicStreetView[]=[
 {station:"1408409850_648990065_23_1759223876",at:[2.307591,66.714978],yaw:15.57725,pitch:-5,hfov:62},
 {station:"1408410017_648986932_23_1759223872",at:[3.964291,97.789236],yaw:61.82802,pitch:-5,hfov:98},
 {station:"1408410214_648983698_23_1759223867",at:[5.916805,129.865892],yaw:167.20461,pitch:-5,hfov:62},
 {station:"1408410214_648983698_23_1759223867",at:[5.916805,129.865892],yaw:20.35214,pitch:-5,hfov:62},
 {station:"1408410399_648980599_23_1759223863",at:[7.750955,160.606023],yaw:153.86564,pitch:-5,hfov:98},
 {station:"1408410584_648977455_23_1759223858",at:[9.585076,191.791665],yaw:175.11446,pitch:-5,hfov:62},
 {station:"1408410399_648980599_23_1759223863",at:[7.750955,160.606023],yaw:19.29285,pitch:-5,hfov:62},
 {station:"1408410584_648977455_23_1759223858",at:[9.585076,191.791665],yaw:151.58125,pitch:-5,hfov:98},
 {station:"1408410817_648974322_23_1759223477",at:[11.892502,222.865934],yaw:175.55548,pitch:-5,hfov:62},
 {station:"1408410017_648986932_23_1759223872",at:[3.964291,97.789236],yaw:113.00000,pitch:-11,hfov:87}
];
interface Observation{pocket:number;name:string;yaw:number;directed:boolean;rays:readonly (readonly[number,number,number])[]}
const observations:readonly Observation[]=[
 {pocket:0,name:"south-01",yaw:88,directed:true,rays:[[0,197,97],[1,292,131],[2,207,98]]},
 {pocket:0,name:"south-02",yaw:90,directed:true,rays:[[0,188,96],[1,213,122],[2,200,101]]},
 {pocket:0,name:"south-03",yaw:271,directed:true,rays:[[0,183,96],[1,175,122],[2,194,101]]},
 {pocket:0,name:"south-04",yaw:91,directed:false,rays:[[1,142,119],[2,184,102]]},
 {pocket:0,name:"south-05",yaw:90,directed:false,rays:[[1,112,117],[2,175,105]]},
 {pocket:1,name:"middle-01",yaw:269,directed:true,rays:[[3,296,114],[4,213,106]]},
 {pocket:1,name:"middle-02",yaw:91,directed:true,rays:[[3,243,108],[4,200,112]]},
 {pocket:1,name:"middle-03",yaw:88,directed:false,rays:[[3,214,106],[4,188,113]]},
 {pocket:1,name:"middle-04",yaw:87,directed:true,rays:[[3,179,101],[4,93,126]]},
 {pocket:1,name:"middle-05",yaw:90,directed:true,rays:[[3,163,101],[4,26,137]]},
 {pocket:2,name:"north-01",yaw:90,directed:true,rays:[[7,166,118],[8,195,114]]},
 {pocket:2,name:"north-02",yaw:90,directed:false,rays:[[6,185,101],[7,193,118]]},
 {pocket:2,name:"north-03",yaw:92,directed:false,rays:[[6,212,105],[7,213,113]]},
 {pocket:2,name:"north-04",yaw:89,directed:true,rays:[[6,241,108],[7,227,109]]},
 {pocket:0,name:"south-06",yaw:90,directed:true,rays:[[0,209,94],[9,206,105],[2,214,99]]},
 {pocket:0,name:"south-07",yaw:91,directed:true,rays:[[1,88,114],[2,165,104]]},
 {pocket:0,name:"south-08",yaw:90,directed:true,rays:[[1,68,113],[2,145,110]]}
];
const fullFits=new Set(["south-01","south-02","south-03","south-04","south-05","south-06","south-07","middle-02","middle-03","middle-04","north-03"]);
const native=(p:number,from:number,to:number)=>(p+.5)*to/from-.5;
const lawn=["2073059","3873101","4708161"] as const;
/** Static virtual ground anchors for visually occupied *unmarked* public parking.
 * Fits are not a dated vehicle database: no make, registration, identity, photo
 * or vehicle mesh is stored. Links between views use silhouette and order in
 * three separate pockets. Do not equate 17 occupied points to total capacity.
 * Positive/local Z is north, yaw clockwise. When a roof/rear is occluded the
 * long axis is clear even though its 180-degree sign needs a future review. */
export const eightWestFrontageParkingSlots=observations.map(o=>{
 const f=solveParkingCentre(o.rays.map(([i,u,v])=>({view:view[i]!,px:native(u,384,784),py:native(v,235,480)})));
 const n=f.position[2],axis=n<136.2?(.89+(7.91-.89)*(n-12)/124.2):(7.91+(11.76-7.91)*(n-136.2)/85.11);
 const gap=f.position[0]-axis-3.25;
 return {id:"kondratovo-eight-west-"+o.name,...f,yawDegrees:o.yaw,headingPolarityReviewed:o.directed,
  tile:"15/21490/9902",sourceAreaId:"11852634",pocketBorderId:lawn[o.pocket]!,
  evidence:"parked-in-multiple-panoramas" as const,observationYear:2025,
  yawEvidence:o.directed?"stationary row, visible end and long axis":"long axis only; front/rear sign needs review",
  access:"clearance-review",autoPlace:false,footprintWithinSurfacedPocket:fullFits.has(o.name),
  registration:fullFits.has(o.name)?"estimated envelope lies within pictured hardscape; current use unverified":"centre inside pictured pocket; conservative envelope overlaps its edge",
  approxCentreToRoadEdgeM:Math.round(gap*100)/100,footprintCheck:{lengthM:3.8,widthM:1.62,kind:"conservative-test-envelope" as const},
  uncertainty:{centreM:1.1,headingDegrees:o.directed?23:180,boundaries:"No legal boundary or marked stall is asserted. Do not extrapolate into the gap between parked clusters."}};
});
