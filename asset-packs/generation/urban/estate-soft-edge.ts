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

/** @param slot Measured soil box next to an admitted domestic use.
 * @param input Exact owner seed, LOD and inherited authoring.
 * @param ground Authoritative grade at the placement, not a decorative plane.
 * @param yaw Facing of the original walk and verge in radians.
 * @param widthFloor Minimum supported bed width in metres; never a grant to widen the slot.
 * @returns A low tapered soil course rooted wholly within the given envelope,
 * or undefined when no authoritative survey is available. */
export function estateGroundedVerge(slot:Slot,input:PageInput,ground:Surface,yaw:number,widthFloor=1.6):readonly GalleryMesh[]|undefined {
  if(!(ground instanceof LandSurface)||slot.width<widthFloor||slot.depth<1.6)return;
  const {width,depth,at}=slot,seed=input.map.seed,grade=ground.groundAt(at);
  if(!Number.isFinite(grade))return;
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
  return featherGarden([{...soil,color:turf}],at,yaw,input,ground,width,depth);
}

/** @param slot Surveyed family-yard bed. @param asset Native fallback.
 * @param input Exact owner job. @param ground Authoritative parcel grade.
 * @param yaw Original bed yaw in radians. @returns Existing or re-measured verge stock. */
export function estateSoftVerge(slot:Slot,asset:Asset,input:PageInput,ground:Surface,yaw:number):Asset {
  const meshes=estateGroundedVerge(slot,input,ground,yaw);
  return meshes?checked(slot,asset,input,meshes):asset;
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

/** @param shrub The indexed crowns already emitted for this cluster.
 * @param start First index offset owned by those crowns.
 * @param x Bed-local metres right. @param z Bed-local metres forward.
 * @returns Highest true canopy face at the vertical stem, or no support. */
function crownSurface(shrub:SoftMesh,start:number,x:number,z:number):number|undefined {
  const {indices,positions:p}=shrub;
  let upper:number|undefined;
  for(let i=start;i<indices.length;i+=3){
    const a=indices[i]!*3,b=indices[i+1]!*3,c=indices[i+2]!*3;
    const ax=p[a]!,az=p[a+2]!,bx=p[b]!-ax,bz=p[b+2]!-az,cx=p[c]!-ax,cz=p[c+2]!-az;
    const det=bx*cz-bz*cx;
    if(Math.abs(det)<1e-10)continue;
    const u=((x-ax)*cz-(z-az)*cx)/det,v=(bx*(z-az)-bz*(x-ax))/det;
    if(Math.min(u,v,1-u-v)<-1e-7)continue;
    const y=p[a+1]!+u*(p[b+1]!-p[a+1]!)+v*(p[c+1]!-p[a+1]!);
    upper=upper===undefined?y:Math.max(upper,y);
  }
  return upper;
}

/** @param m Bloom material buffer. @param stems Supporting leaf-material buffer.
 * @param x Bed-local stem x in metres. @param y Actual canopy surface at the stem.
 * @param z Bed-local stem z in metres. @param a Heading of the flower.
 * @param r Petal radius in metres. @param lift Peduncle height above the measured crown in metres.
 * @param tint Linear petal pigment. @returns A petal fan and two physical stem faces. */
function bloom(m:SoftMesh,stems:SoftMesh,x:number,y:number,z:number,a:number,r:number,lift:number,tint:Tint) {
  const dx=Math.cos(a),dz=Math.sin(a),sx=dx*r,sz=dz*r,head=y+lift;
  const i=vertex(m,x,head,z,0,1,0,tint);
  vertex(m,x-sx,head-.016,z-sz,0,1,0,tint);
  vertex(m,x+.21*sz,head+.019,z-.21*sx,0,1,0,tint);
  vertex(m,x+sx,head-.015,z+sz,0,1,0,tint);
  vertex(m,x-.60*sz,head+.010,z+.60*sx,0,1,0,tint);
  m.indices.push(i,i+1,i+4,i,i+4,i+3,i,i+3,i+2,i,i+2,i+1);
  // Real peduncle crosses the measured leaf surface and ends at the fan's
  // shared center. A bloom never floats on an estimated crown height.
  const stemTint:Tint=[.103,.196,.059],base=y-.018,width=.008;
  const tip=vertex(stems,x,head,z,0,1,0,stemTint);
  const a0=vertex(stems,x-dx*width,base,z-dz*width,-dz,.16,dx,stemTint);
  const a1=vertex(stems,x+dx*width,base,z+dz*width,-dz,.16,dx,stemTint);
  const b0=vertex(stems,x-dz*width,base,z+dx*width,dx,.16,dz,stemTint);
  const b1=vertex(stems,x+dz*width,base,z-dx*width,dx,.16,dz,stemTint);
  stems.indices.push(tip,a0,a1,tip,b0,b1);
}

/** @param slot Certified planted separator outside stairs and any motor lane.
 * @param input Owner environment and deterministic seed. @param ground Parcel terrain.
 * @param yaw Native slot orientation in radians.
 * @returns Native uneven low foliage rooted in this bed; no prefab pots,
 * tree or accessible obstruction over the neighbouring foot-course. */
export function estateLowFoliage(slot:Slot,input:PageInput,ground:Surface,yaw:number):readonly GalleryMesh[]|undefined {
  const context=input.contextAt(slot.at);
  if(!growing(context)||slot.width<.56||slot.depth<1.45)return;
  const {width,depth,at}=slot,grade=ground.groundAt(at),seed=input.map.seed;
  if(!Number.isFinite(grade))return;
  const roll=(key:string)=>dice(seed,slot.id+":"+key);
  const low=buffer(),petals=buffer(),stems=buffer();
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
    const crownStart=low.indices.length;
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
        const surface=crownSurface(low,crownStart,x+rx,z+rz);
        if(surface!==undefined)bloom(petals,stems,x+rx,surface,z+rz,a,.044+.021*tended,.029+.033*roll(key+":"+String(j)),color);
      }
    }
  }
  if(!low.indices.length)return;
  const meshes=[mesh(low,"estate-low-planting","garden-foliage")];
  if(petals.indices.length)meshes.push(mesh(stems,"estate-seasonal-stems","garden-foliage"),mesh(petals,"estate-seasonal-buds","garden-foliage"));
  return meshes;
}

/** @param slot Surveyed family-yard planting slot. @param asset Native fallback.
 * @param input Exact owner job. @param ground Authoritative parcel grade.
 * @param yaw Original bed yaw in radians. @returns Existing or rechecked foliage stock. */
export function estateLowPlanting(slot:Slot,asset:Asset,input:PageInput,ground:Surface,yaw:number):Asset {
  const meshes=estateLowFoliage(slot,input,ground,yaw);
  return meshes?checked(slot,asset,input,meshes):asset;
}
