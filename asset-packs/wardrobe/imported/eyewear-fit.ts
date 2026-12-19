import { araBinding } from "@scenurgy/characters-pack/ara-binding";
import { outwardTriangle, wearableColor, type GalleryMesh, type WearableFitContext } from "@scenurgy/asset-sdk";
import type native from "./generated/original-aviators";
import type recipes from "./generated/eyewear-recipes";

/** The common installer does not receive hard-coded source offsets.
 * Solo GLB streams, logical parts, UV seams and thickness metadata come
 * from the same signed export. No fitted vertices live in this recipe. */
export type OpticalMesh=typeof native;
export type OpticalRecipe=typeof recipes[keyof typeof recipes];
type StationChart={
  readonly stations:number; readonly sides:number; readonly radiusUm:number;
  readonly hinge?:number;readonly rest?:number;readonly end?:number; readonly nose?:number;readonly phaseTransport?:boolean;
};
function chart(recipe:OpticalRecipe,id:string):StationChart{
  const result=(recipe.placement as Readonly<Record<string,StationChart>>)[id];
  if(!result)throw Error("Missing original optical station chart "+id);
  return result;
}

type V = readonly [number,number,number];
type Reference = { eyeL:V;eyeR:V;earL:V;earR:V;bridge:V;sourceSkull:V };
type Part = {id:string;vertex:number;vertices:number;start:number;count:number};

const add=(a:V,b:V,k=1):V=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
const sub=(a:V,b:V)=>add(a,b,-1);
const dot=(a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:V,b:V):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const mix=(a:V,b:V,t:number)=>add(a,sub(b,a),t);
const scale=(v:V,k:number):V=>[v[0]*k,v[1]*k,v[2]*k];
function get<T>(a:ArrayLike<T>,i:number):T {
  const value=a[i];if(value===undefined)throw Error("Incomplete original Ara glasses stream");return value;
}
function norm(p:V):V {
  const n=Math.hypot(...p);if(!(n>1e-8))throw Error("Invalid Ara glasses support axis");
  return scale(p,1/n);
}
function mean(a:readonly V[]):V {
  if(!a.length)throw Error("No physical glasses support");
  return a.reduce<V>((sum,p)=>add(sum,p,1/a.length),[0,0,0]);
}
function read(p:ArrayLike<number>,i:number):V{
  return [get(p,i*3),get(p,i*3+1),get(p,i*3+2)];
}
function decode(x:string){
  return Uint8Array.from(atob(x),c=>c.charCodeAt(0)).buffer;
}
/** Pre-decode once per distinct item, never per equipped character. */
function prepare(data:OpticalMesh,recipe:OpticalRecipe){
  if(data.source!==recipe.source)throw Error("Eyewear registration does not belong to this source");
  const sourceReference=data.reference as unknown as Reference;
  const resources=data.materials.map(row=>({
  name:row.name,positions:new Float32Array(decode(row.positions)),normals:new Float32Array(decode(row.normals)),
  uv:new Float32Array(decode(row.uv)),indices:new Uint16Array(decode(row.indices)),parts:row.parts as readonly Part[],
}));

const sEye=mix(sourceReference.eyeL,sourceReference.eyeR,.5);
const originalSpan=Math.hypot(...sub(sourceReference.eyeL,sourceReference.eyeR));
const rim=resources.find(m=>m.name===recipe.frame);
const lenses=resources.find(m=>m.name===recipe.lenses);
if(!rim||!lenses||resources.length!==2)throw Error("Unsigned frame or lens pair");
const padded=rim.parts.some(p=>p.id.startsWith("nose.pad."));
const rims=rim.parts.filter(part=>part.id.startsWith("rim."));
// Paired restoration preserves a mirror finish even if just one rim
// triggered the source diagnostic. Runtime checks both native sides.
if(rims.some(p=>chart(recipe,p.id).phaseTransport))
  for(const part of rims)transport(part,rim,recipe);
return {resources:[rim,lenses] as const,sEye,originalSpan,sourceReference,padded,recipe};
}

/** Right-handed frame registered to the current unposed eye datums, not
 * the bounding box of a hairstyle, crest or posed character. */
