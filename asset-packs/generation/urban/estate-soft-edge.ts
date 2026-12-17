import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Asset, Context, PageInput, Surface } from "../contracts";
import { dice } from "../core/geometry";
import { assetResult } from "../resolver/assets";
import { LandSurface } from "../terrain/fields";
import { featherGarden } from "./garden-edge";
import { offset } from "./metric";
import type { Slot } from "./pockets";

type Tint=readonly [number,number,number];

/** All geometry remains in a single already admitted slot’s local metric plane. */
interface SoftMesh {
  positions:number[];
  normals:number[];
  colors:number[];
  indices:number[];
}

/** @returns Independent local buffers; no per-leaf object, atlas or collider. */
function buffer():SoftMesh {
  return {positions:[],normals:[],colors:[],indices:[]};
}

/** @param m Fresh piece buffers. @param x Local metres right.
 * @param y Metres above the parcel datum. @param z Local metres forward.
 * @param nx Surface x normal. @param ny Surface y normal. @param nz Surface z normal.
 * @param tint Linear pigment, with no encoded sky, shadow, or ambient light.
 * @returns Index for the local piece. */
function vertex(m:SoftMesh,x:number,y:number,z:number,nx:number,ny:number,nz:number,tint:Tint) {
  const i=m.positions.length/3, scale=1/Math.hypot(nx,ny,nz);
  m.positions.push(x,y,z);m.normals.push(nx*scale,ny*scale,nz*scale);
  m.colors.push(...tint,1);
  return i;
}

/** @param m Local geometry. @param part Semantic part shared across LODs.
 * @param material The native material identifier. @returns One bounded batch. */
function mesh(m:SoftMesh,part:string,material:string):GalleryMesh {
  return {part,material,color:[1,1,1],roughness:.92,metallic:0,
    positions:new Float32Array(m.positions),normals:new Float32Array(m.normals),
    colors:new Float32Array(m.colors),indices:new Uint16Array(m.indices),
    surfaces:[{part:parseLocalId(part,"/estate-soft-edge"),slot:parseLocalId(part,"/estate-soft-edge"),firstIndex:0,indexCount:m.indices.length}]};
}

/** @param slot Its reserved physical limits. @param original Native fallback.
 * @param input Exact procurement job. @param meshes Fully generated foliage/soil.
 * @returns Re-measured real bounds and an unrotated ground anchor, or original
 * validated stock when a new cosmetic envelope is not finite or does not fit. */
function checked(slot:Slot,original:Asset,input:PageInput,meshes:readonly GalleryMesh[]):Asset {
  const limits={id:slot.id,seed:input.map.seed,lod:input.lod,...(input.signal&&{signal:input.signal}),
    classId:original.classId,maxWidth:slot.width,maxDepth:slot.depth};
  const result=assetResult(limits,original.providerId,original.params,meshes,0,{x:0,y:0,z:0});
  return result.issue?original:result.asset;
}

/** @param context Local authored climate/detail. @returns Whether ground-rooted
 * summer planting is appropriate without overriding a deliberate zero. */
function growing(context:Context) {
  return (context.plantCover??1)>.14 && (context.snow??0)<.62 && (context.winter??0)<.75;
}

/** @param slot Already measured native soil box beside the family activity.
 * @param asset Verified replacement source; its semantic provider/params stay.
 * @param input Exact owner seed, LOD and inherited authoring.
 * @param ground Authoritative grade at the placement, not a decorative plane.
 * @param yaw Facing of the original walk and verge in radians.
 * @returns The same reserved lawn, with a low taper into native soil.
 * The curved edge stays *inside* the former rectangle at every LOD. */
