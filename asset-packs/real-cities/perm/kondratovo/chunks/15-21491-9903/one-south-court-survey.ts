import type {XZ} from "../../../../construction/observed-model";

/** Exterior court between the already placed №1 (105867642) and №3.
 * Only the 2023 panorama epoch was used. The base anchors are approximate
 * two-or-more-view ray intersections in shared ENU metres, not cadastral pins. */
export const oneSouthCourtEvidence={
  key:"15/21491/9903",building:"105867642",
  walks:["5921515","18385726"],drives:["18978525","14816743"],
  stations:["1408447139_649042387_23_1691909443","1408447640_649042443_23_1691909444",
    "1408448839_649042511_23_1691909448","1408449913_649042488_23_1691909451",
    "1408450497_649042309_23_1691909453","1408450986_649042196_23_1691909455",
    "1408451505_649042107_23_1691909456"],
  year:2023,estimatedPositionErrorM:.90,
} as const;
export const oneSouthCourtCells=["x3-z-5","x4-z-5"] as const;
export type CourtCell=typeof oneSouthCourtCells[number];
export const oneSouthCourtObjects={
  swing:{at:[380.79,-440.38],theta:-.03,clearance:2.24},
  tower:{at:[388.34,-440.47],theta:0,clearance:1.75},
  seesaw:{at:[393.59,-444.23],theta:-.23,clearance:1.59},
  cubby:{at:[399.49,-443.53],theta:.08,clearance:1.03},
  sandbox:{at:[402.64,-441.32],theta:-.08,clearance:1.13},
  westSpruce:{at:[383.18,-437.84],theta:.44,clearance:2.15},
  eastSpruce:{at:[401.06,-438.20],theta:.12,clearance:1.74},
} as const satisfies Record<string,{at:XZ;theta:number;clearance:number}>;
/** Coverage of the visible earth only, clipped to conservative footprints
 * around two pockets. The original source has the sidewalks but not these
 * small beds. We do not extrapolate gravel or replace a drive/parking area. */
export const oneSouthCourtBeds=[
  {id:"west",ring:[[377.78,-438.70],[382.13,-437.38],[388.56,-437.33],[392.50,-438.07],[394.92,-440.12],[395.34,-444.93],
    [393.91,-445.46],[389.12,-445.28],[384.85,-445.64],[379.41,-445.07],[377.12,-443.56],[377.25,-440.62]]},
  {id:"east",ring:[[398.98,-440.83],[400.88,-440.08],[403.18,-439.93],[404.97,-440.73],[404.85,-442.61],
    [403.51,-444.87],[401.09,-445.13],[398.89,-444.86],[398.83,-442.36]]},
] as const satisfies ReadonlyArray<{id:string;ring:readonly XZ[]}>;
