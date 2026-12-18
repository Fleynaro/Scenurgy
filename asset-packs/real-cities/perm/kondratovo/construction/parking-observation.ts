import type {PlanPoint} from "../coords";
/** Rectilinear coordinates are relative to the public 784x480 perspective projections, not
 * angles of pixels in the equirectangular source. North = 0, clockwise angles. No pixels,
 * photos or vehicles are bundled. Fitting two rays gives no independent residual, hence we
 * publish the station count, crossing angle and a visual tolerance as well. */
export interface PublicStreetView{station:string;at:PlanPoint;yaw:number;pitch:number;hfov:number}
export interface Sight{view:PublicStreetView;px:number;py:number}
const rad=Math.PI/180;
function horizontal(s:Sight):PlanPoint{
 const {view:v,px,py}=s,c=Math.cos(v.pitch*rad),p=Math.sin(v.pitch*rad),f=392/Math.tan(v.hfov*rad/2);
 const a=v.yaw*rad+Math.atan2((px+.5-392)/f,c-(239.5-py)*p/f);
 return [Math.sin(a),Math.cos(a)];
}
export function solveParkingCentre(sights:readonly Sight[]){
 const source=[...new Set(sights.map(s=>s.view.station))];if(source.length<2)throw Error("Parking needs separate source stations");
 let xx=0,xz=0,zz=0,xb=0,zb=0,maxSine=0;const rays=sights.map(s=>{
  const [fx,fz]=horizontal(s),nx=fz,nz=-fx,[x,z]=s.view.at,b=x*nx+z*nz;
  xx+=nx*nx;xz+=nx*nz;zz+=nz*nz;xb+=nx*b;zb+=nz*b;return {nx,nz,b,x,z,fx,fz,station:s.view.station};
 });
 const det=xx*zz-xz*xz;for(const a of rays)for(const b of rays)if(a.station!==b.station)maxSine=Math.max(maxSine,Math.abs(a.fx*b.fz-a.fz*b.fx));
 if(maxSine<Math.sin(15*rad)||det<=1e-7)throw Error("Parking bearings too parallel");
 const east=(xb*zz-zb*xz)/det,north=(xx*zb-xz*xb)/det;
 if(rays.some(r=>(east-r.x)*r.fx+(north-r.z)*r.fz<=0))throw Error("Parking behind station");
 const position=[east,0,north] as const;
 return {position,source,angularSeparationDeg:Math.asin(Math.min(1,maxSine))/rad,
  crossViewResidualM:source.length>2?Math.max(...rays.map(r=>Math.abs(east*r.nx+north*r.nz-r.b))):null};
}
/** The scale cancels for two wheel centres on a level plane: we only use direction, not
 * guessed physical scale. Non-horizontal ground and low-res wheel identifications
 * introduce yaw uncertainty, so individual observed headings are NOT legal stall lines. */
export function sameHeightHeading(view:PublicStreetView,rear:PlanPoint,front:PlanPoint){
 const f=392/Math.tan(view.hfov*rad/2),a=view.yaw*rad,p=view.pitch*rad,c=Math.cos(p),s=Math.sin(p);
 function foot([u,v]:PlanPoint):PlanPoint{const side=(u+.5-392)/f,up=(239.5-v)/f,depth=c-up*s,down=-s-up*c;
  if(down<=.01)throw Error("Unstable orientation plane near horizon");
  return [(side*Math.cos(a)+depth*Math.sin(a))/down,(-side*Math.sin(a)+depth*Math.cos(a))/down];}
 const r=foot(rear),n=foot(front);return (Math.atan2(n[0]-r[0],n[1]-r[1])/rad+360)%360;
}