function eyeFrame(ctx:WearableFitContext){
  const l=ctx.anchor("leftEye").at,r=ctx.anchor("rightEye").at;
  const center=mix(l,r,.5),x=norm(sub(l,r));
  const z=norm(add([0,0,1],x,-x[2])),y=norm(cross(z,x));
  const world=(p:V)=>add(center,add(add(scale(x,p[0]),y,p[1]),z,p[2]));
  const vector=(p:V)=>add(add(scale(x,p[0]),y,p[1]),z,p[2]);
  const local=(p:V):V=>{const d=sub(p,center);return [dot(d,x),dot(d,y),dot(d,z)];};
  return {local,world,vector,span:Math.hypot(...sub(l,r))};
}
type T = readonly [V,V,V];
function faceProjection(tris:readonly T[], x:number,y:number,depthAxis:0|2,sign:number){
  const [u,v]=depthAxis===2?[0,1] as const:[2,1] as const;
  let found=-Infinity;
  for(const [a,b,c] of tris){
    const ab=b[u]-a[u],ac=c[u]-a[u],bb=b[v]-a[v],bc=c[v]-a[v],den=ab*bc-ac*bb;
    if(Math.abs(den)<1e-10)continue;
    const dx=x-a[u],dy=y-a[v];
    const r=(dx*bc-dy*ac)/den,s=(ab*dy-bb*dx)/den;
    if(r< -1e-6||s< -1e-6||r+s>1+1e-6)continue;
    const result=(a[depthAxis]+(b[depthAxis]-a[depthAxis])*r+(c[depthAxis]-a[depthAxis])*s)*sign;
    found=Math.max(found,result);
  }
  return Number.isFinite(found)?found*sign:undefined;
}
function support(ctx:WearableFitContext,frame:ReturnType<typeof eyeFrame>){
  const src=araBinding(ctx.body);
  const cache=new Map<number,V>();
  function value(id:number){
    let hit=cache.get(id);
    if(!hit){hit=frame.local(src.point(id));cache.set(id,hit);}
    return hit;
  }
  function faces(...names:string[]){
    const out:T[]=[];
    for(const id of names){
      const t=src.triangles(id);
      for(let i=0;i<t.length;i+=3)out.push([value(get(t,i)),value(get(t,i+1)),value(get(t,i+2))]);
    }
    return out;
  }
  const face=faces("face","nose");
  const ears={left:faces("ear.left"),right:faces("ear.right")};
  // Follow the same physically measured upper nose band as the authentic
  // upstream template. Barycentric projection also covers coarse LODs
  // that do not happen to put a vertex through the middle of the bridge.
  const bridge:number[]=[];
  for(const x of [-.004,0,.004])for(const y of [-.004,0,.004]){
    const q=faceProjection(face,x,y,2,1);if(q!==undefined)bridge.push(q);
  }
  if(!bridge.length)throw Error("No actual Ara nasal bridge supports original eyeglasses");
  function auricle(side:"left"|"right",sign:1|-1):V{
    const anchor=frame.local(ctx.anchor(side+"Ear").at);
    const rows=ears[side].flatMap(p=>p).filter(p=>Math.abs(p[1])<.034&&p[0]*sign>0);
    if(!rows.length)throw Error("Missing physical ear surface for original Ara eyeglasses on "+side);
    const picked=rows.reduce((best,p)=>p[0]*sign>best[0]*sign?p:best);
    // Very long fictional pinna tips are not realistic temple rests.
    // Compare actual support around the ear's registered root, not race.
    if(Math.abs(picked[0]-anchor[0])>.042||Math.abs(picked[2]-anchor[2])>.042)
      throw Error("Original eyeglasses cannot rest on this outer ear shape");
    return picked;
  }
  return {bridge:Math.max(...bridge),face,ears,auricle};
}

/** All of the upstream tubing is indexed by arc length in V. Keep the
 * authored loops, seam, taper and winding. Only move their fitted centres. */
