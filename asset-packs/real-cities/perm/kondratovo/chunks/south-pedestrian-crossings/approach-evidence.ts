import type {XZ} from "../../../../construction/observed-model";

/** Horizontal coordinate frame: archive 13565979 points in ENU metres.
 * The middle vertex is measured chainage 0; a paint offset is positive to
 * the left of the southeast-directed source road, never an axis edit. */
export const approachRoad=[
 [349.65,-140.72],[390.33,-189.92],[416.68,-225.83],
] as const satisfies readonly XZ[];
export const approachSourceTile="15/21491/9903";
export const approachSnapshot={
 date:"2025-09-15",
 roads:["13565979","3495707"],
 stations:[
  "1408449591_649016249_23_1759222386","1408447664_649013880_23_1759222390",
  "1408451410_649018708_23_1759222383","1408450235_649012971_23_1759224409",
  "1408445624_649011477_23_1759222393",
 ],
 // Earlier nearby viewpoints capture courtyard faces and the side access,
 // not the same painted spans. They are unsuitable for filling 2025 gaps.
 comparison:"2023-08-15: not registered to these same visible road fixtures; do not mix with the selected 2025 road scene.",
} as const;
type Run=Readonly<{
 id:string;start:number;end:number;left0:number;left1:number;width:number;
 dash?:readonly [lengthM:number,periodM:number];
}>;
/**
 * Selected visible runs only; metres along and lateral to the fixed archive.
 * Dashed repeat / end caps approximate partially worn boundaries in 2025.
 * Nothing here extrapolates lane count to an unseen street beyond the photo.
 */
export const approachRuns=[
 {id:"north.inner",start:-21.8,end:-3.8,left0:1.61,left1:1.24,width:.127,dash:[.79,1.73]},
 {id:"north.outer",start:-20.3,end:-3.9,left0:-1.59,left1:-2.01,width:.115,dash:[.58,1.78]},
 {id:"flowers.pairedSolid",start:-52.05,end:-41.62,left0:1.39,left1:2.02,width:.105},
 {id:"flowers.pairedDash",start:-52.05,end:-41.62,left0:1.64,left1:2.27,width:.107,dash:[1.22,2.19]},
 {id:"south.innerAhead",start:4.70,end:8.44,left0:1.55,left1:1.77,width:.132},
 {id:"south.innerBehind",start:9.03,end:19.65,left0:1.78,left1:2.06,width:.132},
 {id:"south.outerAhead",start:5.34,end:8.44,left0:-1.53,left1:-1.32,width:.112},
 {id:"south.outerBehind",start:9.03,end:19.10,left0:-1.29,left1:-1.08,width:.112},
 {id:"south.followingDashes",start:22.3,end:36.25,left0:1.53,left1:1.35,width:.130,dash:[1.22,2.28]},
 {id:"south.taper",start:21.78,end:36.46,left0:-2.91,left1:.25,width:.113},
] as const satisfies readonly Run[];
export const approachStopBar={s:8.76,dMin:-.99,dMax:4.82,width:.45} as const;
export const approachArrows=[
 {id:"flowers.ahead",s:-48.42,d:2.83,length:2.36,kind:"straight"},
 {id:"south.aheadBranch",s:16.43,d:3.62,length:2.82,kind:"branch"},
 {id:"south.offsetTurn",s:16.79,d:.45,length:2.96,kind:"turn"},
] as const;
type Guard=Readonly<{
 id:string;anchor:string;points:readonly [XZ,XZ,...XZ[]];joints:readonly number[];
 postM:number;base:number;behindM:number;sourceCount:number;approxPositionM:number;
}>;
/** Guardrails on ordinary public road edges, not a site-specific security
 * perimeter. Endpoints and runs are matched to street views and surveyed
 * civilian map features; the typical panel spacing is an estimate. */
export const approachGuards=[
 {id:"kama.westLawn",anchor:"3873338",points:[[372.08,-178.75],[377.45,-185.05],[382.60,-191.09]],joints:[4,4],
  postM:.86,base:.004,behindM:0,sourceCount:2,approxPositionM:1.15},
 {id:"kama.shopWalk",anchor:"10070966",points:[[361.55,-147.0],[363.38,-150.23],[365.15,-152.82]],joints:[2,2],
  postM:.82,base:.052,behindM:.74,sourceCount:1,approxPositionM:1.3},
 {id:"central.cafeEdge",anchor:"3495707",points:[[382.98,-164.23],[386.42,-162.61],[389.30,-161.41],[392.65,-160.30]],
  joints:[2,2,2],postM:.78,base:.052,behindM:.96,sourceCount:2,approxPositionM:1.6},
] as const satisfies readonly Guard[];
