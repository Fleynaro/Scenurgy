import type { Survey, XYZ, XZ } from "../../../../../../construction/observed-model";
import type { AreaTile, CM } from "../../../../area/types";
import data from "./surfaces.generated.json";

export const sadovoeWestApproachCell=data.cell;
/** Separate, ordinary public street between the south lawn and the west branch.
 * Starts/ends describe the visible strips, not where the real street ends. */
export const sadovoeWestApproachEvidence={
 tile:data.sourceTile, roads:["3495268","11852078"], path:"2092911", lawn:"3873463",
 views:["1408385637_649010602_23_1759223615","1408386461_649013476_23_1759223620","1408388405_649015913_23_1759223626"],
} as const;
const state=sadovoeWestApproachEvidence, metres=([x,z]:CM):XZ=>[x/100,z/100];
const point=([x,z]:XZ,h:number):XYZ=>[x,h,z];
const roadY=.025;
const up:XYZ=[0,1,0];
const distance=(a:XZ,b:XZ)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const lerp=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
function miter(path:readonly XZ[], normals:readonly XZ[], offset:number):XZ[]{
 return path.map((p,i):XZ=>{
  const a=normals[Math.max(i-1,0)]!,b=normals[Math.min(i,normals.length-1)]!;
  const scale=offset/Math.max(1+a[0]*b[0]+a[1]*b[1],.58);
  return [p[0]+(a[0]+b[0])*scale,p[1]+(a[1]+b[1])*scale];
 });
}
function rimBand(s:Survey,stem:string,edge:readonly XZ[],normals:readonly XZ[],width:number,height:number,foot:number){
 const inset=miter(edge,normals,width);
 let len=0;
 for(let i=1;i<edge.length;i++){
  const a=edge[i-1]!,b=edge[i]!,c=inset[i]!,d=inset[i-1]!,n=normals[i-1]!;
  s.quad(stem+"Top","publicCurb","stone",point(a,height),point(b,height),point(c,height),point(d,height),up);
  s.quad(stem+"Side","publicCurb","seamConcrete",point(a,foot),point(b,foot),point(b,height),point(a,height),[-n[0],0,-n[1]]);
  len+=distance(a,b);
 }
 return len;
}
function fillApron(s:Survey){
 for(const [a,b,c] of data.apron.triangles){
  const v=(p:number[]):XYZ=>[p[0]!/1000,roadY,p[1]!/1000];
  s.tri("sadovoe.west.apron","publicStreetAsphalt","roadWingTarmac",v(a!),v(b!),v(c!),up);
 }
}
function raisedWalk(s:Survey,a:XZ,b:XZ){
 const dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz),nx=-dz/d,nz=dx/d;
 const pt=(t:number,o:number,y:number):XYZ=>[a[0]+dx*t+nx*o,y,a[1]+dz*t+nz*o];
 // Main archive path stays at its own position and width. A curb is the actual near-road
 // edge and fades into the unrevised strip before the actual driveway / gameplay seam.
 const stations=[[.073,.052,.054],[.113,.104,.129],[.69,.105,.132],[.745,.052,.054]] as const;
 for(let i=1;i<stations.length;i++){
  const [a,yA,hA]=stations[i-1]!,[b,yB,hB]=stations[i]!;
  s.quad("sadovoe.west.raisedWalk","observedPavedFootway","footwayLinkPaving",pt(a,-.75,yA),pt(b,-.75,yB),pt(b,.80,yB),pt(a,.80,yA),[0,1,0]);
  s.quad("sadovoe.west.walkEdgeTop","publicCurb","stone",pt(a,-.81,hA),pt(b,-.81,hB),pt(b,-.673,hB),pt(a,-.673,hA),[0,1,0]);
  s.quad("sadovoe.west.walkEdgeFace","publicCurb","seamConcrete",pt(a,-.81,roadY),pt(b,-.81,roadY),pt(b,-.81,hB),pt(a,-.81,hA),[-nx,0,-nz]);
 }
 return (stations.at(-1)![0]-stations[0]![0])*d;
}
const wanted:readonly CM[]=[[-23532,-17978],[-22834,-17501],[-22770,-17501],[-22675,-17533],[-21596,-18708]];
function exposedLawnCurb(s:Survey,ring:readonly CM[]){
 const first=ring.findIndex(v=>v[0]===wanted[0]![0]&&v[1]===wanted[0]![1]);
 if(first<0)return 0;
 const next=ring[(first+1)%ring.length]!,back=ring[(first+ring.length-1)%ring.length]!;
 const fwd=wanted[1]![0]===next[0]&&wanted[1]![1]===next[1]?1:wanted[1]![0]===back[0]&&wanted[1]![1]===back[1]?-1:0;
 if(!fwd)return 0;
 const chain=wanted.map((p,i)=>{
  const source=ring[(first+i*fwd+ring.length)%ring.length]!;
  return p[0]===source[0]&&p[1]===source[1]?metres(source):undefined;
 });
 if(chain.some(v=>!v))return 0;
 const path=chain as XZ[],inside: XZ=metres(ring[0]!), into=(p:XZ,q:XZ):XZ=>{
  const dx=q[0]-p[0],dz=q[1]-p[1],m=Math.hypot(dx,dz),n:XZ=[-dz/m,dx/m];
  return n[0]*(inside[0]-p[0])+n[1]*(inside[1]-p[1])>=0?n:[-n[0],-n[1]];
 };
 const normals=path.slice(1).map((p,i)=>into(path[i]!,p));
 return rimBand(s,"sadovoe.west.vergeRim",path,normals,.131,s.lod==="far"?.114:.145,.011);
}
/** The photographed northbound strip ends before the driveway lip. It is the grassy
 * road shoulder, not another sidewalk; the damp narrow green extends behind the rim. */
