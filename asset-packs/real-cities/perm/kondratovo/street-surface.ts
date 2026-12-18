import type { GalleryMesh, GalleryModel, GalleryStock } from "@scenurgy/asset-sdk";
import type { PlanPoint } from "./coords";
/** Geometry is in local metres. Paths are [one open line] or polygon outer+hole rings. */
export interface StreetFeature {
 readonly key:string; readonly id:string; readonly layer:string; readonly sourceIndex:number;
 readonly component:number; readonly kind:"lawn"|"crossing"|"walk"|"stairs"|"carriageway"; readonly class:string;
 readonly paths:readonly (readonly PlanPoint[])[];
}
/** Only the listed owner supplies surfaces; adjacent source tiles can complete buildings in separate modules. */
export interface StreetSurvey { readonly schema:"real-cities/street-1"; readonly tile:{readonly z:number; readonly x:number; readonly y:number};
 readonly bounds:readonly [number,number,number,number]; readonly sourceSha256:string; readonly objects:readonly StreetFeature[]; }
export type StreetLod="near"|"mid"|"far";
type V=readonly [number,number,number];
type RGB=readonly [number,number,number];
type Category="road"|"walk"|"green"|"paint"|"base";
const palette:Record<Category,RGB>={
 road:[.253,.262,.265],walk:[.45,.445,.414],green:[.35,.405,.235],paint:[.866,.856,.797],base:[.455,.421,.343],
};
/** Flat-shaded output, split by source feature. Normals and winding follow actual triangle orientation.
 * Separate faces may intentionally meet at sharp edges, never interpolate a roof/curb normal into a vertical face. */
class Triangles {
 readonly positions:number[]=[]; readonly indices:number[]=[]; readonly normals:number[]=[];
 tri(a:V,b:V,c:V):void {
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2];
  const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u,len=Math.hypot(nx,ny,nz);if(len<1e-8)return;
  const start=this.positions.length/3;this.positions.push(...a,...b,...c);this.indices.push(start,start+1,start+2);
  for(let i=0;i<3;i++)this.normals.push(nx/len,ny/len,nz/len);
 }
 quad(a:V,b:V,c:V,d:V):void {this.tri(a,b,c);this.tri(a,c,d)}
 /** Horizontal quads must face up for both +/- geographic headings. */
 top(a:PlanPoint,b:PlanPoint,c:PlanPoint,d:PlanPoint,height:number):void{
  const v=(p:PlanPoint):V=>[p[0],height,p[1]];
  const area=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])+(c[0]-a[0])*(d[1]-a[1])-(c[1]-a[1])*(d[0]-a[0]);
  if(area>0)this.quad(v(a),v(d),v(c),v(b));else this.quad(v(a),v(b),v(c),v(d));
 }
 mesh(part:string,material:string,color:RGB,stock?:GalleryStock):GalleryMesh {
  return {part,material,color,positions:new Float32Array(this.positions),normals:new Float32Array(this.normals),
   indices:this.positions.length/3>65535?new Uint32Array(this.indices):new Uint16Array(this.indices),
   roughness:stock==="marking"?.84:.93,metallic:0,...(stock?{stock,stockStrength:stock==="asphalt"?.54:.38}:{})};
 }
}
const mix=(p:PlanPoint,q:PlanPoint,t:number):PlanPoint=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
/** @param rings Polygon with 0+ holes in arbitrary winding. @param h Surface elevation, metres.
 * The intersections of successive vertex-height slabs are sorted at their midpoint. Even/odd pairs
 * therefore cover concavities and holes without a triangle fan bridging footways or islands. */
function polygonMesh(rings:readonly (readonly PlanPoint[])[],h:number):Triangles{
 const out=new Triangles(), edges:{a:PlanPoint;b:PlanPoint}[]=[];
 const levels=[...new Set(rings.flatMap(r=>r.map(p=>p[1])))].sort((a,b)=>a-b);
 for(const r of rings){let a=r.at(-1);for(const b of r){if(a&&Math.abs(a[1]-b[1])>1e-8)edges.push({a,b});a=b;}}
 const x=(e:{a:PlanPoint;b:PlanPoint},z:number)=>e.a[0]+(e.b[0]-e.a[0])*(z-e.a[1])/(e.b[1]-e.a[1]);
 for(let i=1;i<levels.length;i++){const lo=levels[i-1]!,hi=levels[i]!,mid=(lo+hi)*.5;
  const es=edges.filter(({a,b})=>(a[1]<mid)!==(b[1]<mid)).sort((a,b)=>x(a,mid)-x(b,mid));
  for(let n=0;n+1<es.length;n+=2){const a=es[n]!,b=es[n+1]!;if(x(b,mid)-x(a,mid)<1e-6)continue;
   out.top([x(a,lo),lo],[x(b,lo),lo],[x(b,hi),hi],[x(a,hi),hi],h);}
 }return out;
}
/** @param a Start. @param b End. @returns Unit left normal in east/north ground coordinates. */
function side(a:PlanPoint,b:PlanPoint):PlanPoint{
 const dx=b[0]-a[0],dz=b[1]-a[1],n=Math.hypot(dx,dz)||1;return [-dz/n,dx/n];
}
function shift(p:PlanPoint,n:PlanPoint,d:number):PlanPoint {return [p[0]+n[0]*d,p[1]+n[1]*d]}
function vertical(mesh:Triangles,a:PlanPoint,b:PlanPoint,top:number,bottom:number):void{
 mesh.quad([a[0],top,a[1]],[b[0],top,b[1]],[b[0],bottom,b[1]],[a[0],bottom,a[1]]);
}
/** @param line Surveyed route; no spline smoothing or decimation is allowed to change its alignment.
 * @param width Profile estimate unless a survey polygon exists. @param h Elevation of the top surface.
 * @param sides Expose the pedestrian pavement edge; never add a barrier across a tile or line endpoint. */
