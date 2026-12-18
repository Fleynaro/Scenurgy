import type {Survey,XZ,XYZ} from "../../../../construction/observed-model";
import type {AreaTile} from "../../area/types";
import {brickSideParkingRoadEdge} from "./brick-side-parking";
/** The parking polygon remains a surveyed object, not a description of all asphalt.
 * Three street stations show a paved mouth continuing past its south edge and across
 * the existing access road. The shared access strip is deliberately subtracted
 * from the new triangles: this is additional surface, not a second road or lot. */
export const forecourtGroundEvidence={
 tile:"15/21491/9903",cell:"x4-z-3",lot:"209743",along:"2293416",spur:"10669426",
 records:["1408450348_649021133_23_1759224380","1408447485_649020842_23_1759224373","1408453116_649021482_23_1759222379"],date:"2025-09-15",
 groundView:{enu:[404.03698954,2.2,-241.44542862],yaw:-20.6805258441,pitch:-18,hfov:100,resolution:[784,480]},
 // The map records centre lines and a lot boundary; its lot class is NOT extended.
 eastCurbSample:[406.71,-237.17],
 note:"Relative rank/thread and horizontal plan from the registered street photograph. Eye height 2.2 m assumed. Approximate positions, not centimetre precision or current legal status."
} as const;
const spur0:XZ=[392.87,-240.43],spur1:XZ=[393.19,-218.85];
const right=(q:XZ)=>(q[0]-spur0[0])*(spur1[1]-spur0[1])-(q[1]-spur0[1])*(spur1[0]-spur0[0]);
const spurHalf=2.1*Math.hypot(spur1[0]-spur0[0],spur1[1]-spur0[1]);
const mix=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
function clip(ring:readonly XZ[],f:(p:XZ)=>number):XZ[]{
 const out:XZ[]=[];let a=ring.at(-1);for(const b of ring){if(a){const fa=f(a),fb=f(b);
 if((fa>=0)!==(fb>=0))out.push(mix(a,b,fa/(fa-fb)));if(fb>=0)out.push(b);}a=b;}return out;
}
/** Physical border controls shared by full and clipped gameplay source records. */
export function marketApronPatches(tiles:readonly AreaTile[],cell?:string):XZ[][]{
 const x=forecourtGroundEvidence;if(cell&&cell!==x.cell)return [];
 const t=tiles.find(r=>r.key===x.tile&&r.available),source=t?.streets;if(!source)return [];
 const lot=source.find(f=>f.kind==="parking"&&f.id===x.lot)?.polys?.[0]?.rings[0];
 if(!lot||!source.some(f=>f.kind==="road"&&f.id===x.along)||!source.some(f=>f.kind==="road"&&f.id===x.spur))return [];
 // Locate the three real survey corners, without depending on polygon order or assigning
 // a length/width invented for an ordinary car park. The last eastern point is a photographed curb,
 // not a fabricated extension of the source lot. Membership gating rejects a reissued mismatched tile.
 const controls=( [[385.89,-231.86],[398.90,-237.57],[405.57,-235.99]] as const).map(q=>lot.find(v=>Math.abs(v[0]/100-q[0])<.025&&Math.abs(v[1]/100-q[1])<.025));
 if(controls.some(c=>!c))return [];
 const edge:XZ[]=controls.map(c=>[c![0]/100,c![1]/100]);edge.push(x.eastCurbSample);
 const out:XZ[][]=[];
 for(let k=0;k<edge.length-1;k++){const a=edge[k]!,b=edge[k+1]!,baseA:XZ=[a[0],brickSideParkingRoadEdge(a[0])],baseB:XZ=[b[0],brickSideParkingRoadEdge(b[0])];
 const quad=[baseA,baseB,b,a];for(const side of [-1,1]){const stream=clip(quad,p=>side*right(p)-spurHalf);
 if(stream.length>=3)out.push(stream);}}
 return out;
}
/** The visible portions of seven worn bars, back-projected from their actual pixels.
 * The further and most scuffed eighth fragment is retained instead of filling in
 * a new perfectly regular crossing. Never overlay a second assumed building/road. */
