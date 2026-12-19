import { araBinding } from "@scenurgy/characters-pack/ara-binding";
import {
  outwardTriangle,
  wearableColor,
  type GalleryMesh,
  type WearableFitContext,
} from "@scenurgy/asset-sdk";

import { supportFormalKnee } from "./formal-bottoms/knee";
import { settleCuffs } from "./workwear/cuffs";
import { clearUpper } from "./tops/clearance";
import { coupleShortSleeves } from "./tops/sleeve";
import { shaftFit } from "./shaft";
import { tailorOuter } from "./outer/tailor";
import { clearCuffs } from "./cuffs";
import { drapeSkirt } from "./skirt";
import { clearDress } from "./dress-clearance";
type Vec = readonly [number, number, number];
const xyz = [0, 1, 2] as const;

type Pack = {
  readonly id: string;
  readonly source: string;
  readonly part: number;
  readonly scale: readonly (readonly number[] | null)[];
  readonly arr: Readonly<Record<string, string>>;
};

export interface Proxy {
  readonly id: string;
  readonly source: string;
  readonly scale: Pack["scale"];
  readonly refs: Uint16Array;
  readonly weights: Float32Array;
  readonly offsets: Float32Array;
  readonly quads: Uint16Array;
  readonly cornerUVs: Uint16Array;
  readonly uv: Float32Array;
  readonly occlusion: Uint16Array;
  readonly sourceFaces: Uint16Array;
}

/** @param pack - Static module produced by the private, fixed-hash importer.
 * @returns Native arrays. No file path or codec is obtained from a recipe. */
export function proxy(pack: Pack): Proxy {
  const bytes = (key: string) => {
    const payload = pack.arr[key];
    if (!payload) {
      if (payload === "") return new ArrayBuffer(0);
      throw Error("Missing pinned wardrobe stream " + key);
    }
    return Uint8Array.from(atob(payload), c => c.charCodeAt(0)).buffer;
  };
  const data = {
    id: pack.id, source: pack.source, scale: pack.scale,
    refs: new Uint16Array(bytes("refs")), weights: new Float32Array(bytes("weights")),
    offsets: new Float32Array(bytes("offsets")), quads: new Uint16Array(bytes("faces")),
    cornerUVs: new Uint16Array(bytes("faceUVs")), uv: new Float32Array(bytes("uvs")),
    occlusion: new Uint16Array(bytes("mask")), sourceFaces: new Uint16Array(bytes("sourceFaces")),
  };
  if (data.quads.length!==4*pack.part || data.quads.length!==data.cornerUVs.length ||
      data.weights.length!==data.refs.length || data.offsets.length!==data.refs.length)
    throw Error("Mismatched pinned garment buffers");
  return data;
}

function read<T>(a: ArrayLike<T>, i: number): T {
  const value = a[i];
  if (value === undefined) throw RangeError("Missing wardrobe coordinate " + String(i));
  return value;
}

function normal(a: Vec, b: Vec, c: Vec): Vec {
  const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
  return [uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];
}

function unit(n: Vec): Vec {
  const d=Math.hypot(...n);
  if (!(d>0)) throw Error("Collapsed authored garment triangle");
  return [n[0]/d,n[1]/d,n[2]/d];
}

function opacitySafeColor(dye: unknown) {
  if (typeof dye !== "number") throw Error("Invalid garment dye");
  return wearableColor(dye);
}

/** Color atlas made in-engine from the original UV coordinates. No archived
 * diffuse/normal images, skin shading or baked light are read. Denim wash is
 * a material color band with irregular staggered grain, not a fake shadow. */
function fabric(uv: Float32Array, variant: string, dye: Vec, size: number, wear: number) {
  const rows = new Uint8Array(size*size*4);
  const denim=variant==="denim", hide=variant==="leather", twill=variant==="suiting";
  for (let j=0;j<size;j++) for (let i=0;i<size;i++) {
    const u=i/size,v=j/size;
    const wave = Math.sin((i+2*j)*Math.PI/2)*0.022 + Math.cos((j-i)*Math.PI/3)*0.017;
    const mid = Math.sin(2*Math.PI*(u*4.1+Math.cos(v*11)*0.13)) * Math.sin(v*37.1);
    const fleck = (((Math.imul(i+1,19349663)^Math.imul(j+1,73856093))>>>8)&255)/255-0.5;
    const wash=denim ? (0.45+0.37*mid)*wear : hide ? 0.15*wear+0.009*mid : 0.026*mid*wear;
    const mul=1+wave*(hide?0.33:1)+fleck*(hide?0.029:0.042);
    // A fine, repeatable 2-by-2 diagonal warp emphasises the original
    // jacket UV construction. Keep the other material families unchanged.
    const weave=twill?1+.029*Math.sin((i+2*j)*Math.PI/4)+.012*Math.cos((i-j)*Math.PI/2):1;
    const k=4*(j*size+i);
    for (const d of xyz) rows[k+d]=Math.round(255*Math.max(0,Math.min(1,dye[d]*mul*weave+(1-dye[d])*wash*0.26)));
    rows[k+3]=255;
  }
  return { width:size, height:size, rgba:rows, uv };
}