function northernVerge(s:Survey,axis:readonly (readonly CM[])[]){
 const want:readonly CM[]=[[-23595,-14613],[-23341,-15565],[-22992,-16581]];
 const seg=axis.flatMap(l=>l.slice(2).map((_,i)=>[l[i]!,l[i+1]!,l[i+2]!] as const)).find(v=>
  (v.every(([x,z],i)=>x===want[i]![0]&&z===want[i]![1]))||
  (v.every(([x,z],i)=>x===want[2-i]![0]&&z===want[2-i]![1])));
 if(!seg)return 0;
 const [a,b,c]=(seg[0][1]>seg[2][1]?seg:[...seg].reverse()).map(metres) as [XZ,XZ,XZ];
 const centers=[lerp(a,b,.055),b,lerp(b,c,.67)];
 const normals=centers.slice(1).map((q,i):XZ=>{const p=centers[i]!,d=distance(p,q);return [(q[1]-p[1])/d,(p[0]-q[0])/d];});
 // Curb positions are fixed in the measured ENU lane, ~0.6 m inside the generic width.
 // Only the continuous verge between the witnesses is visually narrowed.
 const edge=miter(centers,normals,2.77),outer=miter(centers,normals,3.98);
 for(let i=1;i<edge.length;i++)
  s.quad("sadovoe.west.northTurf","observedGrassShoulder","roadsideTurf",
   point(edge[i-1]!,.030),point(edge[i]!,.030),point(outer[i]!,.010),point(outer[i-1]!,.010),up);
 return rimBand(s,"sadovoe.west.northEdge",edge,normals,.135,s.lod==="far"?.111:.132,roadY);
}
/** Panorama-only surface adaptation. No global junction patch, wheel simulation, street
 * alignment or extra route lives here. The static and streaming viewers use the same mesh. */
export function drawSadovoeWestApproach(s:Survey,tiles:readonly AreaTile[],cell?:string){
 const empty={sadovoeWestPavedWalkM:0,sadovoeWestRimM:0,sadovoeWestNorthCurbM:0,sadovoeWestApronM2:0};
 if(cell!==undefined&&cell!==sadovoeWestApproachCell)return empty;
 const tile=tiles.find(t=>t.available&&t.key===state.tile);
 if(!tile||!state.roads.every(id=>tile.streets.some(x=>x.kind==="road"&&x.id===id)))return empty;
 const walk=tile.streets.find(x=>x.kind==="walk"&&x.id===state.path);
 const lawn=tile.streets.find(x=>x.kind==="green"&&x.id===state.lawn);
 const close=([x,z]:CM,a:number,b:number)=>Math.hypot(x-a,z-b)<4;
 // The raised part ends before the 192 m seam. The clipped source payload
 // retains only the northwest end and the exact boundary cut, not the
 // original southeast endpoint. Keep global stationing for the same mesh.
 const isNorth=(p:CM)=>close(p,-22802,-16422);
 const isSouth=(p:CM)=>close(p,-19691,-19946)||(cell===sadovoeWestApproachCell&&close(p,-20350,-19200));
 const witnessed=walk?.lines?.some(l=>l.slice(1).some((q,i)=>{
  const p=l[i]!;return (isNorth(p)&&isSouth(q))||(isNorth(q)&&isSouth(p));
 }));
 const ends=witnessed?[[-22802,-16422],[-19691,-19946]] as const:undefined;
 const turf=lawn?.polys?.[0]?.rings[0];
 const paved=ends?raisedWalk(s,metres(ends[0]),metres(ends[1])):0;
 const rim=turf?exposedLawnCurb(s,turf):0;
 const main=tile.streets.find(x=>x.kind==="road"&&x.id===state.roads[0]);
 const north=northernVerge(s,main?.lines??[]);
 fillApron(s);
 // Keep the observed wear in the survey only. A second near-coplanar shadow caster
 // reads as a false hole in Models; build it later as a material-space variation.
 return {sadovoeWestPavedWalkM:paved,sadovoeWestRimM:rim,sadovoeWestNorthCurbM:north,sadovoeWestApronM2:data.apron.areaM2};
}