export function estateSoftVerge(slot:Slot,asset:Asset,input:PageInput,ground:Surface,yaw:number):Asset {
  if(!(ground instanceof LandSurface)||slot.width<1.6||slot.depth<1.6)return asset;
  const {width,depth,at}=slot,seed=input.map.seed,grade=ground.groundAt(at);
  if(!Number.isFinite(grade))return asset;
  const shift=dice(seed,slot.id+":pocket-edge")*Math.PI*2;
  const phase=dice(seed,slot.id+":pocket-shape")*Math.PI*2;
  // This ring is a taper, not a curb. Its outer station follows the same
  // ground triangles as the adjacent bare land and never roofs an easement.
  const profile=buffer(), n=16, turf:Tint=[.31,.43,.235];
  const localHeight=(x:number,z:number)=>ground.groundAt(offset(at,yaw,x,z))-grade;
  const middle=vertex(profile,0,.033,0,0,1,0,turf);
  for(const band of [.55,1]){
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n;
      const r=.90+.048*Math.sin(3*a+phase)+.026*Math.cos(5*a+shift);
      const x=Math.cos(a)*r*band*width/2,z=Math.sin(a)*r*band*depth/2;
      const y=localHeight(x,z)+(band===1?.006:.032);
      vertex(profile,x,y,z,band===1?x*.016:0,1,band===1?z*.016:0,turf);
    }
  }
  for(let i=0;i<n;i++){
    const j=(i+1)%n,a=1+i,b=1+j,A=1+n+i,B=1+n+j;
    profile.indices.push(middle,b,a,a,b,A,A,b,B);
  }
  // Existing terrain-frequency seasonal tint fades the outer ring into
  // the exposed land and keeps the distinct grass only in the useable core.
  // This does not allocate another decal or alter navigation on the patio.
  const {colors:unused,...soil}=mesh(profile,"lawn","garden-soil");
  void unused;
  const meshes=featherGarden([{...soil,color:turf}],at,yaw,input,ground,width,depth);
  return checked(slot,asset,input,meshes);
}

/** @param m Shared low-shrub buffer. @param x Bed-local x in metres.
 * @param z Bed-local z in metres. @param base Ground offset in metres.
 * @param radius Leaf envelope in metres. @param height Crown height in metres.
 * @param phase Angular lobe orientation. @param tint Linear leaf pigment.
 * @param n Number of perimeter vertices in each lobe ring.
 * @returns Nothing; writes one grounded, slightly irregular three-dimensional crown. */
function shrub(m:SoftMesh,x:number,z:number,base:number,radius:number,height:number,phase:number,tint:Tint,n:number) {
  const first=m.positions.length/3;
  const root:Tint=[tint[0]*.72,tint[1]*.72,tint[2]*.72];
  const top:Tint=[tint[0]*1.12,tint[1]*1.12,tint[2]*1.12];
  for(let i=0;i<n;i++){
    const a=phase+i*2*Math.PI/n, dx=Math.cos(a),dz=Math.sin(a);
    const r=radius*(.90+.08*Math.sin(3*a+phase));
    vertex(m,x+dx*r*.65,base+.008,z+dz*r*.65,dx,.25,dz,root);
    vertex(m,x+dx*r,base+height*(.45+.19*Math.cos(a-phase)),z+dz*r,dx,.70,dz,tint);
  }
  const cap=vertex(m,x+.08*radius,base+height,z-.11*radius,0,1,0,top);
  for(let i=0;i<n;i++){
    const a=first+2*i,b=first+2*((i+1)%n);
    m.indices.push(a,a+1,b,b,a+1,b+1,a+1,cap,b+1);
  }
}

/** @param m The separate low-bloom mesh. @param x Local stem x in metres.
 * @param y Height of the blossom in metres. @param z Local stem z in metres.
 * @param a Heading of a small two-face flower. @param r Flower radius in metres.
 * @param tint Linear petal pigment. @returns Nothing; a compact opaque crown. */
