import type {Survey,XYZ} from "../../../../../../construction/observed-model";

/** The map label alone does not provide three bays. Three separate parked
 * positions were matched across opposing public views in the unpainted strip.
 * Do not turn the fourth car, partly longitudinal in the driveway, into a slot. */
const groups={
 west:["1408411771_649026186_23_1691909084","1408411932_649024390_23_1691909080","1408411807_649025636_23_1691909082","1408411998_649023783_23_1691909079"],
 north:["1408411932_649024390_23_1691909080","1408411998_649023244_23_1691909077","1408411837_649025063_23_1691909081","1408412093_649022065_23_1691909074"],
};
// Preserve each ray-fit separately from the conservative parked pose. Two estimated
// roof centres were 0.1–0.3 m too far into the mapped driving ribbon for a
// 3.8 m vehicle; shift only the virtual pose, well inside the observation error.
export const scCourtParkingSlots=[
 {id:"kondratovo-court-645729-south",photoCentreE:25.60,position:[25.60,.025,-281.19] as XYZ,source:groups.west,residualM:.51},
 {id:"kondratovo-court-645729-centre",photoCentreE:25.86,position:[26.02,.025,-275.34] as XYZ,source:[...groups.west.slice(2),...groups.north.slice(1,3)],residualM:1.48},
 {id:"kondratovo-court-645729-north",photoCentreE:26.11,position:[26.43,.025,-270.27] as XYZ,source:groups.north,residualM:1.36},
].map(slot=>({...slot,tile:"15/21490/9903",sourceAreaId:"645729",road:"7084717",yawDegrees:90,date:"2023-08",
 evidence:"parked-in-several-public-street-views" as const,yawEvidence:"Transverse to the source lane, visible noses toward the public playground strip; no painted individual boundaries.",
 access:"clearance-review" as const,autoPlace:false,uncertainty:{centreM:1.7,headingDegrees:12},
 footprintCheck:{lengthM:3.8,widthM:1.62,kind:"conservative-test-envelope" as const},
}));
/** Exact east edge of the original class-8 ribbon along its straight first
 * segment; offset is perpendicular to the actual oblique path, not map X. */
export function courtDriveEdge(z:number) {
 const x=19.06+(z+311.28)*4.76/60.35;return x+2.10*Math.hypot(4.76,60.35)/60.35;
}
const westFence=(z:number)=>26.9+(z+303)*.057;
const samples=[[-286.85,0],[-284.94,.97],[-281.45,1],[-273.30,1],[-268.66,.97],[-266.25,0]] as const;
export function drawScCourtApron(s:Survey) {
 const edge=(z:number,t:number)=>courtDriveEdge(z)+(westFence(z)-.18-courtDriveEdge(z))*t;
 for(let i=1;i<samples.length;i++){
  const [a,t]=samples[i-1]!,[b,u]=samples[i]!;
  // Exactly beside, not a second surface inside, the original road. Unlike
  // a pre-painted urban parking template, these irregular pockets get no lines.
  s.quad("sc.court2047304150.unmarkedBays","observedUnmarkedParkingApron","roadWingTarmac",
   [courtDriveEdge(a),.024,a],[edge(a,t),.024,a],[edge(b,u),.024,b],[courtDriveEdge(b),.024,b],[0,1,0]);
 }
}
