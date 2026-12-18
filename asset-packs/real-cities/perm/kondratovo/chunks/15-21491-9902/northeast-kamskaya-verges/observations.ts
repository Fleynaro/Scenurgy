/** Registered public curb/footway intervals from the two September 2025
 * approaches to each crossing. Measure in the stable district ENU, not map
 * sheet pixels. Width/height are local approximations, not a curb survey. */
export type Side=-1|1;
export type Interval=readonly [startNorthM:number,endNorthM:number];
export interface Verge {
 readonly id:string;
 readonly crossingId:string;
 readonly side:Side;
 readonly section:Interval;
 readonly opening:Interval;
 /** From the road-side face of the curb out toward the mapped walk. */
 readonly widthM:number;
 readonly rail:readonly Interval[];
 readonly historicWalk:string|null;
 readonly witnesses:readonly [string,string];
}
export const kamskayaVergeRoadId="13565979";
/** Source action: maintain the existing 7.4 m main carriageway. This small
 * pin records the locally used centreline's vertices on its two source
 * sheets; test compares each row to the stream archive, not to the render. */
export const kamskayaVergeAxis=[
 [254.49,100.00],[251.51,121.61],[243.58,181.32],[243.54,181.32],[242.27,190.84],
 [242.10,192.00],[240.04,206.08],[238.14,216.55],[236.55,222.58],[230.88,244.05],
] as const;
const north=["1408434087_648976354_23_1759222475","1408434570_648979465_23_1759222471"]as const;
const south=["1408435435_648986157_23_1759222430","1408434976_648982710_23_1759222466"]as const;
/** Different sides visibly have different widths and gaps. Do not scatter
 * fences on unobserved lengths or close the lowered approach to a zebra. */
export const kamskayaVerges=[
 {id:"northWest",crossingId:"4954355",side:-1,section:[183.88,222.90],opening:[188.92,194.91],widthM:2.08,
  rail:[[195.50,221.34]],historicWalk:"5921727",witnesses:north},
 {id:"northEast",crossingId:"4954355",side:1,section:[179.92,213.14],opening:[188.92,195.31],widthM:1.98,
  rail:[[181.40,188.26]],historicWalk:"10074322",witnesses:north},
 {id:"southWest",crossingId:"4948630",side:-1,section:[107.38,118.98],opening:[113.50,118.98],widthM:1.87,
  rail:[[109.06,112.85]],historicWalk:"5921727",witnesses:south},
 {id:"southEast",crossingId:"4948630",side:1,section:[105.98,138.12],opening:[113.82,119.32],widthM:2.01,
  rail:[[106.65,113.05],[120.04,137.24]],historicWalk:null,witnesses:south},
] as const satisfies readonly Verge[];
