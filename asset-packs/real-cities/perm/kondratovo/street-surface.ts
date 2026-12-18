import type { GalleryMesh, GalleryModel, GalleryStock } from "@scenurgy/asset-sdk";
import type { PlanPoint } from "./coords";
import { parkingBayOutline } from "./chunks/15-21490-9903/streets/parking-bay";
import { crossingFinish } from "./chunks/15-21490-9903/streets/finishes";
import { vergeBlades } from "./verge-detail";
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
 road:[.435,.436,.418],walk:[.45,.445,.414],green:[.34,.413,.225],paint:[.755,.743,.684],base:[.38,.389,.379],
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
function crossing(line:readonly PlanPoint[],extent=2.54,pigment:0|1=0):Triangles{
 const out=new Triangles(),a=line[0],b=line.at(-1);if(!a||!b)return out;
 const length=Math.hypot(b[0]-a[0],b[1]-a[1]);if(length<.7)return out;
 const normal=side(a,b),count=Math.max(2,Math.round(length/.9)),halfWidth=extent/2;
 for(let i=0;i<count;i++){const u=mix(a,b,(i+(pigment?.57:.07))/count),v=mix(a,b,(i+(pigment?.95:.48))/count);
  out.top(shift(u,normal,halfWidth),shift(v,normal,halfWidth),shift(v,normal,-halfWidth),shift(u,normal,-halfWidth),.047);
 }return out;
}
/** @param feature One physical carriageway. @param marks Only archived pedestrian crossings.
 * A transverse painted span is better evidence for the carriageway width than its functional class,
 * but it is still not an archival curb outline. Reject partial, offset and oblique lines. */
function roadWidth(feature:StreetFeature,marks:readonly StreetFeature[]):{width:number;count:number}{
 const road=feature.paths[0]??[],estimates:number[]=[];
 for(const mark of marks){const line=mark.paths[0],a=line?.[0],b=line?.at(-1);if(!a||!b)continue;
  const dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz),cx=(a[0]+b[0])/2,cz=(a[1]+b[1])/2;
  if(L<3||L>16)continue;
  let best=Infinity,span=0;
  for(let i=1;i<road.length;i++){const p=road[i-1]!,q=road[i]!,ux=q[0]-p[0],uz=q[1]-p[1],rr=ux*ux+uz*uz;
   if(rr<.01)continue;const t=Math.max(0,Math.min(1,((cx-p[0])*ux+(cz-p[1])*uz)/rr));
   const distance=Math.hypot(p[0]+ux*t-cx,p[1]+uz*t-cz);
   if(distance<best){best=distance;span=Math.abs(ux*dz-uz*dx)/Math.sqrt(rr);}
  }
  if(best<=1.65&&span/L>.90)estimates.push(span);
 }
 estimates.sort((a,b)=>a-b);
 const used=estimates.length,mid=Math.floor(used/2);const width=used?(used%2?estimates[mid]!:(estimates[mid-1]!+estimates[mid]!)/2):(feature.class==="7"?6.7:4.15);
 return {width,count:used};
}
/** @param survey Private, local object-level archive receipt. @param category Optional inspector isolation.
 * @returns Named street, footway and green meshes without styling a road-name label or drawing vehicles. */
export function buildSurfaces(survey:StreetSurvey,category?:"streets"|"green", lod:StreetLod="near"):GalleryModel{
 const meshes:GalleryMesh[]=[];const crossings=survey.objects.filter(f=>f.kind==="crossing");let constrained=0;
 // A single neutral display support is added outside this source builder; there is no stacked
 // rectangle at the crop boundary competing with it for sub-centimetre depth precision.
 const bay=category!=="green"?parkingBayOutline(survey.objects):undefined;
 if(bay)meshes.push(polygonMesh([bay],.019).mesh("perm/kondratovo/parking/observed-bay-north","unmarked-bay-asphalt",[.445,.439,.418],"asphalt"));
 for(const f of survey.objects){
  if(category==="green"&&f.kind!=="lawn"||category==="streets"&&f.kind==="lawn")continue;
  const path=f.paths[0];if(!path||path.length<2)continue;
  const profile=f.kind==="carriageway"?roadWidth(f,crossings):{width:0,count:0};if(profile.count)constrained++;
  const opts:readonly [Triangles,string,RGB,GalleryStock?] = f.kind==="lawn"
   ?[polygonMesh(f.paths,.012),"vegetation",palette.green]
   : f.kind==="crossing"?[crossing(path,crossingFinish[f.id]?.extent),"crosswalk-paint",palette.paint,"marking"]
   : f.kind==="carriageway"?[ribbon(path,profile.width,f.class==="7"?.032:.026,false),"asphalt",palette.road,"asphalt"]
   :[ribbon(path,f.kind==="stairs"?1.5:1.75,.081,true),f.kind==="stairs"?"unresolved-stair-profile":"footway",palette.walk,"paving"];
  const [geometry,material,color,stock]=opts;if(geometry.indices.length)
   meshes.push(geometry.mesh("perm/kondratovo/"+f.key,material,color,stock));
  if(f.kind==="crossing"&&crossingFinish[f.id]?.yellow){const yellow=crossing(path,crossingFinish[f.id]!.extent,1);
   meshes.push(yellow.mesh("perm/kondratovo/"+f.key+"/yellow","weathered-yellow-marking",[.666,.563,.293],"marking"));}
  if(f.kind==="lawn"){const micro=vergeBlades(f,lod);if(micro)meshes.push(micro)}
 }
 return {meshes,facts:{"Map source tile":survey.tile.z+"/"+survey.tile.x+"/"+survey.tile.y,"Named source features":survey.objects.length,"Roads with crossing-span evidence":constrained,"Road width":"mapped transverse crossing spans where available, class estimates otherwise; no measured curb polygons","Ground height":"local datum, no claimed terrain survey","Parking":"semantic evidence, no vehicle meshes"}};
}
