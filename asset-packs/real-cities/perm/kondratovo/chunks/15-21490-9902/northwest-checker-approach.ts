import { Survey, type XZ, type XYZ } from "../../../../construction/observed-model";

/** Four paint endpoints on the public NW street. These are 784×480 rectilinear views,
 * not pixels on the raw 360 texture. Pairs correspond in ground space (near/far reverse
 * in the second view). Joint horizontal fit, with one eye-height unknown per camera:
 * 2.32 / 2.43m; opposite endpoint estimates differ by 0.29–1.10m. Neither the crest
 * profile nor its height can be recovered reliably; model only the matching paint.
 * There is no new asphalt, collision, photo, vehicle or private-property data. */
export const northwestCheckerEvidence={
  street:"3495268", tile:"15/21490/9902", cellSizeM:96, sourceWidthM:6.5,
  stations:[
    {id:"1408388829_648986236_23_1759223512",lon:56.099576,lat:57.978424,yaw:207,pitch:-19,hfov:94,
      paint:[[201,242],[503,252],[255,210],[485,219]]},
    {id:"1408387421_648988785_23_1759223517",lon:56.099340,lat:57.978197,yaw:25,pitch:-6,hfov:39,
      paint:[[645,244],[335,244],[655,255],[321,254]]},
  ],
  fitEyeHeightsM:[2.32,2.43],maximumPairDiscrepancyM:1.10,
  // Mean of the two plane estimates; below, trim only that portion lying outside
  // the existing georeferenced strip. Do not stretch or move the actual road.
  bands:[[[-206.04,97.28],[-211.26,100.12]],[[-207.18,95.43],[-212.28,98.47]]],
  axis:[[-192.45,123.19],[-208.64,97.17],[-215.94,86.38]],
  cells:["x-3-z0","x-3-z1"],
} as const;
type Polygon=XZ[];
const lerp=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
/** Clip convex paint patches, first to the two neighbouring asphalt strips and then
 * to the game-cell boundary. The original source axis changes direction by <3°.
 * Their common part is conservative across the join; no painted fragment falls off
 * the pavement or duplicates when only one of the neighbouring cells is streamed. */
function clip(poly:Polygon,inside:(p:XZ)=>number):Polygon {
  const out:Polygon=[];
  for(let i=0;i<poly.length;i++){const a=poly[i]!,b=poly[(i+1)%poly.length]!,da=inside(a),db=inside(b);
    if(da>=0)out.push(a);if((da>=0)!==(db>=0))out.push(lerp(a,b,da/(da-db)));
  }return out;
}
const pavement=(poly:Polygon)=>{
 const pts=northwestCheckerEvidence.axis,r=northwestCheckerEvidence.sourceWidthM/2-.11;
 for(let i=0;i<pts.length-1;i++){const a=pts[i]!,b=pts[i+1]!,dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
  const side=(p:XZ)=>(dx*(p[1]-a[1])-dz*(p[0]-a[0]))/l;
  poly=clip(clip(poly,p=>r-side(p)),p=>r+side(p));
 }return poly;
};
const up=(p:XZ):XYZ=>[p[0],.033,p[1]];
export function drawNorthwestCheckerApproach(s:Survey,cell?:string):number{
 if(cell!==undefined&&!(northwestCheckerEvidence.cells as readonly string[]).includes(cell))return 0;
 let count=0;
 for(const [row,[left,right]] of northwestCheckerEvidence.bands.entries()){
  const dx=right[0]-left[0],dz=right[1]-left[1],len=Math.hypot(dx,dz),nx=-dz/len,nz=dx/len;
  const offset=(u:number,v:number):XZ=>[left[0]+dx*u+nx*v,left[1]+dz*u+nz*v];
  // Two interleaved rows of light squares, not a continuous zebra crossing.
  for(let i=0;i<16;i++){const u=(i+.5)/16,du=.46/16,v=(i%2?.103:-.103),dv=.097;
   let p=pavement([offset(u-du,v-dv),offset(u+du,v-dv),offset(u+du,v+dv),offset(u-du,v+dv)]);
   if(cell)p=clip(p,q=>cell==="x-3-z0"?96-q[1]:q[1]-96);
   if(p.length<3)continue;
   const part="nw.speedTable3495268.r"+row+".check"+i;
   for(let j=1;j<p.length-1;j++)s.tri(part,"pavementMark",i%5===1||i%5===4?"roadPaintFadedWhite":"roadPaintHistoricWhite",up(p[0]!),up(p[j]!),up(p[j+1]!),[0,1,0]);
   count++;
  }
 }return count;
}