type Source = {
  positions:Float32Array;normals:Float32Array;uv:Float32Array;
  indices:Uint16Array;parts:readonly Part[];
};
function cord(part:Part,src:Source,points:Float32Array,recipe:OpticalRecipe){
  const byStation=new Map<number,number[]>();
  for(let i=part.vertex;i<part.vertex+part.vertices;i++){
    const v=get(src.uv,2*i+1);
    let row=byStation.get(v);
    if(!row)byStation.set(v,row=[]);row.push(i);
  }
  const rings=[...byStation].sort((a,b)=>b[0]-a[0]).map(([,ids])=>ids);
  const spec=chart(recipe,part.id);
  if(rings.length!==spec.stations||rings.some(row=>row.length!==spec.sides+1))throw Error("Wrong original Ara cord topology");
  const centers=rings.map(row=>mean(row.filter(i=>get(src.uv,i*2)<.9999).map(i=>read(points,i))));
  return {rings,centers};
}
/** Some exported tubes abruptly switch their local up axis at
 * vertical tangents. Correct this phase twist ONCE before fitting;
 * the original site centres, radius at each corner, chart and indices
 * remain unchanged. No extra geometry or changed lens outline.
 * This gate is based on a winding witness, not a product selector. */
function transport(part:Part,src:Source,recipe:OpticalRecipe){
  const {centers,rings}=cord(part,src,src.positions,recipe);
  const last=centers.length-1;
  const c=(i:number)=>get(centers,(Math.floor(i)+last)%last);
  const ref=norm(cross(sub(c(last/2),c(0)),sub(c(3*last/4),c(last/4))));
  for(const [k,row] of rings.entries()){
    const t=norm(sub(c(k+1),c(k-1)));
    const b=norm(cross(t,ref)),a=norm(cross(b,t)),center=get(centers,k);
    for(const i of row){
      const phase=2*Math.PI*get(src.uv,2*i);
      const unit=add(scale(a,Math.cos(phase)),b,Math.sin(phase));
      const dist=Math.hypot(...sub(read(src.positions,i),center));
      src.positions.set(add(center,unit,dist),i*3);
      src.normals.set(unit,i*3);
    }
  }
  for(let i=part.start;i<part.start+part.count;i+=3){
    if(!outwardTriangle(src.positions,src.normals,src.indices,i))
      throw Error("Rim phase transport did not resolve folded corners");
  }
}

function closeRim(track:readonly V[],p:V){
  let best=Infinity,at=get(track,0);
  for(let i=1;i<track.length;i++){
    const a=get(track,i-1),b=get(track,i),ab=sub(b,a),d=dot(ab,ab);
    const q=d>1e-12?mix(a,b,Math.max(0,Math.min(1,dot(sub(p,a),ab)/d))):a;
    const v=sub(q,p),score=dot(v,v);
    if(score<best){best=score;at=q;}
  }
  return at;
}

/** Sutherland–Hodgman in the wearer's native eye frame. The intersection
 * vertices are temporary contact witnesses only, never new eyeglass faces. */
function inside(poly:readonly V[],signed:(point:V)=>number){
  const out:V[]=[];
  if(!poly.length)return out;
  let a=get(poly,poly.length-1),u=signed(a);
  for(const b of poly){
    const v=signed(b);
    if((u<0)!==(v<0))out.push(mix(a,b,u/(u-v)));
    if(v>=0)out.push(b);
    a=b;u=v;
  }
  return out;
}

/** Find a continuous route over, then BEHIND, the helix, not through its
 * outermost point. A simple ear-centre landmark cannot tell us where its
 * rear fold ends. Sweep the original source arm down the actual triangles.
 * The one free height is shared by all three original segments. */
