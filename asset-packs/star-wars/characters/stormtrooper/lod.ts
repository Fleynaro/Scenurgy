import type { GeometryBatch } from "@scenurgy/asset-sdk";
import type { V } from "@scenurgy/asset-sdk/skinned-mesh";

/** Authored stock tiers. Does not alter attachment poses, material quality,
 * CPU skin or the fitted shape used by any physics or motion channel. */
export type StormLOD = "near" | "mid" | "far";

type Face = readonly [a:number,b:number,c:number];
type Mark = {readonly area:V;readonly length:number};
const values = {
/** The crop caps keep contact rings and projected lens anchors coherent. */
  mid:{ratio:0.84,reach:0.025,passes:3},
  far:{ratio:0.60,reach:0.049,passes:5},
} as const;

function get<T>(a:ReadonlyArray<T>,i:number):T{
  const v=a[i];
  if(v===undefined) throw Error("Invalid simplifier topology");
  return v;
}
export function triplet(stream:ArrayLike<number>,v:number):V{
  const k=3*v,x=stream[k],y=stream[k+1],z=stream[k+2];
  if(x===undefined||y===undefined||z===undefined) throw Error("Invalid XYZ stream");
  return [x,y,z];
}
const sub=([x,y,z]:V,[a,b,c]:V):V=>[x-a,y-b,z-c];
const dot=([x,y,z]:V,[a,b,c]:V)=>x*a+y*b+z*c;
const cross=(a:V,b:V):V=>[
  a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0],
];
const length=(v:V)=>Math.hypot(...v);

/** @param name - Semantic material range; lease protects mating regions.
 * @returns True where any vertex retirement could move the perceived lens,
 * face contour, tiny local hardware, footwear or rigid load-facing joint.
 * Those features remain verbatim at every admitted level. */
function invariant(name:string){
  return name.startsWith("helmet")||name.includes(".boot")||
    name.includes("knee")||name.includes("canister")||name.includes("hand-plate")||
    name.includes("collar")||name.includes("glove")||name.includes("fabric")||
    name.includes("lining")||name.endsWith("shin-tab");
}

/** @param name - Canonical part range. @param level - Demand representation.
 * @returns Whether a *cosmetic* part has actual visible triangles here.
 * Near/Mid/Far retain an identical part identity map at the recipe layer,
 * but a panel omitted from a visual draw does not have a surface hit. */
export function retainStormAppearance(name:string,level:StormLOD){
  if(!name.includes("cheek-vent-")) return true;
  if(level==="far") return false;
  if(level==="near") return true;
  // Keep alternate small vents rather than a thinner edge at the same cost.
  return name.endsWith("-1")||name.endsWith("-3")||name.endsWith("-5");
}

/** One deterministic local edge contraction schedule over a *single*
 * semantically owned stock patch. Boundary vertices, UV seams and nonmanifold
 * edges are pinned. Only identical rigid owner weights permit contraction,
 * keeping runtime motion independent of visual LOD. Use endpoint contraction
 * to retain exact datum coordinates. Limited disjoint edits each pass make
 * the silhouette bound independent of iteration or map insertion order.
 * @param batch - Current stock positions and skin.
 * @param range - First index and end in the one stock occurrence.
 * @param level - Mid/Far only.
 * @returns Remaining triangles and the maximum conservative source-to-emitted
 * vertex relocation in metres, excluding deliberately omitted cosmetic vents.
 */
