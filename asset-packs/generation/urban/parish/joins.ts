import { parseLocalId } from "@scenurgy/contracts";
import type { Instance, ProjectedMesh, XYZ } from "../../contracts";
import { relative } from "../metric";

type Face = readonly [XYZ, XYZ, XYZ];
type Section = readonly [XYZ, XYZ];
const epsilon = 1e-6;

/** @param body - A realized occurrence, never a planned corridor.
 * @param church - Native door frame; local +Z runs toward the public street.
 * @param include - Which scoped semantic triangle runs carry pedestrian feet.
 * @returns Indexed upward surface courses, in church-local XZ and absolute Y. */
function upward(body: Instance, church: Instance,
    include: (mesh: ProjectedMesh, part: string) => boolean): Face[] {
  const pivot = relative(church.at, church.yaw, body.at);
  const u = Math.sin(body.yaw - church.yaw), v = Math.cos(body.yaw - church.yaw);
  const out: Face[] = [];
  for (const mesh of body.meshes) {
    const vertex = (k: number): XYZ => {
      const i = 3 * Number(mesh.indices[k]), x = Number(mesh.positions[i]), z = Number(mesh.positions[i + 2]);
      return { x: pivot.x + v * x + u * z, z: pivot.z - u * x + v * z, y: body.at.y + Number(mesh.positions[i + 1]) };
    };
    for (const run of mesh.surfaces ?? [{ part: mesh.part, firstIndex: 0, indexCount: mesh.indices.length }]) {
      if (!include(mesh, run.part)) continue;
      for (let k = run.firstIndex; k < run.firstIndex + run.indexCount; k += 3) {
        const a = vertex(k), b = vertex(k + 1), c = vertex(k + 2);
        if ((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z) > epsilon) out.push([a, b, c]);
      }
    }
  }
  return out;
}

/** @param tri - One upward triangle. @param x - Signed station in the door frame.
 * @returns Exact closed span with actual interpolated Y at each endpoint. */
function slice(tri: Face, x: number): Section | undefined {
  const hits: XYZ[] = [], ring = [...tri, tri[0]];
  for (let i = 0; i < tri.length; i++) {
    const a = ring[i], b = ring[i + 1];
    if (!a || !b) continue;
    const u = a.x - x, v = b.x - x;
    if (Math.abs(u) <= epsilon) hits.push(a);
    if (u * v < 0 && Math.abs(u) > epsilon && Math.abs(v) > epsilon) {
      const t = u / (u - v);
      hits.push({ x, z: a.z + t * (b.z - a.z), y: a.y + t * (b.y - a.y) });
    }
  }
  hits.sort((a,b) => a.z - b.z);
  const a = hits[0], b = hits.at(-1);
  return a && b && b.z - a.z > epsilon ? [a,b] : undefined;
}

/** @param runs - Indexed walking surfaces in the door frame.
 * @param z - Metre station in front of the entrance.
 * @param datum - Usable finished walk elevation, not a decorative kerb top.
 * @returns Whether a commercial-width sample inside the strip has bearing. */
function there(runs: readonly Section[], z: number, datum: number) {
  return runs.some(([a,b]) => z >= a.z - epsilon && z <= b.z + epsilon &&
    Math.abs(a.y + (b.y - a.y) * (z - a.z) / (b.z - a.z) - datum) < 0.012);
}

/** @param church - Accepted native church; terrace/two-flight variants default to open paving.
 * @param street - Accepted real public road from the same owning page.
 * @param width - Full usable gate path (m). @param expected - Surveyed exterior kerb in church-local +Z.
 * @returns A continuous, flat-ended, indexed church toe to public-walk chart or no change.
 * Entrance support stays at the first riser's lower section; a missing sidewalk never earns a gate. */
