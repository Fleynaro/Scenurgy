import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { at, sub, cross, dot, normal, type Point, type Face } from "./math";

interface Geometry {
  readonly points: readonly Point[];
  readonly F: readonly Face[];
  readonly n: Float32Array;
}

/**
 * @param source - Exactly one resident surface range.
 * @param target - Triangle budget for this level. Surface edges and normal
 * corners survive independently; collapsing cannot turn a face inside out.
 * @returns Existing source corner IDs in unchanged triangle order.
 */
export function reduceResident(source: Geometry, target: number): readonly Face[] {
  const { points: P, F, n } = source;
  if (F.length <= target) return F;
  const welded = new Map<string, number>(), w = new Map<number, number>();
  const q = new Map<number, Float64Array>();
  for (const f of F) for (const id of f) if (!w.has(id)) {
    const key = at(P, id).map((v) => Math.round(v * 1e5)).join(":");
    const a = welded.get(key) ?? id;
    welded.set(key, a); w.set(id, a);
    if (!q.has(a)) q.set(a, new Float64Array(6));
  }
  /** @param f - Triangle corner IDs. @param fn - Corner transform. */
  const remap = ([a,b,c]: Face, fn: (id: number) => number): Face => [fn(a),fn(b),fn(c)];
  /** @param f - Triangle in the welded domain. @returns Whether it has area. */
  const nondegenerate = ([a,b,c]: Face) => a !== b && a !== c && b !== c;
  let triangles = F.map((f) => remap(f, (i) => lookup(w, i))).filter(nondegenerate);
  /** @param k - Six unique coefficients of the symmetric quadric. @param d - Edge displacement. */
  const cost = (k: Float64Array, [x,y,z]: Point) =>
    at(k,0)*x*x+at(k,1)*y*y+at(k,2)*z*z+2*(at(k,3)*x*y+at(k,4)*y*z+at(k,5)*x*z);
  /** @param k - Accumulated error; @param direction - unnormalized normal.
   * @param weight - Larger on a source open crease or lip. */
  const add = (k: Float64Array, direction: Point, weight: number) => {
    const [x,y,z] = direction, u = weight / (dot(direction,direction)+1e-20);
    for (const [i, v] of [u*x*x,u*y*y,u*z*z,u*x*y,u*y*z,u*x*z].entries()) k[i] = at(k,i) + v;
  };
  /** @param f - Source IDs. @returns Twice-area oriented normal. */
  const area = ([a,b,c]: Face) => normal(at(P,a),at(P,b),at(P,c));
  /** @param f - Corner IDs. @returns Adjacent edge endpoints. */
  const edges = ([a,b,c]: Face): [number,number][] => [[a,b],[b,c],[c,a]];
  /** @param a - First ID. @param b - Second ID. @returns Order-independent edge key. */
  const key = (a: number,b: number) => Math.min(a,b)*1000000+Math.max(a,b);
  const rim = new Map<number, [number,number,Point] | null>(), pinned = new Set<number>();
  for (const f of triangles) {
    const d = area(f);
    for (const v of f) add(lookup(q,v),d,1);
    for (const [a,b] of edges(f)) rim.set(key(a,b),rim.has(key(a,b))?null:[a,b,d]);
  }
  for (const pair of rim.values()) if (pair) {
    const [a,b,d]=pair,r=cross(d,sub(at(P,a),at(P,b)));
    for (const v of [a,b]) {add(lookup(q,v),r,80);pinned.add(v);}
  }
  const leader = new Map<number,number>();
  for (let pass=0;triangles.length>target && pass<40;pass++) {
    const seen = new Set<number>(), costs: [number,number,number][] = [];
    const faces = new Map<number,Face[]>(), edgesCount = new Map<number,number>();
    for (const f of triangles) {
      for (const v of f) {
        const incident = faces.get(v);
        if (incident) incident.push(f); else faces.set(v,[f]);
      }
      for (const [a,b] of edges(f)) {
        const k=key(a,b);
        edgesCount.set(k,(edgesCount.get(k)??0)+1);
        if (seen.has(k)) continue;
        seen.add(k);
        const d=sub(at(P,a),at(P,b)), ds=dot(d,d);
        for (const [u,v] of [[a,b],[b,a]] as const) {
          if (pinned.has(u)&&!pinned.has(v)) continue;
          costs.push([cost(lookup(q,u),d)+.005*ds,u,v]);
        }
      }
    }
    const busy=new Set<number>(), moved=new Map<number,number>();
    let remaining=triangles.length;
    for (const [,a,b] of costs.sort((p,r)=>p[0]-r[0])) {
      if (remaining<=target) break;
      if (busy.has(a)||busy.has(b)) continue;
      const sides=lookup(edgesCount,key(a,b));
      if (sides>2 || (pinned.has(a)&&sides!==1)) continue;
      const A=lookup(faces,a),B=lookup(faces,b);
      const shared=new Set(A.flat().filter(v=>v!==a&&v!==b));
      if (new Set(B.flat().filter(v=>shared.has(v))).size!==sides) continue;
      let ok=true;
      for (const f of A) {
        if (f.includes(b)) continue;
        const before=area(f),after=area(remap(f,v=>v===a?b:v));
        if (dot(before,after)<=.055*Math.hypot(...before)*Math.hypot(...after)) {ok=false;break;}
      }
      if (!ok) continue;
      for (const f of A) for (const v of f) busy.add(v);
      for (const f of B) for (const v of f) busy.add(v);
      const qa=lookup(q,a),qb=lookup(q,b);
      for (let j=0;j<6;j++) qb[j]=at(qb,j)+at(qa,j);
      leader.set(a,b);moved.set(a,b);remaining-=sides;
    }
    if (!moved.size) break;
    triangles=triangles.map(f=>remap(f,v=>moved.get(v)??v)).filter(nondegenerate);
  }
  const creases=new Map<number,number[]>();
  for (const [v,k] of w) {
    const ids=creases.get(k);
    if(ids)ids.push(v);else creases.set(k,[v]);
  }
  const map=new Map<number,number>();
  for (const [v,root] of w) {
    let i=root;
    while (leader.has(i)) i=lookup(leader,i);
    let chosen=i;
    const crease=creases.get(i)??[];
    if (i!==root && crease.length>1) {
      const original=tuple(n,v);let best=-2;
      for (const id of crease) {
        const similarity=dot(original,tuple(n,id));
        if (similarity>best) { best=similarity;chosen=id; }
      }
    }
    map.set(v,i===root?v:chosen);
  }
  const contains=new Set<string>(),out:Face[]=[];
  for (const f of F) {
    const t=remap(f,i=>lookup(map,i)),signature=remap(t,i=>lookup(w,i));
    if (new Set(signature).size<3||Math.hypot(...area(t))<1e-12) continue;
    const k=signature.sort((a,b)=>a-b).join("/");
    if (!contains.has(k)) { contains.add(k); out.push(t); }
  }
  return out;
}

