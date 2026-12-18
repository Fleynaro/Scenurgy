import type {XZ} from "../../../../../construction/observed-model";

/** Existing local archive distances. This recipe only resolves the south
 * public edge. Neither map axis is replaced, and the entrance to the
 * parcel across the pavement remains outside this model. */
export const branchWalkEvidence={
  sheet:"15/21491/9902",road:"7678982",drive:"2293576",
  lanes:6.5,
  stations:[
    "1408434898_648982036_23_1759222467","1408436944_648980431_23_1758789100",
    "1408439086_648978668_23_1758789095","1408441198_648976635_23_1758789091",
    "1408442230_648976992_23_1789968140","1408443369_648974378_23_1758789088",
  ],
  curbBreak:[77.0,82.08],
  railBreak:[73.66,87.10],
  end:103.30,
} as const;
export const branchArchiveAxis:readonly XZ[]=[
 [247.70,149.86],[252.78,150.81],[257.54,151.76],[262.30,153.35],[266.43,155.26],
 [276.90,162.87],[311.86,195.29],[327.72,211.48],[357.87,244.05],
];
export const branchDriveAxis:readonly XZ[]=[
 [320.43,184.50],[315.98,189.58],[311.86,195.29],[308.68,202.59],
];
/** Offset controls fit a single continuous strip, with a slight increase
 * away from the turn. No widths are cadastral measurements. */
export const branchWalkWidths=[
 [22.10,1.66],[30,1.83],[47,1.94],[63,1.95],[74.9,1.84],[84,1.97],[95,2.07],[103.3,1.83],
] as const;
