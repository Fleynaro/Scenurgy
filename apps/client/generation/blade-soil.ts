import type { Instance, ProjectedMesh } from "@scenurgy/generation-pack";
import { PAGE_SIZE } from "@scenurgy/generation-pack/authoring";

// The active presenter uses the two native triangles of each 4 m
// square, never the Horizon fan. Store only small references, and only
// when the camera enters a tile with a real, authorised grass tuft.
const pitch = 4, width = PAGE_SIZE / pitch;
export type Plane = {y:number; gx:number; gz:number};
export type Field = {x:number; z:number; mesh:ProjectedMesh; index?:Uint16Array};

/** @param items - Admitted frame, inclusive of native terrain.
 * @returns Surface planes by signed page corner. No generation, no mesh copy. */
export function fields(items: readonly Instance[]) {
  const all = new Map<string,Field>();
  for (const item of items) {
    if (item.classId !== "terrain" || item.providerId !== "generation:relief" ||
        item.yaw!==0 || item.at.y!==0) continue;
    const mesh = item.meshes.find(m=>m.groundProfile==="soil" && m.part==="terrain");
    if (!mesh) continue;
    const {x,z} = item.at;
    all.set(x+":"+z,{x,z,mesh});
  }
  return all;
}

// Read the actual face order. A cut-out has no address. If the owner
// changes its tessellation, leave the optional blades off that cell,
// rather than fitting an approximate slope from a neighbouring plant.
function makeIndex(mesh: ProjectedMesh) {
  const {indices:i,positions:p} = mesh;
  const refs = new Uint16Array(width*width*2);
  for(let t=0; t<i.length && t<65534; t+=3) {
    const a=3*Number(i[t]), b=3*Number(i[t+1]), c=3*Number(i[t+2]);
    const x=Number(p[a]), z=Number(p[a+2]);
    const x2=Number(p[b]), z2=Number(p[b+2]), x3=Number(p[c]), z3=Number(p[c+2]);
    // Face one = a,b,c; face two = c,b,d in the terrain emitter.
    const upper=x2===x-pitch && x3===x;
    if (z2!==z+pitch || (upper ? z3!==z2 : (x2!==x || z3!==z || x3!==x+pitch))) continue;
    const col=x/pitch-Number(upper), row=z/pitch;
    if (!Number.isInteger(col) || !Number.isInteger(row) || col<0 || row<0 || col>=width || row>=width) continue;
    refs[2*(row*width+col)+Number(upper)]=t+1;
  }
  return refs;
}

function sample(surface: Field, x:number, z:number) {
  const u = x - surface.x, v = z - surface.z;
  if (u<0 || u>=PAGE_SIZE || v<0 || v>=PAGE_SIZE) return;
  const col=Math.floor(u/pitch), row=Math.floor(v/pitch);
  const dx = u - col*pitch, dz = v - row*pitch;
  const upper = dx + dz > pitch;
  const table = surface.index ??= makeIndex(surface.mesh);
  const t = Number(table[2*(row*width+col)+Number(upper)])-1;
  if(t<0) return;
  const {indices:i,positions:p} = surface.mesh;
  const h = Number(p[Number(i[t])*3+1]), b=Number(p[Number(i[t+1])*3+1]), c=Number(p[Number(i[t+2])*3+1]);
  const gx=(upper ? c-b : c-h)/pitch, gz=(upper ? c-h : b-h)/pitch;
  return {y:h+gx*(upper ? dx-pitch : dx)+gz*dz,gx,gz};
}

/** @param surface - Own signed page, never adjacent fallback terrain.
 * @param x - Absolute X, metres. @param z - Absolute Z, metres.
 * @returns Native plane at the foot plus transverse/cross-fall gradients.
 * A footprint crossing a ledge cannot be represented by a single shear.
 * Check the 13.5 cm disk against the live triangles, not a nominal grade. */
export function soilPlane(surface:Field, x:number, z:number): Plane | undefined {
  const base = sample(surface,x,z);
  if (!base || base.gx**2+base.gz**2>.32**2) return;
  const u = (x-surface.x)%pitch, v = (z-surface.z)%pitch;
  if (Math.min(u,v,pitch-u,pitch-v)>.14 && Math.abs(u+v-pitch)>.2) return base;
  for(let n=0;n<8;n++){
    const dx=.145*Math.cos(n*Math.PI/4), dz=.145*Math.sin(n*Math.PI/4);
    const h=sample(surface,x+dx,z+dz);
    if(!h || Math.abs(h.y-base.y-dx*base.gx-dz*base.gz)>.0018) return;
  }
  return base;
}