function bloom(m:SoftMesh,x:number,y:number,z:number,a:number,r:number,tint:Tint) {
  const sx=Math.cos(a)*r,sz=Math.sin(a)*r;
  const i=vertex(m,x-sx,y-.017,z-sz,0,1,0,tint);
  vertex(m,x+.21*sz,y+.036,z-.21*sx,0,1,0,tint);
  vertex(m,x+sx,y-.016,z+sz,0,1,0,tint);
  vertex(m,x-.60*sz,y+.011,z+.60*sx,0,1,0,tint);
  m.indices.push(i,i+1,i+3,i+1,i+2,i+3);
}

/** @param slot Certified low planted separator outside the stairs and motor lane.
 * @param asset Compatible native delivered planter, which remains the fallback.
 * @param input Owner environment and deterministic seed. @param ground Parcel terrain.
 * @param yaw Native slot orientation in radians.
 * @returns Uneven foliage groups rooted directly in that bed, or original
 * stock during authored sparse/winter contexts. Keep the existing provider,
 * no tree or accessible obstruction over the neighbouring foot-course. */
export function estateLowPlanting(slot:Slot,asset:Asset,input:PageInput,ground:Surface,yaw:number):Asset {
  const context=input.contextAt(slot.at);
  if(!growing(context)||slot.width<.56||slot.depth<1.45)return asset;
  const {width,depth,at}=slot,grade=ground.groundAt(at),seed=input.map.seed;
  if(!Number.isFinite(grade))return asset;
  const roll=(key:string)=>dice(seed,slot.id+":"+key);
  const low=buffer(),petals=buffer();
  // Scale by the signed niche and actual canopy corner bound, not precise
  // seed coordinates. Both tenders and modest mature frontages can use it.
  const tended=(context.cost??.4)*.68+(context.urbanDetail??.7)*.22+roll("care")*.10;
  const masses=depth>1.92&&roll("rhythm")<.62?3:2;
  const span=depth/(masses+.38);
  const edge=(width/2)-.075;
  for(let i=0;i<masses;i++){
    const key="cluster:"+String(i),phase=roll(key+":direction")*Math.PI*2;
    const z=(i-(masses-1)/2)*span+(roll(key+":skip")-.5)*span*.24;
    const x=(roll(key+":lean")-.5)*edge*.42;
    const radius=Math.min(edge-Math.abs(x),span*.43,depth/2-Math.abs(z)-.055);
    const y=ground.groundAt(offset(at,yaw,x,z))-grade;
    if(radius<.12||!Number.isFinite(y))continue;
    const h=(.32+.25*roll(key+":profile"))*(.76+.24*(context.plantCover??1));
    const tint:Tint=roll(key+":leaf")<.5?[.074,.159,.05]:[.118,.205,.075];
    shrub(low,x,z,y,radius,h,phase,tint,input.lod===2?6:9);
    if(input.lod===2)continue;
    const branchZ=z+Math.cos(phase)*radius*.48,branchX=x+Math.sin(phase)*radius*.22;
    const branchGrade=ground.groundAt(offset(at,yaw,branchX,branchZ))-grade;
    if(Number.isFinite(branchGrade))
      shrub(low,branchX,branchZ,branchGrade,radius*.46,h*.76,phase+1.67,tint,7);
    if(tended>0.38&&roll(key+":rose")<.26+.73*tended){
      // Low floral accents resemble ageing roses and volunteer flowers,
      // not a uniform row of identical motorway shrubs.
      const color:Tint=roll(key+":buds")>.49?[.45,.16,.17]:[.36,.097,.125];
      for(let j=0;j<(input.lod===0?8:4);j++){
        const a=phase+j*2.39996;
        const rx=radius*.53*Math.sin(a),rz=radius*.55*Math.cos(a);
        bloom(petals,x+rx,y+h*(.73+.16*roll(key+":"+String(j))),z+rz,a,.044+.021*tended,color);
      }
    }
  }
  if(!low.indices.length)return asset;
  const meshes=[mesh(low,"estate-low-planting","garden-foliage")];
  if(petals.indices.length)meshes.push(mesh(petals,"estate-seasonal-buds","garden-foliage"));
  return checked(slot,asset,input,meshes);
}
