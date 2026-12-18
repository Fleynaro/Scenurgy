import type {XZ} from "../../../../../construction/observed-model";

/** Four archived public viewpoints of the open western T. The short
 * west spur has other owners farther from Kamskaya; do not extend there. */
export const westMouthSource={
 cell:"x2-z2",archiveSheet:"15/21490/9902",main:"13565979",side:"3495268",walk:"5921727",
 witnesses:[
  "1408433437_648973379_23_1759222480","1408433162_648972379_23_1759222481",
  "1408430955_648972346_23_1759223445","1408432530_648970145_23_1759222484",
 ],
} as const;
export type Frame={curb:XZ;merge:XZ;walkM:number};
const z0=222.90;
const slope=(230.88-236.55)/(244.05-222.58);
export const joinedSection={slope,z:z0,foot:3.725,back:3.875,walk:2.08} as const;
const firstX=236.55+(z0-222.58)*slope-joinedSection.foot*Math.hypot(1,slope);
/** Curb, support for the worn asphalt fillet, width to the grassy outer
 * edge of the walk. The last pin stops on the original corner/frontage,
 * not at the end of the service road, inside the NW/SW workers' zones.
 * Ground calibration is approximate around the flare (not survey data). */
export const westMouthSurvey=[
 {curb:[firstX,z0], merge:[232.69,z0], walkM:2.08},
 {curb:[231.87,225.74],merge:[232.00,225.74],walkM:1.96},
 {curb:[231.02,228.38],merge:[231.47,228.50],walkM:1.92},
 {curb:[230.18,230.86],merge:[230.92,231.03],walkM:1.87},
 {curb:[228.55,233.02],merge:[230.40,233.84],walkM:1.82},
 {curb:[226.20,235.13],merge:[229.84,237.07],walkM:1.88},
 {curb:[223.60,236.57],merge:[229.04,239.69],walkM:1.96},
 {curb:[221.17,237.03],merge:[224.34,240.07],walkM:1.92},
 {curb:[218.65,236.94],merge:[219.34,239.01],walkM:1.77},
 {curb:[216.90,236.76],merge:[216.96,237.20],walkM:1.69},
] as const satisfies readonly Frame[];
