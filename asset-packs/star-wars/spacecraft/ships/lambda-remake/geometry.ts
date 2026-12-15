import { applyPose, rotateVector, type GeometryBatch, type LocalPose, type SurfaceRange } from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import type { Finish } from "../lambda/identity";
import type { Controls, Partition } from "./contract";
import { articulation, station } from "./rig";
import { directory, packed } from "./stock";

/** One offline-partitioned island in the reference buffer. */
interface Region {
  readonly entry: Partition;
  /** Byte offset of six interleaved Float32s per vertex, followed by local uint16 indices. */
  readonly offset: number;
}
const groups = new Map<Finish,Region[]>();
let length = 0;
for (const entry of directory) {
  const regions = groups.get(entry[2]) ?? [];
  regions.push({entry,offset:length});
  groups.set(entry[2],regions);
  length += entry[5]*24+entry[6]*2;
}
let bytes: DataView | undefined;
/** @returns Private immutable reference; never transfer its own ArrayBuffer. */
function source() {
  if (bytes) return bytes;
  const raw = atob(packed);
  if (raw.length !== length) throw Error("Truncated shuttle stock");
  const bin = new Uint8Array(length);
  for (let i=0;i<raw.length;i++) bin[i] = raw.charCodeAt(i);
  bytes = new DataView(bin.buffer);
  return bytes;
}

/** @param p - Uniform scale and outer shape controls.
 * @param group - Rigid local frame. @param v - Flight position. @param n - Split normal.
 * @returns A continuously reshaped outer foil and its inverse-transpose normal.
 * Do not stretch the body, rotate the drawing as a whole, or move a hinge bearing. */
export function shape(p: Controls, group:number, v:Vec3, n:Vec3): readonly [Vec3,Vec3] {
  const [x,y,z] = v;
  const foil = (group === 3 || group === 8) && y < -3.2;
  const fin = group === 2 && y > 5.8;
  const k = foil ? p.span/100 : fin ? p.fin/100 : 1;
  if (k === 1) return [station(p,v),n];
  const dy = (y-(foil ? -3.2 : 5.8))*(k-1);
  // The face is inclined 30 degrees from the vertical. Moving its distal
  // vertices along that inclination keeps a folded tip above its own socket.
  const skew = foil ? -Math.sign(x)/Math.sqrt(3) : 0;
  const normalY = (n[1]-skew*(k-1)*n[0])/k;
  const size = Math.hypot(n[0],normalY,n[2]);
  return [station(p,[x+skew*dy,y+dy,z]),[n[0]/size,normalY/size,n[2]/size]];
}

/** @param p - Builder controls. @returns One bind-space rig for inspector and initial mesh. */
export function rig(p: Controls) {
  return articulation(p,directory.map(([part,,,,group])=>[part,group]));
}

/** @param p - Recipe. @param level - Requested LOD. @param signal - Worker lifetime.
 * @returns One fresh transfer batch per finish. All face picks still resolve to their own part. */
export function fabricate(p: Controls, level:number, signal: AbortSignal): GeometryBatch[] {
  const input = source(), {transform} = rig(p);
  const output:GeometryBatch[] = [];
  for (const [finish,all] of groups) {
    signal.throwIfAborted();
    const regions=all.filter(({entry})=>entry[3]>=level);
    if (!regions.length) continue;
    const nv=regions.reduce((count,row)=>count+row.entry[5],0);
    const ni=regions.reduce((count,row)=>count+row.entry[6],0);
    if (nv > 65535) throw Error("Shuttle draw exceeds index budget");
    const positions=new Float32Array(3*nv), normals=new Float32Array(3*nv), indices=new Uint16Array(ni);
    const surfaces:SurfaceRange[]=[];
    let first=0,base=0;
    for (const {entry:[part,,,,group,vertices,count],offset} of regions) {
      const pose:LocalPose=transform(group);
      let at=offset;
      for(let i=0;i<vertices;i++,at+=24) {
        const [v,n] = shape(p,group,
          [input.getFloat32(at,true),input.getFloat32(at+4,true),input.getFloat32(at+8,true)],
          [input.getFloat32(at+12,true),input.getFloat32(at+16,true),input.getFloat32(at+20,true)]);
        positions.set(applyPose(v,pose),(i+base)*3);
        normals.set(rotateVector(n,pose.rotation),(i+base)*3);
      }
      for(let j=0;j<count;j++) indices[first+j]=input.getUint16(at+2*j,true)+base;
      surfaces.push({firstIndex:first,indexCount:count,slot:parseLocalId(part+"."+finish,"")});
      first+=count;
      base+=vertices;
    }
    output.push({ id:parseLocalId("stock."+finish,""),positions,normals,indices,surfaces,
      mapping:{kind:"triplanar",metresPerUnit:1} });
  }
  return output;
}