/** @param map - A complete topology lookup. @param k - Previously inserted member. */
function lookup<T>(map: ReadonlyMap<number,T>, k: number): T {
  const item=map.get(k);
  if(item===undefined)throw Error("Incomplete Eta-2 resident topology");
  return item;
}

/** @param n - Packed XYZ rows. @param i - Vertex ID. */
export function tuple(n: Float32Array,i: number):Point {
  return [at(n,3*i),at(n,3*i+1),at(n,3*i+2)];
}

/**
 * @param meshes - Newly allocated modular droid draws (not cached kit).
 * @param point - Ship-local mount before the rigid crown fit.
 * @param floor - Source-local floor contact height. @param scale - m per source unit.
 */
export function fitDome(meshes: readonly GalleryMesh[],[X,,Z]:Point,floor:number,scale:number):void {
  const groups: [GalleryMesh,Set<number>][]=[];
  let radius=0,low=Infinity;
  for (const m of meshes) {
    const ids=new Set<number>(),body=new Set<number>();
    for (const s of m.surfaces??[]) {
      const out=s.part.includes(".head.")?ids:body;
      for(let j=s.firstIndex;j<s.firstIndex+s.indexCount;j++)out.add(at(m.indices,j));
    }
    if(!ids.size)continue;
    groups.push([m,ids]);
    for(const k of ids) {
      if(body.has(k)) throw Error("Eta-2 droid crown must have independent corners");
      const [x,y,z]=tuple(m.positions,k);
      radius=Math.max(radius,Math.hypot(x-X,z-Z));low=Math.min(low,y);
    }
  }
  if(!meshes.length)return;
  if(!groups.length||radius<=0||low<=floor*scale) throw Error("Eta-2 droid crown missing");
  const ratio=Math.min(1.6,.171*scale/radius);
  for(const [m,ids] of groups)for(const k of ids) {
    const [x,y,z]=tuple(m.positions,k);
    m.positions.set([X+(x-X)*ratio,low+(y-low)*ratio,Z+(z-Z)*ratio],3*k);
  }
}

/** @param mesh - Fresh modular droid draw. @param level - Host LOD. */
export function residentLod(mesh:GalleryMesh,level:0|1|2):GalleryMesh {
  if(level===0)return mesh;
  const {positions:p,indices:t,normals:n}=mesh;
  if(!n)throw Error("Eta-2 droid needs supplied normals");
  const points=Array.from({length:p.length/3},(_,i)=>tuple(p,i));
  const ids=new Map<number,number>(),a:number[]=[],b:number[]=[],ix:number[]=[];
  const surfaces: NonNullable<GalleryMesh["surfaces"]>[number][]=[];
  for(const s of mesh.surfaces??[]) {
    const F:Face[]=[];
    for(let i=s.firstIndex;i<s.firstIndex+s.indexCount;i+=3)F.push([at(t,i),at(t,i+1),at(t,i+2)]);
    const firstIndex=ix.length;
    const target=Math.max(4,Math.ceil(F.length*(level===1?.338:s.part.includes(".head.")?.076:.045)));
    for(const face of reduceResident({points,n,F},target))for(const i of face) {
      if(!ids.has(i)) {ids.set(i,ids.size);a.push(...at(points,i));b.push(...tuple(n,i));}
      ix.push(lookup(ids,i));
    }
    if(ix.length>firstIndex)surfaces.push({...s,firstIndex,indexCount:ix.length-firstIndex});
  }
  return {...mesh,positions:Float32Array.from(a),normals:Float32Array.from(b),indices:Uint16Array.from(ix),surfaces};
}