function ribbon(line:readonly PlanPoint[],width:number,h:number,sides:boolean):Triangles{
 const out=new Triangles(); const hwidth=width*.5; let last:PlanPoint|undefined;
 for(let i=1;i<line.length;i++){
  const a=line[i-1]!,b=line[i]!,normal=side(a,b);
  const l0=shift(a,normal,hwidth),r0=shift(a,normal,-hwidth),l1=shift(b,normal,hwidth),r1=shift(b,normal,-hwidth);
  out.top(l0,l1,r1,r0,h);
  if(sides){vertical(out,l1,l0,h,.0);vertical(out,r0,r1,h,.0);}
  if(last){
   // A narrow turn with a segment shorter than half the ribbon width can make a
   // miter switch sides. Butt-join regular segment quads; fill only the outside
   // bevel, so cap winding and the surveyed centreline never flip at such corners.
   const turn=last[0]*normal[1]-last[1]*normal[0];
   if(Math.abs(turn)>1e-8){
    const outside=turn>0?-hwidth:hwidth,before=shift(a,last,outside),after=shift(a,normal,outside);
    out.top(before,a,after,after,h);if(sides)vertical(out,before,after,h,.0);
   }
  }last=normal;
 }
 return out;
}
/** @param line The crossing's walking direction explicitly supplied by the source, not a road label.
 * Generate stripes transverse to the walking direction; an unknown paint colour stays neutral. */
function crossing(line:readonly PlanPoint[]):Triangles{
 const out=new Triangles(),a=line[0],b=line.at(-1);if(!a||!b)return out;
 const length=Math.hypot(b[0]-a[0],b[1]-a[1]);if(length<.7)return out;
 const normal=side(a,b),count=Math.max(2,Math.round(length/.9)),halfWidth=1.27;
 for(let i=0;i<count;i++){const u=mix(a,b,(i+.16)/count),v=mix(a,b,(i+.70)/count);
  out.top(shift(u,normal,halfWidth),shift(v,normal,halfWidth),shift(v,normal,-halfWidth),shift(u,normal,-halfWidth),.047);
 }return out;
}
/** @param survey Private, local object-level archive receipt. @param category Optional inspector isolation.
 * @returns Named street, footway and green meshes without styling a road-name label or drawing vehicles. */
export function buildSurfaces(survey:StreetSurvey,category?:"streets"|"green"):GalleryModel{
 const meshes:GalleryMesh[]=[];const [x0,z0,x1,z1]=survey.bounds;
 if(!category){const base=new Triangles();base.top([x0,z0],[x1,z0],[x1,z1],[x0,z1],-.055);
  meshes.push(base.mesh("source-extent/underlay","unclassified-ground",palette.base,"gravel"));}
 for(const f of survey.objects){
  if(category==="green"&&f.kind!=="lawn"||category==="streets"&&f.kind==="lawn")continue;
  const path=f.paths[0];if(!path||path.length<2)continue;
  const opts:readonly [Triangles,string,RGB,GalleryStock?] = f.kind==="lawn"
   ?[polygonMesh(f.paths,.012),"vegetation",palette.green]
   : f.kind==="crossing"?[crossing(path),"crosswalk-paint",palette.paint,"marking"]
   : f.kind==="carriageway"?[ribbon(path,f.class==="7"?6.7:4.15,f.class==="7"?.032:.026,false),"asphalt",palette.road,"asphalt"]
   :[ribbon(path,f.kind==="stairs"?1.5:1.75,.081,true),f.kind==="stairs"?"unresolved-stair-profile":"footway",palette.walk,"paving"];
  const [geometry,material,color,stock]=opts;if(geometry.indices.length)
   meshes.push(geometry.mesh("perm/kondratovo/"+f.key,material,color,stock));
 }
 return {meshes,facts:{"Map source tile":survey.tile.z+"/"+survey.tile.x+"/"+survey.tile.y,"Named source features":survey.objects.length,"Road width":"class estimates, not measured curb polygons","Ground height":"local datum, no claimed terrain survey","Parking":"semantic evidence, no vehicle meshes"}};
}
