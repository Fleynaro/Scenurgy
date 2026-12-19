/** Authentic white shell profile stays intact. These CPU-generated dielectric
 * finish patches add only the features lost with the unlicensed source atlas.
 * Details occupy actual copied surface, at a bounded depth-bias along +Z;
 * no hovering flats or painted shadows. All dimensions before normalize()
 * use the surveyed source stock axes and scale, not pixel values. */
import {parseLocalId} from "@scenurgy/contracts";
import type {GeometryBatch} from "@scenurgy/asset-sdk";
import type {V} from "@scenurgy/asset-sdk/skinned-mesh";
import type {StockRow} from "./builder";

type XY = readonly [number,number];
type Polygon = readonly XY[];
type Face = {points:readonly [V,V,V]; projection:readonly [XY,XY,XY]; unit:V};
interface Patch {
  readonly id:string;
  readonly finish:"visor"|"gasket"|"vent";
  readonly outline:Polygon;
}

/** In source XY units; the nose is x=0. From the source ray survey, the
 * top shell widens at y=6.41, lower frown sits below the crease at y=6.09,
 * and angled cheek planes occupy x=[.32,.47] beside eye lenses. */
function designs() {
  const patches: Patch[] = [
    {id:"helmet.brow-gasket",finish:"gasket",
     outline:[[-.367,6.417], [.367,6.417], [.371,6.373], [-.371,6.373]]},
  ];
  /** @param polygon - One side authored in +X first.
   * @param side - Mirror the detail while keeping face winding positive. */
  const sideOf=(polygon:Polygon,side:number):Polygon=>
    side===1?polygon:[...polygon].reverse().map(([x,y])=>[-x,y]);
  for(const s of [1,-1]){
    const side=s===1?"left":"right";
    patches.push({
      id:"helmet."+side+"-lens",finish:"visor",
      outline:sideOf([
        [.062,6.366],[.097,6.313],[.143,6.280],[.226,6.252],
        [.275,6.262],[.310,6.296],[.330,6.351],[.311,6.367],
      ],s),
    },{
      id:"helmet."+side+"-frown",finish:"vent",
      outline:sideOf([[0,6.168],[.085,6.146],[.256,6.044],[.163,6.061],[0,6.113]],s),
    });
    // Six identical raised-ink slots, not holes. Names and y offsets are
    // stable under stature scaling and rigid head motion.
    for(let i=0;i<6;i++){
      const x=.324+i*.020, y=6.015+i*.022;
      patches.push({id:"helmet."+side+"-cheek-vent-"+(i+1),finish:"vent",
        outline:sideOf([[x-.008,y+.022],[x+.001,y+.026],[x+.017,y-.010],[x+.007,y-.013]],s)});
    }
  }
  return patches;
}

/** Directed side test; absolute units squared. Positive is left of the edge. */
const edge=(a:XY,b:XY,p:XY)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
/** @param face - Front triangle whose XY projection is positively oriented.
 * @param outline - Any convex surface recipe, clockwise or anticlockwise.
 * @returns Intersection polygon, vertices retained at exact triangle edges.
 */
function clip(face:Face, outline:Polygon):XY[] {
  let poly=[...outline];
  for(let e=0;e<3;e++){
    if(!poly.length) break;
    const a=face.projection[e]!, b=face.projection[(e+1)%3]!, next:XY[]=[];
    for(let i=0;i<poly.length;i++){
      const p=poly[i]!,q=poly[(i+1)%poly.length]!;
      const x=edge(a,b,p),y=edge(a,b,q);
      if(x>=0) next.push(p);
      if((x<0)!==(y<0)){
        const t=x/(x-y);
        next.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])]);
      }
    }
    poly=next;
  }
  return poly;
}

/** @param row - Surveyed exact helmet with shell as largest component.
 * @returns Sign-correct front faces. Omit faces steeper than ~83 degrees:
 * near-grazing face projections could put a cosmetic chip under the shell.
 */