function section(batch:GeometryBatch,range:{firstIndex:number;indexCount:number;slot:string},level:"mid"|"far"){
  const {positions,normals,indices,skin}=batch;
  const f:Face[]=[];
  for(let i=range.firstIndex;i<range.firstIndex+range.indexCount;i+=3)
    f.push([indices[i]??-1,indices[i+1]??-1,indices[i+2]??-1]);
  const policy=values[level];
  if(f.length<24||!skin||invariant(range.slot)) return {faces:f,deviation:0};
  const at=(i:number)=>triplet(positions,i);
  const retain=Math.max(8,Math.floor(f.length*policy.ratio));
  const accumulated=new Map<number,number>();
  let deviation=0;
  const faces=f.slice();
  const measure=([a,b,c]:Face):Mark=>{
    const area=cross(sub(at(b),at(a)),sub(at(c),at(a)));
    return {area,length:length(area)};
  };
  const rigid=(i:number)=>{
    const weight=skin.weights[4*i];
    return weight!==undefined&&weight>.999999?(skin.indices[4*i]??-1):-1;
  };
  for(let pass=0;pass<policy.passes&&faces.length>retain;pass++){
    const uses=new Map<number,number[]>();
    const adjacent=new Map<number,Set<number>>();
    const edges=new Map<string,{a:number;b:number;adj:number[]}>();
    const marks=faces.map(measure);
    for(const [fi,tri] of faces.entries()){
      for(let q=0;q<3;q++){
        const a=get(tri,q),b=get(tri,(q+1)%3);
        const vk=uses.get(a)??[];vk.push(fi);uses.set(a,vk);
        const la=adjacent.get(a)??new Set();la.add(b);adjacent.set(a,la);
        const lb=adjacent.get(b)??new Set();lb.add(a);adjacent.set(b,lb);
        const lo=Math.min(a,b),hi=Math.max(a,b),key=lo+":"+hi;
        const e=edges.get(key)??{a:lo,b:hi,adj:[]};e.adj.push(fi);edges.set(key,e);
      }
    }
    const boundary = new Set<number>();
    for(const {a,b,adj} of edges.values()) if(adj.length!==2){boundary.add(a);boundary.add(b)}
    const queue=[...edges.values()].filter(({a,b,adj})=>adj.length===2&&!boundary.has(a)&&
      !boundary.has(b)&&rigid(a)>=0&&rigid(a)===rigid(b)&&dot(triplet(normals,a),triplet(normals,b))>.70)
      .map(e=>({ ...e,cost:length(sub(at(e.a),at(e.b))) }))
      .sort((u,v)=>u.cost-v.cost||u.a-v.a||u.b-v.b);
    const locked=new Set<number>(), removed=new Set<number>();
    for(const {a,b,adj,cost} of queue){
      if(faces.length-removed.size<=retain) break;
      if(locked.has(a)||locked.has(b)) continue;
      // The link condition prevents pinching a genus or merging a second
      // sheet inside the material. Only an interior edge with two opposite
      // witnesses may leave; all other one-ring faces must stay oriented.
      const av=adjacent.get(a),bv=adjacent.get(b);
      if(!av||!bv||[...av].filter(v=>bv.has(v)).length!==2) continue;
      const ba=cost+(accumulated.get(a)??0),ab=cost+(accumulated.get(b)??0);
      const [drop,keep,shift]=ba<=ab?[a,b,ba]:[b,a,ab];
      if(shift>policy.reach) continue;
      const incident=uses.get(drop)??[];
      let valid=true;
      const updates=new Map<number,Face>();
      for(const fi of incident){
        if(adj.includes(fi)) continue;
        const old=get(faces,fi);
        const next:Face=[old[0]===drop?keep:old[0],old[1]===drop?keep:old[1],old[2]===drop?keep:old[2]];
        const before=get(marks,fi),after=measure(next);
        if(after.length<Math.max(1e-11,before.length*.1) ||
          dot(before.area,after.area) < .24*before.length*after.length){valid=false;break}
        updates.set(fi,next);
      }
      if(!valid) continue;
      for(const [fi,next] of updates)faces[fi]=next;
      for(const fi of adj)removed.add(fi);
      // Lock both one-rings until the next pass. Adjacent edges cannot use
      // stale link evidence after an accepted contraction.
      for(const v of [...av,...bv]) locked.add(v);
      locked.add(a);locked.add(b);
      accumulated.set(keep,Math.max(shift,accumulated.get(keep)??0));
      deviation=Math.max(shift,deviation);
    }
    if(!removed.size) break;
    let n=0;
    for(const [i,tri] of faces.entries()) if(!removed.has(i))faces[n++]=tri;
    faces.length=n;
  }
  return {faces,deviation};
}

/** @param batch - A single material draw with disjoint semantic ranges.
 * @param level - Lower detail requested; no full-resolution buffers retained.
 * @returns Compacted arrays and canonical visible ranges. Strips never reuse
 * a source buffer accidentally, and none of the omitted detail gets stale
 * indices or unmatched morph channels. */
export function reduceStormDraw(batch:GeometryBatch,level:StormLOD){
  if(level==="near") return {draw:batch,deviation:0};
  const xyz:number[]=[],norm:number[]=[],ix:number[]=[],j:number[]=[],w:number[]=[];
  const ranges:GeometryBatch["surfaces"][number][]=[];
  let deviation=0;
  for(const range of batch.surfaces){
    if(!retainStormAppearance(range.slot,level)) continue;
    const simple=section(batch,range,level);
    deviation=Math.max(deviation,simple.deviation);
    const local=new Map<number,number>(), firstIndex=ix.length;
    for(const tri of simple.faces) for(const i of tri){
      let out=local.get(i);
      if(out===undefined){
        out=xyz.length/3;
        local.set(i,out);
        xyz.push(...triplet(batch.positions,i));
        norm.push(...triplet(batch.normals,i));
        if(batch.skin){
          j.push(...batch.skin.indices.subarray(4*i,4*i+4));
          w.push(...batch.skin.weights.subarray(4*i,4*i+4));
        }
      }
      ix.push(out);
    }
    if(ix.length>firstIndex) ranges.push({slot:range.slot,firstIndex,indexCount:ix.length-firstIndex});
  }
  if(batch.colors || batch.skin?.morphs.length) throw Error("Unexpected source legacy surface channels");
  const draw:GeometryBatch={...batch,positions:Float32Array.from(xyz),normals:Float32Array.from(norm),
    indices:Uint16Array.from(ix),surfaces:ranges,...(batch.skin&&{
      skin:{indices:Float32Array.from(j),weights:Float32Array.from(w),morphs:[]},
    })};
  return {draw,deviation};
}
