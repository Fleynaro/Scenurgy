/** The two revisions are drawn from the same archived rings. Never write any
 * visual estimate back to a tile, a navigation record, or the archived source. */
export type HeightMode = "panorama" | "archive";
export const selectedHeightMode = (v: unknown): HeightMode => v === "archive" ? "archive" : "panorama";

export interface RoofObservation {
  readonly station: string;
  /** Median of stable sky/roof silhouette rays, not an individual GNSS reading. */
  readonly roofM: number;
}
export interface CalibratedRoof {
  readonly evidence: "multi-panorama-silhouette";
  readonly sourceHeightM: number;
  readonly visualHeightM: number;
  readonly workingRangeM: readonly [number, number];
  readonly compared: readonly RoofObservation[];
}
export type HeightSurvey = Readonly<Record<string, CalibratedRoof>>;
type RoofReading = CalibratedRoof | {
  readonly evidence: "archive-only";
  readonly sourceHeightM: number;
  readonly visualHeightM: number;
};

/** Named independent locations, not different zooms of the same photograph. No
 * underlying pixels or archived image blobs are part of the model. */
const O = "1408409618_648996791_23_1759223974";
const N = "1408409528_648999643_23_1759225575";
const C = "1408409260_649002731_23_1759225568";
const D = "1408409051_649005527_23_1759225562";
const E = "1408411395_649009804_23_1759224159";
const F = "1408408938_649008828_23_1759225556";
const G = "1408408729_649012196_23_1759225547";
const Q = "1408409498_648995803_23_1759223886";
function photo(sourceHeightM:number, visualHeightM:number, workingRangeM:readonly [number,number],
    stations: readonly (readonly [string,number])[]):CalibratedRoof {
  return { evidence:"multi-panorama-silhouette", sourceHeightM, visualHeightM, workingRangeM,
    compared:stations.map(([station,roofM])=>({station,roofM})) };
}

/** №4: broad white-brick body. Public array measurements from N/O and two
 * transverse observations put the silhouette at about 20 to 21m. The old 15m
 * record is preserved as read and can be displayed independently. */
export const fourRoofSurvey: HeightSurvey = {
  "105887111": photo(15,20.5,[19,22],[[O,21.00],[N,20.04],[E,20.58],[F,21.41]])
};
/** №6: each residential tower was audited independently. The low public wing,
 * behind/inset roof inserts, and 3m volumes are still archive-only. */
export const sixRoofSurvey: HeightSurvey = {
  "105897675": photo(27,33,[31.5,35],[[E,32.87],[F,32.90],[D,33.86]]),
  "1580517614": photo(27,32.5,[31,35],[[E,32.80],[F,32.40],[D,33.52],[G,32.52]])
};
/** №6A: adjacent wall sections visibly step down. Fit both roofs separately;
 * a building-wide multiplier would flatten that known difference. */
export const sixARoofSurvey: HeightSurvey = {
  "1580524314": photo(27,33,[31,36],[[O,31.36],[N,33.57],[C,35.11],[D,33.33],[E,31.60],[F,31.00]]),
  "105877677": photo(21,27,[25,29],[[O,26.00],[N,27.19],[C,27.79],[D,26.40],[Q,26.50]])
};

export function readRoof(part:{readonly id:string;readonly height:number},survey?:HeightSurvey):RoofReading {
  const reviewed=survey?.[part.id];
  if(!reviewed) return {evidence:"archive-only",sourceHeightM:part.height,visualHeightM:part.height};
  if(reviewed.sourceHeightM!==part.height) throw Error("Revalidate changed source roof for "+part.id);
  return reviewed;
}

export const displayHeightM = (r:RoofReading,mode:HeightMode)=>
  mode==="panorama"?r.visualHeightM:r.sourceHeightM;