function faces(row:StockRow):Face[]{
  const result:Face[]=[];
  const indices=row.sections[0];
  if(!indices || indices.length!==394*3) throw Error("Helmet shell identity mismatch");
  for(let i=0;i<indices.length;i+=3){
    const a=row.positions[indices[i]!]!,b=row.positions[indices[i+1]!]!,c=row.positions[indices[i+2]!]!;
    const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
    const x=u[1]!*v[2]!-u[2]!*v[1]!,y=u[2]!*v[0]!-u[0]!*v[2]!,z=u[0]!*v[1]!-u[1]!*v[0]!;
    const n=Math.hypot(x,y,z);
    if(n>0 && z/n>.12)
      result.push({points:[a,b,c],projection:[[a[0],a[1]],[b[0],b[1]],[c[0],c[1]]],unit:[x/n,y/n,z/n]});
  }
  return result;
}

/** @param face - Positively projected triangle. @param point - An XY point.
 * @returns Testable Z projection by barycentric area interpolation. */
function depth(face:Face,point:XY):number {
  const [a,b,c]=face.projection;
  const sum=edge(a,b,c);
  return (face.points[0][2]*edge(b,c,point)+face.points[1][2]*edge(c,a,point)+
          face.points[2][2]*edge(a,b,point))/sum;
}

/** @param row - One verified helmet shell.
 * @param normalize - Raw stock XYZ to engine bind space. @param joint -
 * Head's canonical index (rigid), not the input GLB palette index.
 * @returns Three standalone material streams with ranges for each contour.
 */
export function helmetDetails(row:StockRow,normalize:(p:V)=>V,joint:number){
  const shell=faces(row);
  const streams=new Map<Patch["finish"],{
    p:number[]; n:number[]; ix:number[]; ranges:GeometryBatch["surfaces"][number][];
  }>();
  /** Hidden inside front/back lip shells stay unseen even if XY outlines
   * overlap. Tolerance 0.0002 source units accommodates adjacent float faces.
   */
  function covered(point:XY,z:number){
    return shell.some(f=>{
      const [a,b,c]=f.projection;
      return edge(a,b,point)>=-1e-8 && edge(b,c,point)>=-1e-8 && edge(c,a,point)>=-1e-8 &&
        depth(f,point)>z+0.0002;
    });
  }
  for(const patch of designs()){
    let batch=streams.get(patch.finish);
    if(!batch){batch={p:[],n:[],ix:[],ranges:[]};streams.set(patch.finish,batch)}
    const first=batch.ix.length;
    for(const face of shell){
      const poly=clip(face,patch.outline);
      if(poly.length<3) continue;
      for(let k=1;k<poly.length-1;k++){
        const a=poly[0]!, b=poly[k]!, c=poly[k+1]!;
        const area=edge(a,b,c);
        if(Math.abs(area)<1e-8) continue;
        const mid:XY=[(a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3];
        if(covered(mid,depth(face,mid))) continue;
        for(const point of (area>0?[a,b,c]:[a,c,b])){
          const [x,y,z]=normalize([point[0],point[1],depth(face,point)]);
          // Submillimetre raster bias follows the original surface exactly
          // in XY, remains below the surrounding helmet contour, and does
          // not change geometry as the camera moves.
          batch.ix.push(batch.p.length/3);batch.p.push(x,y,z+0.0006);batch.n.push(...face.unit);
        }
      }
    }
    if(batch.ix.length===first) throw Error("Unsupported surface recipe "+patch.id);
    batch.ranges.push({firstIndex:first,indexCount:batch.ix.length-first,
      slot:parseLocalId(patch.id,"/stormtrooper/cosmetic")});
  }
  const geometry:GeometryBatch[]=[...streams].map(([id,b])=>{
    const j=new Float32Array(b.p.length/3*4), w=new Float32Array(j.length);
    for(let i=0;i<j.length;i+=4){ j[i]=joint;w[i]=1 }
    return { id:parseLocalId(id,"/stormtrooper/finish"),positions:new Float32Array(b.p),
      normals:new Float32Array(b.n),indices:new Uint16Array(b.ix),
      surfaces:b.ranges,mapping:{kind:"triplanar",metresPerUnit:0.04},
      skin:{indices:j,weights:w,morphs:[]}};
  });
  return geometry;
}
