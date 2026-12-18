import type {Survey,XZ,XYZ} from "../../../../construction/observed-model";
import type {AreaTile} from "../../area/types";

const tile="15/21491/9903",road="2293416",store="6181363029";
export const brickSideParkingCell="x3-z-3";
/**
 * Independently observed marked spaces beside the *western* shop wall, not
 * dots moved into the different official lot 209743. Same-date near view
 * shows the three thin white separators and continuous asphalt. The public
 * service road and matching immutable wall locate that strip geographically.
 */
export const brickSideParkingEvidence={
 tile,road,store,date:"2025-09-15",witness:"1408447485_649020842_23_1759224373",
 roadCentre:[[350.62,-237.58],[421.13,-242.33]],
 southWall:[[359.50,-230.91],[383.99,-231.86]],
 // Only the unmistakable three retained lines in the near view. The short
 // mark around the wall corner is not a third parcel or extrapolated stall.
 bars:[
  [[378.26,-233.00],[378.96,-236.98]],
  [[380.92,-233.11],[381.69,-237.24]],
  [[383.42,-233.21],[383.90,-236.90]],
 ],
} as const;
/** Virtual pose, with one uncalibrated-height witness. The faces point towards
 * the original wall; this is an orientation convention for the reconstructed
 * stall, not evidence of any legally required manoeuvre or an actual car. */
export const brickSideParkingSlots=[
 {id:"kamskaya-brick-west",position:[379.97,.025,-235.07] as XYZ,yawDegrees:350},
 {id:"kamskaya-brick-east",position:[382.53,.025,-235.16] as XYZ,yawDegrees:350},
].map(s=>({...s,tile,sourceAreaId:road,date:brickSideParkingEvidence.date,
 source:[brickSideParkingEvidence.witness],evidence:"observed-marked-shop-bay" as const,
 yawEvidence:"The direction of the observed divisions, nose toward the matched Geodata shop wall.",
 access:"clearance-review" as const,autoPlace:false,
 footprintCheck:{lengthM:3.8,widthM:1.62,kind:"conservative-test-envelope" as const},
 uncertainty:{centreM:1.1,headingDegrees:17,boundaries:"Archived 2025 view only; actual boundaries and present availability not surveyed."},
}));
/**
 * Straight line evaluated at its east coordinate. Both recorded vectors have
 * large E span; the short active piece is strictly inside those records.
 * @param a First ENU endpoint in metres.
 * @param b Last ENU endpoint in metres.
 * @param e East coordinate between the archive endpoints.
 */
const northAt=(a:XZ,b:XZ,e:number)=>a[1]+(b[1]-a[1])*(e-a[0])/(b[0]-a[0]);
const [r0,r1]=brickSideParkingEvidence.roadCentre;
const [w0,w1]=brickSideParkingEvidence.southWall;
const pathDepth=(e:number)=>1.19+(e-377.78)*.022;
const rowX=[376.36,377.78,381.08,383.98] as const;
/**
 * A narrow measured strip whose south edge terminates at the original class-8
 * road ribbon. Offsetting north at constant E rather than perpendicular alone
 * needs the cosine correction to match the archive mesh exactly.
 */
export const brickSideParkingRoadEdge=(e:number)=>
 northAt(r0,r1,e)+2.1*Math.hypot(r1[0]-r0[0],r1[1]-r0[1])/(r1[0]-r0[0]);
const pavedWest=(e:number)=>northAt(w0,w1,e)-pathDepth(e);
const P=(e:number,y:number,n:number):XYZ=>[e,y,n];
const pathEast=rowX[rowX.length-1]!;
/**
 * Draw the supported parking and walking-strip complement, plus visible paint.
 * The shared archival road and the separate mapped lot stay unchanged. Nothing
 * here changes a route, a collider or the shop footprint.
 * @param d Native render batch for the requested geometric LOD.
 * @param tiles Real geographic records in full context or clipped runtime cell.
 * @param cell Optional exact game owner; siblings never duplicate this strip.
 * @returns Counts for geometry/scene proof, not legal capacity.
 */
export function drawBrickSideParking(d:Survey,tiles:readonly AreaTile[],cell?:string){
 if(cell&&cell!==brickSideParkingCell||!tiles.some(t=>t.key===tile&&t.available&&
  t.streets.some(f=>f.kind==="road"&&f.id===road)&&t.buildings.some(b=>b.id===store))){
  return {brickSideMarks:0,brickSidePoses:0};
 }
 // Taper the west edge into the road only where the reviewed photo stops;
 // the main two bays have a continuous unpainted asphalt foundation.
 const north=(e:number)=>e===rowX[0]?brickSideParkingRoadEdge(e):pavedWest(e);
 for(let i=1;i<rowX.length;i++){
  const a=rowX[i-1]!,b=rowX[i]!;
  d.quad("market.brickwest.apron","road","roadWingTarmac",P(a,.025,north(a)),P(b,.025,north(b)),
   P(b,.025,brickSideParkingRoadEdge(b)),P(a,.025,brickSideParkingRoadEdge(a)),[0,1,0]);
 }
 const west=rowX[1];
 d.quad("market.brickwest.footway","walk","courtyardPaver",
  P(west,.052,northAt(w0,w1,west)-.02),P(pathEast,.052,northAt(w0,w1,pathEast)-.02),
  P(pathEast,.052,pavedWest(pathEast)),P(west,.052,pavedWest(west)),[0,1,0]);
 // The thin curb face belongs to the visible change of surface at the wall,
 // not to the vehicle route. Match the paving top and asphalt bottom.
 d.quad("market.brickwest.curb","publicCurb","seamConcrete",P(west,.025,pavedWest(west)),
  P(pathEast,.025,pavedWest(pathEast)),P(pathEast,.052,pavedWest(pathEast)),P(west,.052,pavedWest(west)),[0,0,-1]);
 for(const [i,[a,b]] of brickSideParkingEvidence.bars.entries()){
  const e=b[0]-a[0],n=b[1]-a[1],m=Math.hypot(e,n),w=.052;
  const q=(c:XZ,k:number):XYZ=>P(c[0]-n*w*k/m,.043,c[1]+e*w*k/m);
  d.quad("market.brickwest.line."+i,"parkingPaint","roadPaintFadedWhite",q(a,1),q(b,1),q(b,-1),q(a,-1),[0,1,0]);
 }
 return {brickSideMarks:3,brickSidePoses:2};
}
