import type {PlanPoint} from "../../../coords";
import {solveParkingCentre,type PublicStreetView} from "../../../construction/parking-observation";
/** Independently matched roofs in two public 2023 street views; the input coordinates refer to
 * local 384x235 rectilinear review prints. These are surveyed occupied patches, not legal or
 * painted bays. The year, GNSS alignment and uncertain kerbs forbid automatic vehicle placement. */
const pairs:readonly (readonly (readonly [string,number,number,number])[])[]=[
 [["1408414056_648989290_23_1691910514",44.02164,74.40025,41.64171],["1408414139_648987988_23_1691910517",44.84986,87.32002,134.68368]],
 [["1408414175_648987404_23_1691910519",45.20481,93.11164,47.76047],["1408414235_648986460_23_1691910522",45.79639,102.46734,124.22437]],
 [["1408414235_648986460_23_1691910522",45.79639,102.46734,64.39118],["1408414276_648985832_23_1691910524",46.21049,108.70447,122.07814]],
 [["1408414276_648985832_23_1691910524",46.21049,108.70447,49.20831],["1408414342_648984787_23_1691910527",46.86123,119.06257,135.36839]],
 [["1408414342_648984787_23_1691910527",46.86123,119.06257,68.49848],["1408414378_648984237_23_1691910528",47.21617,124.52006,121.89589]],
 [["1408414378_648984237_23_1691910528",47.21617,124.52006,56.16831],["1408414443_648983148_23_1691910620",47.86689,135.32366,145.14661]],
 [["1408414408_648983732_23_1691910530",47.51195,129.53204,44.50906],["1408414443_648982620_23_1691910622",47.86683,140.55839,135.26143]],
 [["1408414443_648982620_23_1691910622",47.86683,140.55839,69.70132],["1408414414_648982104_23_1691910624",47.57093,145.68174,117.21105]],
 [["1408414414_648982104_23_1691910624",47.57093,145.68174,57.12946],["1408414479_648981048_23_1691910628",48.22165,156.15121,138.83835]],
 [["1408414443_648981587_23_1691910626",47.86670,150.80510,47.77737],["1408414479_648980554_23_1691910630",48.22159,161.05182,127.30754]],
];
const readings:readonly (readonly [string,number,PlanPoint,PlanPoint,number])[]=[
 ["s-grey",0,[147,104],[115,124],273],
 ["s-white",0,[195,101],[174,108],273],
 ["s-wine",0,[251,113],[232,106],273],
 ["return-single",1,[206,111],[218,113],273],
 ["tree-pocket",2,[210,119],[201,120],273],
 ["far-burgundy",3,[160,105],[104,117],93],
 ["far-blue",3,[199,102],[166,112],93],
 ["far-silver",3,[246,107],[224,104],93],
 ["far-short",4,[162,111],[97,114],93],
 ["far-white",5,[199,112],[160,110],93],
 ["inner-red",5,[56,116],[207,124],3],
 ["inner-redtwo",6,[138,137],[259,141],3],
 ["outer-orange",7,[252,125],[219,126],93],
 ["outer-silver-square",7,[189,122],[149,124],93],
 ["outer-gray",7,[114,122],[47,128],93],
 ["inner-charcoal",7,[40,150],[310,153],3],
 ["inner-dark-hatch",8,[72,149],[246,142],3],
 ["outer-suv",9,[254,118],[244,103],273],
 ["inner-silver-van",9,[111,125],[298,161],3],
];
const native=(x:number,n:number,target:number)=>(x+.5)*target/n-.5;
function view(q:readonly [string,number,number,number]):PublicStreetView{return {station:q[0],at:[q[1],q[2]],yaw:q[3],pitch:-11,hfov:86};}
export const northCentralEightParkingSlots=readings.map(([id,k,a,b,yawDegrees])=>{
 const row=pairs[k]!,fix=solveParkingCentre([a,b].map(([x,y],j)=>({view:view(row[j]!),px:native(x,384,784),py:native(y,235,480)})));
 const onInnerRow=id.startsWith("inner-");
 return {id:"kondratovo-eight-apron-"+id,...fix,yawDegrees,tile:"15/21490/9902",sourceAreaId:"6515563",
  evidence:"parked-in-multiple-panoramas" as const,yawEvidence:onInnerRow?"observed facing along the fixed public lane":"observed facing across the paired parking courts",
  access:"clearance-review",autoPlace:false,footprintCheck:{lengthM:3.8,widthM:1.62,kind:"conservative-test-envelope" as const},
  uncertainty:{centreM:.95,headingDegrees:onInnerRow?18:24,boundaries:"No legal or painted bay is asserted. Clearances, especially at the kerb, remain unverified."}};
});