function rulers(p:Proxy,body:ReturnType<typeof araBinding>){
  const scale = xyz.map(d => {
    const ruler = p.scale[d];
    if (!ruler) return body.scale;
    const i=read(ruler,0),j=read(ruler,1),width=read(ruler,2);
    if (!(width>0)) throw Error("Invalid pinned proxy ruler");
    return Math.abs(body.point(i)[d]-body.point(j)[d])/width;
  });
  return scale;
}

/** @param wearer - One assembled native body at the requested LOD.
 * @param hard - A signed source-face classifier excluding flexible socks.
 * @returns A transient compact, untextured envelope for a neighboring cuff.
 * Same barycentrics, original scale rulers and diagonals as fit(). Do not
 * create the heavyweight UV/normal splits, pose buffers, or material maps. */
export function rigidProxy(p:Proxy,wearer:WearableFitContext["body"],hard:(id:number)=>boolean){
  const body=araBinding(wearer), scale=rulers(p,body);
  const seen=new Map<number,number>(), positions:number[]=[],indices:number[]=[];
  function corner(i:number) {
    const v=read(p.quads,i),existing=seen.get(v);
    if(existing!==undefined)return existing;
    const index=seen.size;
    seen.set(v,index);
    const x=[0,0,0] as [number,number,number], k=v*3;
    for(const a of xyz){
      const anchor=body.point(read(p.refs,k+a)), w=read(p.weights,k+a);
      for(const d of xyz)x[d]+=anchor[d]*w;
    }
    for(const d of xyz)positions.push(x[d]+read(p.offsets,k+d)*read(scale,d));
    return index;
  }
  for(const [i,id] of p.sourceFaces.entries()){
    if(!hard(id))continue;
    const a=corner(4*i),b=corner(4*i+1),c=corner(4*i+2),d=corner(4*i+3);
    indices.push(a,b,c,a,c,d);
  }
  return {positions:Float32Array.from(positions),indices:Uint32Array.from(indices)};
}

/** @param p - Original proxy piece and corner UVs. @param ctx - Actual
 * morphed 61-bone wearer. @param finish - Native material family.
 * @returns Only this source component, with reference-weighted skin.
 * Platform representations initially retain upstream authored quads at
 * every LOD. A simplifier is a separate later version, not hidden fallback. */
