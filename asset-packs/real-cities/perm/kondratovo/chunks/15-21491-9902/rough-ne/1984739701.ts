import {observedSouthSchoolWing} from "./1984739701-south";
import {observedNorthBlockFront,northBlockWitnesses} from "./1984739701-north";
import sourceCell from "../../../stream-data/cells/x3-z1.json";
import {roughNortheast} from "../../../rough-ne/shell";
/** Two-storey public exterior in three saved streetside views. The
 * west, north, and confirmed southwest face have coarse
 * colours, panel relief and a plausible broad glazing rhythm, with no interiors, private paths or access points. */
const upper=[.067,.151,.239,.323,.406,.498,.586,.670,.766,.857,.925];
export const house=roughNortheast(sourceCell,{
 id:"1984739701",class:"public",boundary:"inside",numbers:[],residentialParts:[],
 stations:["1408435435_648986157_23_1759222430","1408435835_648989021_23_1759222424","1408434976_648982710_23_1759222466"],
 secondaryStations:northBlockWitnesses,
 fronts:[
  observedNorthBlockFront, observedSouthSchoolWing,
  {part:"1984739701",edge:3,finish:"warmBrick",bands:[
   ["westContinuousYellowBand","mustardPanel",.013,.987,2.53,2.87,.043],
   ["westAccentOrange","storeOrange",.095,.133,.18,5.92,.099],
   ["westAccentBlue","darkBlue",.352,.391,.18,5.92,.086],
   ["westAccentOrange","storeOrange",.708,.747,.18,5.92,.104],
   ["westAccentBlue","darkBlue",.875,.907,.18,5.92,.086],
   ...upper.map((u,i)=>["westGlazing"+i,"glass2",u-.019,u+.019,3.61,5.04,.024] as const),
   ...upper.filter((_,i)=>i!==3&&i!==8).map((u,i)=>["westLowerGlazing"+i,"smokeGlass",u-.018,u+.018,.93,2.34,.024] as const),
  ]},
 ],
});
