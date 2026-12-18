import type {PublicAsphaltSpeedTable} from "../../15-21490-9902/northeast-kamskaya-hump";

/** Unmodified 7.4m main road from the x2-z0 packet, N to S. The other
 * two IDs are existing and remain open. Local surface shapes approximated
 * by comparing opposite public exterior photographs, not a land survey. */
export const schoolShoulderAxis=[[255.04,96],[258.82,68.57],[269.39,0]] as const;
export const schoolFront={
 cell:"x2-z0",main:"13565979",roadWidth:7.4,
 westDrive:"15231284",eastDrive:"14816660",
 mappedWalks:["10074342","1705067","5921727"],
 eastKerb:[16.5,74.18],eastRail:[17.06,72.88],
 views:{
  south:"1408436730_648995050_23_1759222416",
  southTable:"1408436270_648991985_23_1759222420",
  northTable:"1408435835_648989021_23_1759222424",
  north:"1408435435_648986157_23_1759222430",
  earlierWest:"1408435161_648990682_23_1691911186",
 },
 post:[
  {id:"southApproach",enu:[266.22,65.41],yaw:169.8},
  {id:"northApproach",enu:[252.83,66.94],yaw:351.6},
 ],
} as const;

/** The pale checks are visibly worn and not a zebra crossing. Lay the
 * small asphalt rise across the existing drive, south of the entrance.
 * Dimensions/height are visual approximations and do not affect physics. */
export const schoolSpeedTable={
 id:"kondratovo.ne.schoolFront.table",center:[258.47,71.88],
 direction:[-.137,.9905700],widthM:7.12,depthM:3.98,
 flatHalfDepthM:1.55,halfEdgeTaperM:.17,heightApproxM:.062,datum:.027,
} as const satisfies PublicAsphaltSpeedTable;
