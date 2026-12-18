import {drawSevenStreetBeds} from "./planting-seven";
import {Survey,type Ink,type XZ} from "../../../../../construction/observed-model";
import type {AreaTile} from "../../../area/types";
export const northCentralStreetCells=["x1-z2","x2-z2"] as const;
const a:XZ=[115.90,212.10],dx=84.79,dz=13.97,length=Math.hypot(dx,dz),tx=dx/length,tz=dz/length;
const at=(u:number,v:number):XZ=>[a[0]+u*tx+v*tz,a[1]+u*tz-v*tx];
const uv=(p:XZ):XZ=>[(p[0]-a[0])*tx+(p[1]-a[1])*tz,(p[0]-a[0])*tz-(p[1]-a[1])*tx];
// The only longitudinal source segments within the south-facing frontage of #7. The
// non-parallel measured centreline is NOT replaced by a line parallel to the building.
const centre=([[105.75,200.68],[187.63,213.38],[201.96,215.92]] as XZ[]).map(uv),half=2.1;
type Primitive={kind:string;id:string;ink:Ink;y:number;ring:XZ[]};
const slices:Primitive[]=[];
function add(id:string,kind:string,ink:Ink,y:number,lo:number,hi:number,v0:number,w0:number,v1=v0,w1=w0){
 slices.push({id:"nc7street."+id,kind,ink,y,ring:[at(lo,v0),at(hi,v1),at(hi,w1),at(lo,w0)]});}
const roadSide=(seg:number,u:number,side:number)=>{
 const p=centre[seg]!,q=centre[seg+1]!,slope=(q[1]-p[1])/(q[0]-p[0]);
 return p[1]+(u-p[0])*slope+side*half*Math.sqrt(1+slope*slope);
};
// Achieve continuity without simply pasting a giant rectangle over the mapped road.
// The photographed driveway is wider than its class-8 ribbon. Only emit its two shoulders.
for(const [i,[p,q]] of [[centre[0]!,centre[1]!],[centre[1]!,centre[2]!]].entries()){
 const lo=Math.max(.15,p![0]),hi=Math.min(84.85,q![0]);if(hi<=lo)continue;
 add("drive-extension."+i,"driveShoulder","roadWingTarmac",.025,lo,hi,3.83,roadSide(i,lo,-1),3.83,roadSide(i,hi,-1));
}
add("front-walk","publicSidewalk","footwayLinkPaving",.11,.15,84.85,2.38,3.67);
add("walk-kerb","footwayCurb","stone",.116,.15,84.85,3.67,3.83);
// Four gaps line up with the mapped residential entrance stations. The access material at
// each start is approximate; doors and vehicle positions never move to accommodate the lawn.
const doors=[[124.79,213.69],[144.78,216.86],[165.10,220.36],[187.95,224.17]] as XZ[];
const approaches=doors.map(p=>uv(p)[0]);let last=.15;
for(let i=0;i<approaches.length;i++){const u=approaches[i]!;
 if(u-1.08>last)add("green."+i,"frontLawn","roadsideTurf",.017,last,u-1.08,.46,2.38);
 add("entry-walk."+i,"residentialEntryWalk","footwayLinkPaving",.106,u-1.08,u+1.08,.14,2.38);last=u+1.08;
}
add("green.4","frontLawn","roadsideTurf",.017,last,84.85,.46,2.38);
// Low camera and ground-plane review corroborate separate unpainted pockets. Leave the
// crossing of mapped walk 10464407 open rather than invent a paved private connection.
for(const [k,[u1,u2,back]] of ([[.15,5.75,15.2],[11.9,18.05,15.15],[37.4,61.25,15.60],[66.1,69.05,15.4],[72.35,78.4,15.25]] as const).entries()){
 for(let j=0;j<2;j++){const lo=Math.max(u1,centre[j]![0]),hi=Math.min(u2,centre[j+1]![0]);if(hi<=lo)continue;
 add("pocket."+k+"."+j,"unmarkedParkingApron","roadWingTarmac",.025,lo,hi,roadSide(j,lo,1),back,roadSide(j,hi,1),back);
 }
}
// Clip every convex ground piece on the actual 96 m gameplay seam rather than rounding
// its centre to one cell. Full-area and independently streamed union are identical.
function cut(poly:readonly XZ[],b:number,high:boolean){const out:XZ[]=[];
 for(let i=0;i<poly.length;i++){const p=poly[i]!,q=poly[(i+1)%poly.length]!,pIn=high?p[0]>=b:p[0]<=b,qIn=high?q[0]>=b:q[0]<=b;
 if(pIn)out.push(p);if(pIn!==qIn){const t=(b-p[0])/(q[0]-p[0]);out.push([b,p[1]+t*(q[1]-p[1])]);}}
 return out;}
/** Drawn in global east/up/north metres. Only called for the photographed working view;
 * the independent archive-only baseline renders no additional surfaces. Tile membership
 * guards against showing this street when the user is browsing another source tile. */
export function drawNorthCentralPublicStreet(s:Survey,tiles:readonly Pick<AreaTile,"key"|"available">[],gameCell?:string){
 if(!tiles.some(t=>t.available&&t.key==="15/21490/9902")||(gameCell&&!northCentralStreetCells.some(c=>c===gameCell)))return;
 for(const p of slices){const ring=gameCell?cut(p.ring,192,gameCell==="x2-z2"):p.ring;
 for(let i=2;i<ring.length;i++){const A=ring[0]!,B=ring[i-1]!,C=ring[i]!;
 s.tri(p.id,p.kind,p.ink,[A[0],p.y,A[1]],[B[0],p.y,B[1]],[C[0],p.y,C[1]],[0,1,0]);}}
 drawSevenStreetBeds(s,at,gameCell);
 // The nine-centimetre kerb needs a visible face: the grass must not show through the road-side edge.
 const start=at(.15,3.83),end=at(84.85,3.83),seam=(192-start[0])/(end[0]-start[0]);
 const t0=gameCell==="x2-z2"?seam:0,t1=gameCell==="x1-z2"?seam:1;
 const P=(t:number):XZ=>[start[0]+t*(end[0]-start[0]),start[1]+t*(end[1]-start[1])];
 const A=P(t0),B=P(t1);s.quad("nc7street.walk-kerb-face","footwayCurb","stone",[A[0],.025,A[1]],[B[0],.025,B[1]],[B[0],.116,B[1]],[A[0],.116,A[1]],[tz,0,-tx]);
}