export function fit(p: Proxy, ctx: WearableFitContext, finish: string, supports?:readonly GalleryMesh[]): readonly GalleryMesh[] {
  const body = araBinding(ctx.body);
  const scale = rulers(p,body);
  const joints = new Map(ctx.body.model.rig.joints.map(({id},i)=>[id,i]));
  const points: Vec[] = [];
  const pose: {j:number; w:number}[][] = [];
  for (let k=0;k<p.refs.length;k+=3) {
    const x=[0,0,0] as [number,number,number], influences=new Map<number,number>();
    for (const i of xyz) {
      const ref=read(p.refs,k+i), w=read(p.weights,k+i), anchor=body.point(ref);
      for (const d of xyz) x[d]+=w*anchor[d];
      if (!w) continue;
      for (const [name,a] of body.skin(ref)) {
        const j=joints.get(name);
        if (j===undefined) throw Error("Unknown proxy skin joint " + name);
        influences.set(j,(influences.get(j)??0)+Math.abs(w)*a);
      }
    }
    for (const d of xyz) x[d]+=read(p.offsets,k+d)*read(scale,d);
    points.push(x);
    const best=[...influences].filter(([,w])=>w>0).sort((a,b)=>b[1]-a[1] || a[0]-b[0]).slice(0,4);
    const total=best.reduce((n,[,w])=>n+w,0);
    if (!(total>0)) throw Error("Unbound proxy corner");
    pose.push(best.map(([j,w])=>({j,w:w/total})));
  }
  // Two authored sock islands in shoes01 start at source quad 1408.
  // Their exterior endpoints are not boot leather or invented geometry.
  const sockStart = p.id === "shoes01" ? p.sourceFaces.findIndex(id => id >= 1408) : -1;
  if (p.id === "shoes01" && sockStart !== 1408) throw Error("Unknown source sock boundary");
  const trousers = sockStart >= 0 ? ctx.worn?.("body:legs") ?? [] : [];
  if (trousers.length) {
    const sock = Array.from(new Set(p.quads.subarray(sockStart * 4)));
    for (const side of ["left", "right"]) {
      const foot = ctx.body.anchors[side+"Foot"]?.at, shin = ctx.body.anchors[side+"Shin"]?.at;
      if (!foot || !shin) throw Error("Missing lower-leg fitting datums");
      const own = sock.filter(i => (read(points,i)[0] >= 0) === (side === "left"));
      const sample = own.map(i => read(points,i));
      const fits = shaftFit(trousers,foot,shin,sample,0.009*(ctx.body.target.stature/1.74));
      own.forEach((i,j) => { points[i] = read(fits,j); });
    }
  }
  if (p.id === "sport-crop" || p.id === "crew-tee" || p.id === "long-sleeve")
    clearUpper(ctx,points,p.quads,p.occlusion,p.id!=="long-sleeve");
  if (p.id === "sport-crop") coupleShortSleeves(ctx,points,pose,p.occlusion);
  if (p.id === "toigo-formal-trousers") {
    supportFormalKnee(ctx,points,p.quads,pose);
    settleCuffs(ctx,points,p.quads,pose);
  }
  if (p.id === "work-insert") {
    clearUpper(ctx,points,p.quads,p.occlusion,true);
    coupleShortSleeves(ctx,points,pose,p.occlusion);
  }
  if (p.id === "work-bib") {
    clearUpper(ctx,points,p.quads,p.occlusion,false,supports);
    settleCuffs(ctx,points,p.quads,pose);
  }
  if (p.id === "smart-jacket" || p.id === "smart-inset")
    clearUpper(ctx,points,p.quads,p.occlusion);
  if (p.id === "male-casual01-shirt" || p.id === "long-sleeve" || p.id === "smart-jacket") clearCuffs(ctx,points,p.quads);
  if (p.id==="smart-jacket") tailorOuter(ctx,points,p.quads,pose);
  if (p.id === "toigo-halter-midi") {
    drapeSkirt(ctx,joints,points,pose);
    clearDress(ctx,points,p.quads,pose);
  }
  // Share smooth XYZ normals among the original shared mesh vertices
  // even when a UV seam requires separate raster vertices.
  const area=new Float64Array(points.length*3), faces:number[][]=[];
  for(let k=0;k<p.quads.length;k+=4) {
    for(const corners of [[k,k+1,k+2],[k,k+2,k+3]]) {
      const [a,b,c]=corners.map(i=>read(p.quads,i));
      if(a===undefined || b===undefined || c===undefined) throw Error("Incomplete source face");
      const n=normal(read(points,a),read(points,b),read(points,c));
      if(!(Math.hypot(...n)>0)) throw Error("Degenerate source face " + String(k/4) + ": " + p.id);
      for(const i of [a,b,c]) for(const d of xyz) area[i*3+d]=(area[i*3+d]??0)+n[d];
      faces.push(corners);
    }
  }
  const pos:number[]=[], ns:number[]=[], tex:number[]=[], bone:number[]=[], weight:number[]=[], triangles:number[]=[];
  const used=new Map<string,number>();
  function corner(i:number,face?:Vec) {
    const a=read(p.quads,i),u=read(p.cornerUVs,i),id=String(a)+"/"+String(u);
    const previous=used.get(id);
    if(previous!==undefined&&!face)return previous;
    const n=face??unit([read(area,3*a),read(area,3*a+1),read(area,3*a+2)]);
    const index=pos.length/3;
    if(!face)used.set(id,index);
    pos.push(...read(points,a));ns.push(...n);
    tex.push(read(p.uv,2*u),1-read(p.uv,2*u+1));
    const values=read(pose,a);
    for(let lane=0;lane<4;lane++){bone.push(values[lane]?.j??0);weight.push(values[lane]?.w??0);}
    return index;
  }
  for(const f of faces)triangles.push(...f.map(c=>corner(c)));
  const before=Float32Array.from(pos), smooth=Float32Array.from(ns), original=Uint32Array.from(triangles);
  for(let i=0;i<faces.length;i++){
    if(outwardTriangle(before,smooth,original,3*i))continue;
    // A tiny acute authored crease needs its own normal at the seam. Its
    // position, triangle winding, UV and 61-bone influences do not change.
    const f=read(faces,i);
    const a=read(points,read(p.quads,read(f,0))),b=read(points,read(p.quads,read(f,1))),
      c=read(points,read(p.quads,read(f,2)));
    const flat=unit(normal(a,b,c));
    for(const d of xyz)triangles[i*3+d]=corner(read(f,d),flat);
  }
  const values=ctx.values, size=Number(values.texture);
  if(![256,512,1024].includes(size))throw Error("Invalid procedural material size");
  const indices=pos.length/3<=65535?Uint16Array.from(triangles):Uint32Array.from(triangles);
  const slot="garment.surface";
  const paintedUV = Float32Array.from(tex);
  const geom = { positions:Float32Array.from(pos), normals:Float32Array.from(ns),
    skin:{indices:Float32Array.from(bone),weights:Float32Array.from(weight),morphs:[]} };
  function draw(part: string, kind: string, t: typeof indices, dye: Vec): GalleryMesh {
    return {
      ...geom, material:"ara."+kind, part, color:[1,1,1],
      roughness:kind==="sock"?0.88:Number(values.roughness)/100,
      indices:t, surfaceMap:fabric(paintedUV,kind,dye,size,Number(values.wear)/100),
      // One semantic owner per draw; part is the exact pick label.
    };
  }
  const dye = opacitySafeColor(values.dye);
  if (sockStart < 0) return [draw(slot,finish,indices,dye)];
  const seam = 6*sockStart;
  // Shoe style picks/dyes the leather. Its detachable prefab retains
  // the separate dark cloth socks even if the jeans are removed.
  return [draw(slot,finish,indices.subarray(0,seam),dye),
    draw("sock.surface","sock",indices.subarray(seam),[0.15,0.14,0.13])];
}
