import type {XZ} from "../../../../construction/observed-model";

/** Archive road 13565979 is immutable. Values are local northing and
 * the visible centre-paint's east offset. 2.4 m nominal camera height;
 * comparable but not survey-grade independent planar projections. */
export const kamskayaGuidanceRoad="13565979";
export const guidanceOffset:[
 readonly [number,number], ...readonly (readonly [number,number])[]
]=[
 [129.8,1.10],[139.22,1.00],[152.70,.96],[165.05,1.00],[177.10,1.04],[187.30,1.10],
 [196.44,.85],[205.35,.90],[211.92,1.10],[221.08,.82],[229.35,.98],[243.80,1.14],
];
export const guidanceWitness={
 s105:"1408435435_648986157_23_1759222430",s139:"1408434976_648982710_23_1759222466",
 s146:"1408434898_648982036_23_1759222467",s171:"1408434570_648979465_23_1759222471",
 s202:"1408434087_648976354_23_1759222475",s232:"1408433437_648973379_23_1759222480",
 s242:"1408433162_648972379_23_1759222481",s264:"1408432530_648970145_23_1759222484",
} as const;
export type Witness=keyof typeof guidanceWitness;
export interface PaintRun {
 id:string;appearance:"solid"|"dash";ranges:readonly (readonly [number,number])[];
 witnesses:readonly Witness[];
}
/** First pass keeps only spans attributable to multiple public views.
 * The two colour zebras, speed-table paint and occluded approach gaps
 * are intentionally not painted over or extrapolated. Dash ends are
 * estimates reconstructed within *visibly striped* stretches. */
export const kamskayaGuidanceRuns=[
 {id:"southSolid",appearance:"solid",ranges:[[129.80,139.18]],witnesses:["s139","s146"]},
 {id:"southBroken",appearance:"dash",ranges:[
  [139.69,140.17],[140.65,141.12],[141.60,141.99],
  [144.43,144.90],[145.28,145.82],[146.15,146.64],[147.02,147.45],[147.92,148.39],[148.94,149.41],
  [149.74,150.14],[150.84,151.40],[151.67,152.19],[152.61,153.10],[153.52,154.02],
  [154.39,154.87],[155.23,155.71],[156.13,156.60],[156.98,157.41],
 ],witnesses:["s139","s146","s171"]},
 {id:"betweenTurns",appearance:"solid",ranges:[[158.23,165.09]],witnesses:["s146","s171"]},
 {id:"northApproachBroken",appearance:"dash",ranges:[
  [176.77,177.18],[177.55,178.06],[178.29,178.79],[179.22,179.58],[179.98,180.44],
  [180.78,181.23],[181.73,182.22],[182.60,183.17],[183.66,184.18],[184.63,185.21],[185.66,186.15],
 ],witnesses:["s171","s202"]},
 {id:"northExitSolid",appearance:"solid",ranges:[[196.42,200.31],[204.72,205.56],[211.62,215.28]],witnesses:["s171","s202","s232"]},
 {id:"westMouthBroken",appearance:"dash",ranges:[
  [218.66,219.16],[219.66,220.15],[220.64,221.14],[221.56,222.05],[222.66,223.11],
  [223.64,224.12],[224.62,225.18],[225.70,226.18],[226.66,227.16],[227.65,228.18],
  [228.68,229.19],[229.73,230.25],[230.77,231.31],[231.78,232.29],[232.84,233.35],[233.86,234.38],
  [234.90,235.42],[235.91,236.47],[236.94,237.42],[237.92,238.50],[238.92,239.45],
  [239.87,240.41],[240.87,241.38],[241.88,242.36],[242.88,243.37],
 ],witnesses:["s202","s232","s242","s264"]},
] as const satisfies readonly PaintRun[];

export type PoleNote={
 id:string;crossing:"4954355"|"4948630";enu:XZ;cell:"x2-z1"|"x2-z2";
 vehicleYaw:number;pedestrianYaw:number;signHeight:number;greenHeight:number;pedRedHeight:number;
 views:readonly Witness[];nearWalk:string;
};
export const kamskayaGuidancePoles=[
 {id:"northEast",crossing:"4954355",enu:[248.52,191.48],cell:"x2-z1",vehicleYaw:172.5,pedestrianYaw:263.5,signHeight:4.17,greenHeight:3.03,pedRedHeight:3.23,views:["s171","s202","s232"],nearWalk:"1705080"},
 {id:"northWest",crossing:"4954355",enu:[235.62,195.55],cell:"x2-z2",vehicleYaw:352.5,pedestrianYaw:83.5,signHeight:4.10,greenHeight:2.99,pedRedHeight:3.18,views:["s171","s202","s232"],nearWalk:"5921727"},
 {id:"southEast",crossing:"4948630",enu:[259.69,114.05],cell:"x2-z1",vehicleYaw:172,pedestrianYaw:263,signHeight:3.99,greenHeight:2.89,pedRedHeight:3.12,views:["s105","s139","s146"],nearWalk:"14224236"},
 {id:"southWest",crossing:"4948630",enu:[244.91,118.82],cell:"x2-z1",vehicleYaw:352,pedestrianYaw:83,signHeight:3.96,greenHeight:2.87,pedRedHeight:3.09,views:["s105","s139","s146"],nearWalk:"5921727"},
] as const satisfies readonly PoleNote[];