function routedTemple(sign:1|-1,face:readonly T[],pin:readonly T[],ear:V,hinge:V,amount:number,anchor:V,stature:number,radius:number){
  // The measured source stock changes collision clearance, but never
  // the artist's actual tube diameter. All distances are in metres.
  const extra=radius-.001;
  const bound=.0012+1.10*extra;
  const scale=Math.max(.86,Math.min(1.16,amount));
  const span=ear[0]*sign;
  const rimRegion=pin.flatMap(p=>p).filter(p=>p[0]*sign>span-.009*scale);
  const back=Math.min(...rimRegion.map(p=>p[2]));
  const rest=Math.max(ear[2]-.024*scale,Math.min(ear[2]-.003*scale,back+.004*scale));
  const low=rest-.035*scale;
  const candidates=[...pin,...face].filter(t=>t.some(p=>p[0]*sign>hinge[0]*sign-.016)&&
    t.some(p=>p[2]>low-.005)&&t.some(p=>p[2]<hinge[2]+.005)&&
    t.some(p=>p[1]<.052)&&t.some(p=>p[1]>-.024));
  // Each x/z centre is fixed; each y is 'constant + gain * apexHeight'.
  type Knot = {x:number;z:number;constant:number;gain:number};
  function route(inset:number,tailInset:number,bow:number,offset:number){
    const rear=rest+offset*scale,heel=rear-.029*scale;
    const x=span-inset*scale;
    const points:Knot[]=[
      {x:hinge[0]*sign,z:hinge[2],constant:hinge[1],gain:0},
      {x:(hinge[0]*sign+x)/2+bow,z:(hinge[2]+rear)/2,constant:hinge[1]/2,gain:.5},
      {x,z:rear,constant:0,gain:1},
      {x:span-tailInset*scale,z:heel,constant:-.013*scale,gain:0},
    ];
    let height=0;
    for(let i=1;i<points.length;i++){
      const a=get(points,i-1),b=get(points,i);
      const dz=b.z-a.z, slope=(b.x-a.x)/dz;
      const r=.0011+extra, w=r*Math.hypot(1,slope);
      const under=(i===3 ? .00206 : .00124)+extra;
      const delta=(p:V)=>p[0]*sign-a.x-slope*(p[2]-a.z);
      for(const tri of candidates){
        if(tri.every(p=>p[2]<b.z-r)||tri.every(p=>p[2]>a.z+r))continue;
        if(tri.every(p=>delta(p)>w)||tri.every(p=>delta(p)<-w))continue;
        let poly=inside(tri,p=>p[2]-b.z+r);
        poly=inside(poly,p=>a.z+r-p[2]);
        poly=inside(poly,p=>delta(p)+w);
        poly=inside(poly,p=>w-delta(p));
        for(const p of poly){
          const t=(p[2]-a.z)/dz;
          const rise=p[1]+under-(a.constant+(b.constant-a.constant)*t);
          const gain=a.gain+(b.gain-a.gain)*t;
          if(rise<=0)continue;
          if(gain<=0||rise/gain>.036*scale)return;
          height=Math.max(height,rise/gain);
        }
      }
    }
    return points.map((q):V=>[sign*q.x,q.constant+height*q.gain,q.z]);
  }
  /** A short end hook runs beside the skull. Overhead support alone no
   * longer makes sense there: scalp overhangs do not block a side fit.
   * Clip the actual triangles against a conservative eight-sided sleeve
   * around the existing source tube. Test all finite sides as well
   * as its two ends; emit no geometry other than the original ring. */
  function blocked(a:V,b:V,stock:readonly T[]){
    const axis=norm(sub(b,a)),length=dot(axis,sub(b,a));
    const x=norm(cross([1,0,0],axis)),y=cross(axis,x);
    const axes=[x,y,norm(add(x,y)),norm(sub(x,y))];
    const sleeve=.00106+extra;
    for(const tri of stock){
      if(tri.every(p=>sign*p[0]<Math.min(a[0]*sign,b[0]*sign)-bound))continue;
      if(tri.every(p=>p[2]>a[2]+bound)||tri.every(p=>p[2]<b[2]-bound))continue;
      if(tri.every(p=>p[1]>a[1]+bound)||tri.every(p=>p[1]<b[1]-bound))continue;
      let poly=inside(tri,p=>dot(axis,sub(p,a))+.0002);
      poly=inside(poly,p=>length-dot(axis,sub(p,a))+.0002);
      for(const n of axes){
        if(!poly.length)break;
        poly=inside(poly,p=>sleeve+dot(n,sub(p,a)));
        poly=inside(poly,p=>sleeve-dot(n,sub(p,a)));
      }
      if(poly.length)return true;
    }
    return false;
  }
  function tuck(arm:V[]){
    const pivot=get(arm,2);
    const stock=candidates.filter(tri=>tri.some(p=>p[2]<pivot[2]+.002)&&tri.some(p=>p[1]<pivot[1]+.002));
    const heelY=-.017*scale;
    for(const length of [.015,.017,.019,.021,.024,.027,.029]){
      const heelZ=Math.min(pivot[2]-length*scale,back-.008*scale);
      const scalp=faceProjection(stock,heelZ,heelY,0,sign);
      if(scalp===undefined)continue;
      for(const clearance of [.00135,.00175,.00225,.00295,.00345]){
        const tail:V=[scalp+sign*(clearance+extra),heelY,heelZ];
        if(tail[0]*sign>span-.001||blocked(pivot,tail,stock))continue;
        arm[3]=tail;
        return arm;
      }
    }
    return undefined;
  }
  // The crown of a stylised or coarsely sampled ear may be far from
  // its root. Retain real support over the helix, but do not let the
  // extension pivot migrate up the scalp on the other side of the ear.
  let closest=Infinity;
  for(const [inset,tip] of [[.008,.009],[.007,.007],[.006,.006],[.0045,.0045],[.003,.003]] as const)
    for(const bow of [.002,.005,.008])
      for(const offset of [0,.003,.006,.009,-.003]){
        const result=route(inset,tip,bow,offset);
        if(!result)continue;
        const reach=Math.hypot(...sub(get(result,2),anchor));
        if(reach<.041*stature/1.74){
          const tucked=tuck(result);
          if(tucked)return tucked;
        }
        closest=Math.min(closest,reach);
      }
  throw Error("No genuine over-ear route for original Ara temple "+JSON.stringify({sign,ear,back,rest,span,hinge,anchor,closest}));
}

