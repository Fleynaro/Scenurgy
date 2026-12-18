/** Existing archive geometry, not a second road graph. Width here matches
 * the ordinary renderer's cls=6 ribbon. Stations are in district metres. */
export const cornerFrontSource = {
 tile:"15/21491/9902",ownerCell:"x2-z1",road:"13565979",branch:"7678982",walkWest:"5921727",
 walkWestLink:"18383895",walkEast:"10074322",grassWest:"3836221",grassEast:"3873239",
 witnesses:[
  "1408434898_648982036_23_1759222467",
  "1408436944_648980431_23_1758789100",
  "1408434570_648979465_23_1759222471",
  "1408434976_648982710_23_1759222466",
 ],
} as const;

/** The visible western roadside paving joins the mapped diagonal footway
 * near northing 151. Keep endpoints and local widths distinct. No rail
 * beyond the clearly visible start/end is extrapolated. */
export const westWalkPins:readonly (readonly [north:number,width:number])[] = [
 [138.2,1.52],[143.91,1.67],[147.9,1.85],[150.81,2.01],[154.3,1.86],[159.4,1.72],[168.6,1.59],
];
export const westRailInterval= [139.35,156.8] as const;
/** Rail shoe centre distances measured along existing curb curves.
 * Leave open tie/pavement ends; the photographs do not show rail across
 * the turn branch carriageway or a second barrier along the wire fence. */
export const turnRailApprox = [
 {id:"northArc",start:0.51,endGap:1.55,offset:.29},
 {id:"southArc",start:1.32,endGap:.79,offset:.33},
] as const;
