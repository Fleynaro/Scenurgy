/** Sparse public-street survey for the single selected archive page. The archive has lawn
 * polygons but no individual tree trunks. Where two or more named public panorama bearings are
 * available we triangulate, not guess the position by copying a screenshot or moving a facade.
 * No people/vehicles, protected campus entrances, private/interior data or photographs are bundled. */
import type { XZ } from "../../../../construction/observed-model";
type Shot="A"|"B"|"C"|"D"|"E";
const cameras:Record<Shot,{source:string;pos:XZ}>={
 A:{source:"1408409051_649005527_23_1759225562",pos:[-5.621148,-86.650558]},
 B:{source:"1408408938_649008828_23_1759225556",pos:[-6.745377,-119.394621]},
 C:{source:"1408409260_649002731_23_1759225568",pos:[-3.550199,-58.918130]},
 D:{source:"1408408866_649009737_23_1759225554",pos:[-7.455417,-128.415897]},
 E:{source:"1408411395_649009804_23_1759224159",pos:[17.59,-129.089]},
};
type Sight=readonly [Shot, number, number, number?, number?];
/** Horizontal calibrated two-view fit in actual metres. Width and FOV default to the 480px,
 * 90° rectilinear review camera; yaw 0 = North. At a landmark's measured pixel X a half-cell
 * offset is used because a sample is taken through a pixel centre rather than its left edge. */
export function triangulate(samples:readonly Sight[]){
  let xx=0,xz=0,zz=0,bx=0,bz=0;
  const rays=samples.map(([s,yaw,u,width=480,fov=90])=>{
    const a=yaw*Math.PI/180+Math.atan((2*(u+.5)/width-1)*Math.tan(fov*Math.PI/360));
    const nx=Math.cos(a),nz=-Math.sin(a),[x,z]=cameras[s].pos,offset=nx*x+nz*z;
    xx+=nx*nx;xz+=nx*nz;zz+=nz*nz;bx+=nx*offset;bz+=nz*offset;return {nx,nz,offset,source:cameras[s].source,x,z,a};
  });
  const determinant=xx*zz-xz*xz;if(determinant<.015)throw Error("Underdetermined panorama bearings");
  const x=(bx*zz-bz*xz)/determinant,z=(xx*bz-xz*bx)/determinant;
  if(rays.some(r=>(x-r.x)*Math.sin(r.a)+(z-r.z)*Math.cos(r.a)<0))throw Error("Intersection behind the observation");
  return {x,z,source:[...new Set(rays.map(r=>r.source))],
    lineResidualM:Math.max(...rays.map(r=>Math.abs(x*r.nx+z*r.nz-r.offset)))};
}
export const fixedPoints={
  // Public art on the pedestrian flowerbed; three street views, low residual
  // after registering the red open heart (not the adjacent sign or building).
  plazaHeart:triangulate([["D",252,277,480,67],["B",223,248,480,67],["E",267,247,480,67]]),
  crossingWest:triangulate([["B",0,26],["D",0,154],["A",180,309]]),
  crossingEast:triangulate([["B",45,410],["D",45,189],["A",180,206]]),
  noStopping:triangulate([["B",0,337],["B",45,138],["D",45,104],["D",0,306]]),
  lamp:triangulate([["B",45,282],["D",45,164],["D",0,366],["A",180,193]]),
  streetTree:triangulate([["E",82,380],["B",90,330],["D",90,286]]),
  yardTree:triangulate([["E",82,76],["B",90,225],["D",90,160]]),
};
/** One-point ground-plane estimate, not the horizontal fit above. For low shrub-bases and the
 * short PUBLIC pedestrian guardrail only, approximate camera height is 2.2m above level ground.
 * Since the base of a plant is visually occluded, this value is marked lower confidence. */
export function groundEstimate(s:Shot,yaw:number,px:number,py:number):XZ{
  const forward=240*2.2/(py+.5-153),side=forward*((px+.5)/240-1),ang=yaw*Math.PI/180,[x,z]=cameras[s].pos;
  return [x+forward*Math.sin(ang)+side*Math.cos(ang),z+forward*Math.cos(ang)-side*Math.sin(ang)];
}
export const shrubs=[groundEstimate("A",90,247,233),groundEstimate("A",90,395,237)];
export const publicGuardrail=[groundEstimate("D",90,8,239),groundEstimate("D",90,168,181)] as const;
const publicParking=(a:number,b:number)=>triangulate([["A",217,a,960,60],["B",325,b,960,60]]);
/** Parking positions are runtime-only anchors, never meshes. Four vehicles parked entirely in the
 * same unmarked bay are visible in both opposing panoramas; the traffic lane is excluded.
 * Axis is transverse to Karl Marx. The regulatory point in the restricted portion is preserved
 * separately. Treat that northernmost place as reserved/unknown, not as ordinary parking. */
export const parkingSlots=[
 [286,570,274,"ordinary"],[356,677,274,"ordinary"],[430,712,274,"ordinary"],[561,770,94,"reserved-unverified"],
].map(([a,b,yaw,access],i)=>{const location=publicParking(Number(a),Number(b));
  return {id:"karl-marx-street-bay-"+(i+1),position:[location.x,0,location.z] as const,yawDegrees:Number(yaw),
    evidence:"parked-in-two-panoramas" as const,source:location.source,access:String(access),yawEvidence:"transverse-bay; nose inferred from front/rear view"};});
/** Point labels in the original map describe areas rather than measured bay centres.
 * An area can cover multiple places. Do NOT manufacture a vehicle slot for each map label. */
export const parkingAreas=[
 ["1499113",44.13,-83.88,"free"],["1499115",39.37,-82.61,"free"],["1559090",37.15,-122.64,"free"],
 ["496651",-13.68,-64.52,"free"],["540459",-16.53,-103.24,"free"],["540460",-17.17,-117.57,"free"],
 ["1082819",-15.9,-96.26,"restricted"],
].map(([sourceId,x,z,kind])=>({sourceId:String(sourceId),position:[Number(x),0,Number(z)] as const,kind:String(kind),tile:"15/21490/9903",layer:"parking_p"}));

