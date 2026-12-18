import type {Survey,XYZ} from "../../../../../../construction/observed-model";
import paving from "./public-memorial-paving.json";
/** Local pedestrian square visible in the open approach panorama. Its curved
 * western margin belongs to lawn #3689570; the eastern corner belongs to
 * #3873445. The inner circle, incoming paths and the low stone plinth were
 * subtracted as real rendered triangle footprints, not eyeballed buffers.
 * Millimetre quantization preserves the 1 cm clearance to existing geometry. */
export const civicPlazaPaving=paving;
export const scSquareSeats=[
 {id:"6982642380",at:[30.80,-159.47]},
 {id:"6982642450",at:[34.29,-159.47]},
] as const;
function seat(s:Survey,p:typeof scSquareSeats[number]){
 // Two separate mapped bench POIs, by the same east–west path. End-to-end
 // axis comes from the walk, not from a guessed house rotation. Clear back
 // detail is not resolved in these public views: show a neutral two-sided
 // slatted seat rather than claiming a particular backrest or orientation.
 const [x,z]=p.at,along=[.997,-.074] as const,normal=[.074,.997] as const,key="sc.square3319938995.b"+p.id;
 for(const u of [-.65,.65]){const xx=x+u*along[0],zz=z+u*along[1];
  s.box(key+".support","benchSupport","stone",[xx,.225,zz],along,normal,.15,.41,.47);}
 if(s.lod==="far"){s.box(key+".seat","publicBench","shopWalnut",[x,.457,z],along,normal,1.66,.072,.44);return;}
 for(let i=0;i<4;i++){const n=(i-1.5)*.117;
  s.box(key+".slat","publicBenchSlat","shopWalnut",[x+n*normal[0],.46,z+n*normal[1]],along,normal,1.70,.068,.103);}
}
export function drawScSquareGround(s:Survey) {
 const key="sc.square3319938995.paving";
 for(let j=0;j<paving.indices.length;j+=3){const pts=paving.indices.slice(j,j+3).map(i=>{const p=paving.vertices[i]!;return [p[0]!/1000,.018,p[1]!/1000] as XYZ;});
  s.tri(key,"publicSquarePaving","footwayLinkPaving",pts[0]!,pts[1]!,pts[2]!,[0,1,0]);}
 for(const p of scSquareSeats)seat(s,p);
}
