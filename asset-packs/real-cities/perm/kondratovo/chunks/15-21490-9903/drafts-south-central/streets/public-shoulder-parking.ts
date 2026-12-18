import type {Survey,XYZ} from "../../../../../../construction/observed-model";

/** Mapped parking_p is a point, not a stall outline. These are four actual
 * street cameras from the same public sweep. Match each parked roof and nose
 * across views; the nose sets its individual forward direction. No images,
 * vehicles, invented paint lines or assumed additional capacity are emitted. */
const cameras=[
 ["1408415452_649019921_23_1691909055",57.872,-229.437],["1408415452_649020370_23_1691909057",57.872,-233.892],
 ["1408415422_649020842_23_1691909059",57.576,-238.570],["1408415195_649021392_23_1691909061",55.327,-244.027],
] as const;
function fit(bearings:readonly (number|null)[]){
 let xx=0,xz=0,zz=0,bx=0,bz=0;
 const rays=bearings.flatMap((heading,i)=>{if(heading===null)return [];
  const c=cameras[i]!,a=heading*Math.PI/180,nx=Math.cos(a),nz=-Math.sin(a),q=nx*c[1]+nz*c[2];
  xx+=nx*nx;xz+=nx*nz;zz+=nz*nz;bx+=nx*q;bz+=nz*q;return [{nx,nz,q}];});
 const det=xx*zz-xz*xz;if(det<.035||rays.length<3)throw new Error("Unresolved public parking sight lines");
 const x=(bx*zz-bz*xz)/det,z=(bz*xx-bx*xz)/det;
 return {x,z,residual:Math.max(...rays.map(r=>Math.abs(r.nx*x+r.nz*z-r.q)))};
}
const observed=[
 {id:"north",roof:[147.4992,122.1297,77.5372,55.554],nose:[157.9473,133.8133,75.6226,44.8974]},
 {id:"south",roof:[159.574,142.8995,115.774,83.7888],nose:[165.6551,150.3126,null,83.0306]},
] as const;
export const scShoulderParkingSlots=observed.map(p=>{
 const roof=fit(p.roof),nose=fit(p.nose);return {id:"kondratovo-unmarked-645728-"+p.id,
 position:[roof.x,.023,roof.z] as XYZ,yawDegrees:(Math.atan2(nose.x-roof.x,nose.z-roof.z)*180/Math.PI+360)%360,
 tile:"15/21490/9903",sourceAreaId:"645728",sourceLayer:"parking_p",date:"2023-08",source:cameras.map(c=>c[0]),
 evidence:"parked-in-four-public-views" as const,yawEvidence:"nose observed separately from roof, not inherited from the road",
 residualM:Math.max(roof.residual,nose.residual),uncertainty:{centreM:1.6,headingDegrees:21},
 access:"observed-unmarked" as const,autoPlace:false,footprintCheck:{lengthM:4.2,widthM:1.72}};
});
/** Gravel is identifiable, but the transition into soil is diffuse. This
 * conservative observed footprint has been cut by the archive road, turf and
 * walks with a 15-mm tolerance. Its limits are a draft, not surveyed kerbs.
 * Coords are millimetres in the common ENU frame, not relative game cells. */
const V=[[59564,-233650],[58939,-241881],[61600,-233600],[66025,-237910],[66259,-235818],[65500,-234300],[66600,-243700],[66100,-240000],[65100,-244900],[58775,-242551],[58700,-245000],[57998,-244368],[66153,-238923]] as const;
const I=[0,1,2,2,1,3,2,3,4,2,4,5,6,7,8,8,7,1,8,1,9,8,9,10,10,9,11,1,7,12,1,12,3] as const;
export function drawScGravelBay(s:Survey){
 const point=(i:number):XYZ=>{const [x,z]=V[i]!;return [x/1000,.018,z/1000];};
 for(let k=0;k<I.length;k+=3)s.tri("sc.bay645728.gravel","observedGravelParkingShoulder","vergeDirtTread",point(I[k]!),point(I[k+1]!),point(I[k+2]!),[0,1,0]);
}