function relativeRotation(v:V,from:V,to:V){
  const a=norm(from),b=norm(to),w=cross(a,b),d=dot(a,b);
  if(d<-.88)throw Error("Original glasses temple bend exceeds its hinge");
  // Rodrigues shortest-arc transform of original ring corner and normal.
  return add(add(v,cross(w,v)),cross(w,cross(w,v)),1/(1+d));
}
const finish=(x:unknown)=>{
  if(typeof x!=="number")throw Error("Invalid original eyeglasses finish selector");
  return wearableColor(x);
};

/** One calibration family, independent of product names, sides, stock,
 * lens contour, material and the presence of separate pads. */
export function opticalFitter(data:OpticalMesh,recipe:OpticalRecipe) {
  const prepared=prepare(data,recipe);
  return (ctx:WearableFitContext)=>fit(ctx,prepared);
}

function fit(ctx:WearableFitContext,prepared:ReturnType<typeof prepare>):readonly GalleryMesh[]{
  const {resources,sEye,sourceReference,originalSpan,padded,recipe}=prepared;
  const frame=eyeFrame(ctx), land=support(ctx,frame);
  const hScale=frame.span/originalSpan;
  if(hScale<.72||hScale>1.34)throw Error("This original frame cannot match this pupil separation");
  const vScale=.60+.40*hScale;
  const refBridge=sourceReference.bridge[2]-sEye[2];
  let shift=land.bridge-refBridge;
  if(shift<-.034||shift>.036)throw Error("Original eyeglasses require a supported nasal bridge offset");
  const optical=(p:V):V=>[(p[0]-sEye[0])*hScale,(p[1]-sEye[1])*vScale,p[2]-sEye[2]+shift];
  const opticalN=(n:V)=>norm([n[0]/hScale,n[1]/vScale,n[2]]);
  // Move both real lenses and their rims together if cheek/brow geometry
  // underneath a front view is fuller. Keep a strict shift limit so a
  // deeply different face does not merely get floating eyewear.
  let reserve=0;
  const [front,lenses]=resources;
  for(let i=0;i<lenses.positions.length/3;i+=5){
    const q=optical(read(lenses.positions,i)),z=faceProjection(land.face,q[0],q[1],2,1);
    if(z!==undefined)reserve=Math.max(reserve,z+.0015-q[2]);
  }
  // An integral saddle has no flexible nose pads. Include the actual
  // swept outer rim stock in its front support, not only the lens centres.
  if(!padded)for(const part of front.parts){
    if(!part.id.startsWith("rim."))continue;
    for(let i=part.vertex;i<part.vertex+part.vertices;i++){
      const q=optical(read(front.positions,i)),z=faceProjection(land.face,q[0],q[1],2,1);
      if(z!==undefined)reserve=Math.max(reserve,z+.00030-q[2]);
    }
  }
  if(reserve>.014)throw Error("Original eyeglasses need more optical clearance than their pads allow");
  shift+=Math.max(0,reserve);
  const heads=ctx.joint("head");

  function temple(
    side:"left"|"right",part:Part,src:Source,positions:Float32Array,normals:Float32Array,track:readonly V[],
  ){
    const sign=side==="left"?1:-1, ear=land.auricle(side,sign);
    const {rings:order,centers:raw}=cord(part,src,src.positions,recipe);
    const arm=chart(recipe,part.id);
    if(arm.hinge===undefined||arm.rest===undefined||arm.end===undefined)
      throw Error("Missing source hinge/auricle/hook signature");
    if(arm.hinge>arm.end){order.reverse();raw.reverse();}
    const rest=Math.abs(arm.rest-arm.hinge),last=order.length-1;
    if(rest<1||rest>=last)throw Error("Ear pivot outside original arm");
    const hinge=closeRim(track,optical(get(raw,0)));
    const path=routedTemple(sign,land.face,land.ears[side],ear,hinge,hScale,
      frame.local(ctx.anchor(side+"Ear").at),ctx.body.target.stature,arm.radiusUm/1e6);
    // Interpolate any additional original UV stations along the common
    // four support knots. A three-segment source is moved exactly.
    const dst=order.map((_,i)=>{
      const u=i<=rest?2*i/rest:2+(i-rest)/(last-rest);
      const j=Math.floor(u);
      return j===u?get(path,j):mix(get(path,j),get(path,j+1),u-j);
    });
    const above=get(dst,rest);
    const oldDistance=Math.hypot(...sub(get(raw,rest),get(raw,0)));
    const travel=Math.hypot(...sub(above,hinge));
    if(travel<oldDistance*.68||travel>oldDistance*1.35||hinge[2]-above[2]<.055)
      throw Error("Original Ara temple reach does not match "+side+" ear");
    for(const [k,ring] of order.entries()){
      const j=Math.max(0,k-1),q=Math.min(last,k+1);
      const old=sub(get(raw,q),get(raw,j)),next=sub(get(dst,q),get(dst,j));
      for(const i of ring){
        const v=sub(read(src.positions,i),get(raw,k));
        positions.set(add(get(dst,k),relativeRotation(v,old,next)),3*i);
        normals.set(norm(relativeRotation(read(src.normals,i),old,next)),3*i);
      }
    }
  }
  function pad(part:Part,src:Source,positions:Float32Array,track:readonly V[]){
    const all=Array.from({length:part.vertices},(_,i)=>read(positions,part.vertex+i));
    const front=Math.max(...all.map(p=>p[2]));
    const rear=Math.min(...all.map(p=>p[2]));
    const mount=mean(all.filter(p=>front-p[2]<1e-7));
    const support=closeRim(track,mount);
    let correction=-Infinity;
    const project=(p:V)=>{
      const z=faceProjection(land.face,p[0],p[1],2,1);
      if(z!==undefined)correction=Math.max(correction,z+.00030-p[2]);
    };
    for(const p of all)project(p);
    // Also sample within each face. The dome's shallow rear bevel can be
    // closer to the skin than the centre or the rearmost single vertex.
    for(let i=part.start;i<part.start+part.count;i+=3){
      const a=read(positions,get(src.indices,i)),b=read(positions,get(src.indices,i+1)),c=read(positions,get(src.indices,i+2));
      project(mean([a,b,c]));project(mix(a,b,.5));project(mix(b,c,.5));project(mix(c,a,.5));
    }
    if(Math.abs(correction)>.018)throw Error("Original Ara nose pads would float too far from this bridge");
    // Stretch just the forward pole of the original pad into its integral
    // rim seat. Repeated seam positions receive exactly the same offset.
    const shift=sub(support,add(mount,[0,0,correction]));
    for(let i=part.vertex;i<part.vertex+part.vertices;i++){
      const p=read(positions,i);
      const depth=(p[2]-rear)/(front-rear),inset=Math.max(0,(depth-.69)/.31);
      positions.set(add(add(p,[0,0,correction]),shift,inset*inset),i*3);
    }
  }

  /** An integral bridge is a contact, not a floating decorative bar.
   * Its ends stay in the existing rims; seat only its interior stations
   * onto the measured nasal surface. Vertex, edge and triangle witnesses
   * share the same influence, so an endpoint cannot disconnect. */
  function saddle(part:Part,src:Source,points:Float32Array,rings:number[][]){
    const nose=chart(recipe,part.id).nose;
    if(nose===undefined)throw Error("Missing original bridge seat");
    const gains=new Float64Array(part.vertices);
    for(const [k,row] of rings.entries()){
      const weight=k<=nose?k/nose:(rings.length-1-k)/(rings.length-1-nose);
      for(const i of row)gains[i-part.vertex]=weight;
    }
    let correction=-Infinity;
    function check(ids:number[]){
      const p=mean(ids.map(i=>read(points,i)));
      const gain=ids.reduce((sum,i)=>sum+get(gains,i-part.vertex),0)/ids.length;
      const skin=faceProjection(land.face,p[0],p[1],2,1);
      if(skin!==undefined&&gain>.01)correction=Math.max(correction,(skin+.00030-p[2])/gain);
    }
    for(let i=part.start;i<part.start+part.count;i+=3){
      const a=get(src.indices,i),b=get(src.indices,i+1),c=get(src.indices,i+2);
      check([a]);check([b]);check([c]);check([a,b,c]);check([a,b]);check([b,c]);check([c,a]);
    }
    if(Math.abs(correction)>.018)throw Error("Saddle has no bounded nasal support");
    for(let i=0;i<part.vertices;i++){
      const offset=3*(part.vertex+i)+2;
      points[offset]=get(points,offset)+get(gains,i)*correction;
    }
  }

  return resources.map((src,material):GalleryMesh=>{
    const positions=src.positions.slice(),normals=src.normals.slice(),uv=src.uv.slice();
    for(let i=0;i<positions.length/3;i++){
      positions.set(optical(read(src.positions,i)),3*i);
      normals.set(opticalN(read(src.normals,i)),3*i);
    }
    if(material===0){
      const track=(side:string)=>{
        const rim=src.parts.find(p=>p.id==="rim."+side);
        if(!rim)throw Error("Missing original Ara rim");
        return cord(rim,src,positions,recipe).centers;
      };
      const left=track("left"),right=track("right");
      for(const part of src.parts){
        const lane=part.id.endsWith("left")?left:right;
        if(part.id==="temple.left"||part.id==="temple.right"){
          temple(part.id.endsWith("left")?"left":"right",part,src,positions,normals,lane);
        }else if(part.id.startsWith("nose.pad.")){
          pad(part,src,positions,lane);
        }else if(part.id==="bridge"){
          const {centers,rings}=cord(part,src,positions,recipe);
          for(const k of [0,rings.length-1]){
            const p=get(centers,k),q=closeRim(p[0]>0?left:right,p);
            for(const i of get(rings,k))positions.set(add(read(positions,i),sub(q,p)),3*i);
          }
          if(!padded)saddle(part,src,positions,rings);
        }
      }
    }
    for(let i=0;i<positions.length/3;i++){
      positions.set(frame.world(read(positions,i)),3*i);
      normals.set(norm(frame.vector(read(normals,i))),3*i);
    }
    const remap=src.indices.slice();
    const ps=Array.from(positions),ns=Array.from(normals),us=Array.from(uv);
    // Keep authored faces and winding. A highly curved flexible temple
    // may need a separate smoothing vertex, not a rewritten triangle.
    for(let q=0;q<remap.length;q+=3)if(!outwardTriangle(positions,normals,remap,q)){
      const ids=[get(remap,q),get(remap,q+1),get(remap,q+2)];
      const [a,b,c]=ids.map(i=>read(positions,i));
      if(!a||!b||!c)throw Error("Incomplete original eye face");
      const n=norm(cross(sub(b,a),sub(c,a)));
      for(const [j,i] of ids.entries()){
        remap[q+j]=ps.length/3;ps.push(...read(positions,i));ns.push(...n);us.push(get(uv,2*i),get(uv,2*i+1));
      }
    }
    const skinIndex=new Float32Array(ps.length/3*4),weight=new Float32Array(skinIndex.length);
    for(let i=0;i<skinIndex.length;i+=4){skinIndex[i]=heads;weight[i]=1;}
    const lens=material===1;
    const opacity=Number(ctx.values.lensOpacity)/100;
    const roughness=Number(ctx.values.frameRoughness)/100;
    return {
      part:lens?"lenses":"frame",material:"ara."+recipe.selector+(lens?".lenses":".frame"),
      positions:Float32Array.from(ps), normals:Float32Array.from(ns),indices:remap,
      color:lens?finish(ctx.values.lensTint):finish(ctx.values.frameTint),
      surfaceMap:{width:1,height:1,repeatV:true,rgba:Uint8Array.of(255,255,255,255),uv:Float32Array.from(us)},
      metallic:recipe.finish[lens?1:0].metalness,roughness:lens ? recipe.finish[1].roughness : roughness,opacity:lens?opacity:1,
      skin:{indices:skinIndex,weights:weight,morphs:[]},
    };
  });
}