export function joins(church: Instance, street: Instance, width: number, expected: number) {
  const stairs = upward(church, church, (_mesh, part) => /^nave\.stairs\.tread\d+$/u.test(part));
  const walk = upward(street, church, (m, part) => m.material === "routes:walk" ||
    m.material === "routes:kerb" && part.endsWith(".street-lip"))
    .filter(f => Math.max(...f.map(p => p.z)) > expected - 0.5 && Math.min(...f.map(p => p.z)) < expected + 0.5 &&
      Math.min(...f.map(p => p.x)) <= width / 2 && Math.max(...f.map(p => p.x)) >= -width / 2);
  if (!stairs.length || !walk.length) return;
  const strips = (f: readonly Face[], x: number) => f.flatMap(t => { const span = slice(t,x); return span ? [span] : []; });
  const half = width / 2, list = [-half, 0, half];
  // Cut at each change in the real triangle boundary. Sampling mid-spans
  // as well distinguishes a continuous strip from scattered rim fragments.
  for (const face of walk) for (const p of face)
    if (Math.abs(p.x) < half - epsilon) list.push(p.x);
  const stations = list.sort((a,b)=>a-b).filter((p,i,a)=>i===0 || p - (a[i-1] ?? p) > 0.0002);
  if (stations.length > 20) return;
  const row = (x: number) => {
    const seat = strips(stairs, x).map(([,b])=>b).sort((a,b)=>b.z-a.z||a.y-b.y)[0];
    const courses = strips(walk,x);
    const street = courses.map(([a])=>a).filter(a=>Math.abs(a.z-expected)<0.34).sort((a,b)=>a.z-b.z)[0];
    if (!seat || !street || street.z - seat.z < 3.8 || street.z - seat.z > 21 ||
      Math.abs(street.y - church.at.y) > 0.014 || seat.y-church.at.y < 0.075 || seat.y-church.at.y > 0.182 ||
      ![0.027,0.13,0.275].every(g=>there(courses,street.z+g,street.y))) return;
    return { x, toe:seat.z, edge:street.z, y:street.y };
  };
  const rows:{x:number;toe:number;edge:number;y:number}[]=[];
  for (const x of stations) {
    const hit=row(x);
    if (!hit) return;
    const prev=rows.at(-1);
    if(prev) {
      const mid=row((prev.x+x)*0.5);
      if(!mid||Math.abs(mid.toe-(prev.toe+hit.toe)*0.5)>0.002||
        Math.abs(mid.edge-(prev.edge+hit.edge)*0.5)>0.002||
        Math.abs(mid.y-(prev.y+hit.y)*0.5)>0.002) return;
    }
    rows.push(hit);
  }
  const first=rows[0], last=rows.at(-1);
  if (!first||!last||Math.abs(first.toe-last.toe)>0.01) return;
  if (Math.max(...rows.map(r=>r.y))-Math.min(...rows.map(r=>r.y))>0.011) return;
  return { rows, low:Math.min(...rows.map(r=>r.toe)), high:Math.max(...rows.map(r=>r.edge)) };
}

/** @param body - Source rotated only by the church's own transform.
 * @returns Full XZ shell envelope for the separate stone bearing apron. */
export function extent(body: Instance) {
  let x=0, low=Infinity, high=-Infinity;
  for (const m of body.meshes) for(let i=0;i<m.positions.length;i+=3) {
    x=Math.max(x,Math.abs(Number(m.positions[i])));
    const z=Number(m.positions[i+2]); low=Math.min(low,z); high=Math.max(high,z);
  }
  return Number.isFinite(x+low+high) ? { x, low, high } : undefined;
}

type P = readonly [number, number, number];

/** @param name - Stable physical child label. @param right - Ordered far boundary of a strip.
 * @param left - Corresponding ordered near boundary of a strip. @param low - Solid base in the same local frame.
 * @returns A solid procedural paving course. Separate top/fracture labels
 * allow exact tests of the joined walking surface, not just the whole AABB. */
export function slab(name: string, right: readonly P[], left: readonly P[], low: number): ProjectedMesh {
  const positions:number[]=[], normals:number[]=[], indices:number[]=[];
  const base=(p:P):P=>[p[0],low,p[2]];
  function tri(a:P,b:P,c:P) {
    const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]] as const;
    const v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]] as const;
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]] as const;
    const length=Math.hypot(...n);
    if(length<epsilon) return;
    for(const p of [a,b,c]) {
      indices.push(positions.length/3); positions.push(...p);
      normals.push(n[0]/length,n[1]/length,n[2]/length);
    }
  }
  function quad(a:P,b:P,c:P,d:P) {tri(a,b,c);tri(a,c,d);}
  for (let i=1;i<left.length;i++) {
    const a=left[i-1], b=right[i-1], c=right[i], d=left[i];
    if(a&&b&&c&&d)quad(a,b,c,d);
  }
  const top=indices.length;
  for(let i=1;i<left.length;i++) {
    const a=left[i-1], b=right[i-1], c=right[i], d=left[i];
    if(!a||!b||!c||!d)continue;
    quad(base(a),base(d),base(c),base(b));
    quad(a,d,base(d),base(a)); quad(b,base(b),base(c),c);
    if(i===1)quad(a,base(a),base(b),b);
    if(i===left.length-1)quad(d,c,base(c),base(d));
  }
  const part=parseLocalId(name,"/parish");
  const tread=parseLocalId(name+".walk","/parish"), bearer=parseLocalId(name+".bearing","/parish");
  return {part,material:"paving",stock:"paving",color:[0.50,0.492,0.46],roughness:0.87,
    positions:new Float32Array(positions),normals:new Float32Array(normals),indices:new Uint16Array(indices),
    surfaces:[{part:tread,slot:tread,firstIndex:0,indexCount:top},
      {part:bearer,slot:bearer,firstIndex:top,indexCount:indices.length-top}]};
}