const stripes:readonly (readonly [XZ,XZ,XZ,XZ])[]=[
 [[399.34,-238.44],[399.56,-238.53],[399.57,-237.97],[399.43,-237.86]],
 [[400.26,-238.58],[400.46,-238.45],[400.51,-237.62],[400.27,-237.67]],
 [[401.17,-238.65],[401.31,-238.68],[401.44,-238.24],[401.28,-238.22]],
 [[402.06,-239.08],[402.37,-239.09],[402.39,-237.69],[402.13,-237.76]],
 [[402.99,-239.06],[403.33,-239.10],[403.36,-237.62],[403.00,-237.67]],
 [[403.90,-239.03],[404.23,-239.02],[404.32,-237.79],[403.96,-237.79]],
 [[404.80,-238.99],[405.13,-239.00],[405.14,-237.59],[404.85,-237.63]],
 [[405.70,-238.04],[406.01,-238.09],[406.00,-237.64],[405.78,-237.64]]
];
/** The small rounded parking separators are independent reusable geometry, not hidden cars
 * or security equipment. Placement is supported by the 2025 close street view; size is approximate. */
function cap(d:Survey,id:string,p:XZ,r:number){
 const count=d.lod==="near"?14:d.lod==="mid"?9:6,rings=d.lod==="near"?4:2;
 const v=(i:number,j:number):XYZ=>{const yaw=i*2*Math.PI/count,a=j*Math.PI/(2*rings);return[p[0]+r*Math.cos(a)*Math.cos(yaw),.027+r*.88*Math.sin(a),p[1]+r*Math.cos(a)*Math.sin(yaw)];};
 for(let i=0;i<count;i++)for(let j=0;j<rings;j++)d.quad(id,"pedestrianSeparator","roadPaintBrightYellow",v(i,j),v(i+1,j),v(i+1,j+1),v(i,j+1),[Math.cos((i+.5)*2*Math.PI/count),.55,Math.sin((i+.5)*2*Math.PI/count)]);
}
export function drawMarketPavedMouth(d:Survey,tiles:readonly AreaTile[],cell?:string){
 const patches=marketApronPatches(tiles,cell);if(!patches.length)return {marketPavedMouthM2:0,forecourtObservedBars:0,forecourtSeparators:0};
 const xyz=(p:XZ,h:number):XYZ=>[p[0],h,p[1]];let area=0;
 for(const p of patches){const a=p[0]!;for(let j=1;j<p.length-1;j++){const b=p[j]!,c=p[j+1]!;
 area+=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/2;
 d.tri("market.209743.pavedMouth","publicPavedApproach","roadWingTarmac",xyz(a,.026),xyz(b,.026),xyz(c,.026),[0,1,0]);}}
 for(const [i,poly] of stripes.entries()){
  const [a,b,c,e]=poly,draw=(lo:number,hi:number)=>d.quad("market.209743.internalCross."+i,"trafficPaint","roadPaintFadedWhite",xyz(mix(a,e,lo),.048),xyz(mix(b,c,lo),.048),xyz(mix(b,c,hi),.048),xyz(mix(a,e,hi),.048),[0,1,0]);
  if(i===2||i===7){draw(.17,.49);draw(.65,.83);}else draw(0,1);
 }
 // Visible, abraded yellow margin. The photo optics conceal its continuation, so stop at the last observed point.
 const lip:readonly XZ[]=[[397.445,-239.332],[398.543,-239.204],[400.239,-239.198],[402.19,-239.436],[403.275,-239.572]];
 for(let i=1;i<lip.length;i++){const a=lip[i-1]!,b=lip[i]!,x=b[0]-a[0],z=b[1]-a[1],l=Math.hypot(x,z),w=i===2?.027:.036;
  const q=(p:XZ,k:number):XYZ=>[p[0]-z/l*w*k,.049,p[1]+x/l*w*k];d.quad("market.209743.oldYellowLip","trafficPaint","roadPaintFadedYellow",q(a,-1),q(b,-1),q(b,1),q(a,1),[0,1,0]);}
 const separators:readonly XZ[]=[[398.50,-238.50],[399.06,-239.01],[400.86,-238.94],[402.71,-239.37],[404.17,-239.37]];
 for(const [i,p] of separators.entries())cap(d,"market.209743.yellowHalfDome."+i,p,.22);
 return {marketPavedMouthM2:Math.round(area*100)/100,forecourtObservedBars:stripes.length,forecourtSeparators:separators.length};
}
