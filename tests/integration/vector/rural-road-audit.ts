import { createHash } from "node:crypto";
import { openVectorGeneration } from "@scenurgy/generation-pack";
import { owner } from "@scenurgy/generation-pack/authoring";
import type { Instance, Line, Page, VectorMap, XZ } from "@scenurgy/generation-pack";
import { expect } from "vitest";

export const rect = (x:number,z:number,w:number,h:number): readonly XZ[] =>
  [{x,z},{x:x+w,z},{x:x+w,z:z+h},{x,z:z+h}];
const metres=(a:XZ,b:XZ)=>Math.hypot(b.x-a.x,b.z-a.z);
const mix=(a:XZ,b:XZ,t:number)=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
const key=(p:Page)=>p.x+":"+p.z;
const mine=(i:Instance,road:Line)=>i.id.includes(road.id);

function sha(rows:readonly Instance[], road:Line) {
  const h = createHash("sha256");
  for(const i of rows.filter(i=>mine(i,road))) {
    h.update(JSON.stringify([i.id,i.at,i.yaw,i.context?.region,i.context?.era]));
    for(const m of i.meshes) for(const ar of [m.positions,m.indices])
      h.update(Buffer.from(ar.buffer,ar.byteOffset,ar.byteLength));
  }
  return h.digest("hex");
}

/** Barycentric ray along the up axis; verify actual native roadway
 * triangles instead of trusting geometric route endpoints and bounds. */
function carriageway(i: Instance, p: XZ) {
  const c=Math.cos(i.yaw),s=Math.sin(i.yaw),dx=p.x-i.at.x,dz=p.z-i.at.z;
  const x=c*dx-s*dz,z=s*dx+c*dz;
  let y=-Infinity;
  for(const m of i.meshes) {
    if(m.material!=="routes:road")continue;
    const { positions:n,indices:k }=m;
    for(let j=0;j<k.length;j+=3){
      const a=3*k[j]!,b=3*k[j+1]!,c=3*k[j+2]!;
      if(x<Math.min(n[a]!,n[b]!,n[c]!)-.00002||x>Math.max(n[a]!,n[b]!,n[c]!)+.00002||
         z<Math.min(n[a+2]!,n[b+2]!,n[c+2]!)-.00002||z>Math.max(n[a+2]!,n[b+2]!,n[c+2]!)+.00002)continue;
      const U=n[b]!-n[a]!,V=n[b+2]!-n[a+2]!,W=n[c]!-n[a]!,Y=n[c+2]!-n[a+2]!;
      const px=x-n[a]!,pz=z-n[a+2]!,d=U*Y-V*W;
      if(Math.abs(d)<1e-9)continue;
      const u=(px*Y-pz*W)/d,v=(U*pz-V*px)/d;
      if(Math.min(u,v,1-u-v)<-.00002)continue;
      y=Math.max(y,i.at.y+u*n[b+1]!+v*n[c+1]!+(1-u-v)*n[a+1]!);
    }
  }
  return y;
}

export async function roadSection(map:VectorMap,road:Line) {
  const samples:XZ[]=[];
  for(const [j,a] of road.points.entries()){
    const b=road.points[j+1];if(!b)continue;
    const n=Math.ceil(metres(a,b)/11);
    for(let i=0;i<n;i++)samples.push(mix(a,b,i/n));
  }
  samples.push(road.points.at(-1)!);
  const owners=[...new Map(samples.map(p=>[key(owner(p)),owner(p)]))];
  const session=openVectorGeneration(map);
  const receipts=new Map<string,string>(),stock=new Map<string,Instance>();
  for(const [k,page] of owners) {
    const r=await session.page({page,lod:2});
    expect(r.issues,"native "+k).toEqual([]);
    receipts.set(k,sha(r.instances,road));
    for(const i of r.instances.filter(i=>i.providerId==="routes:network"))stock.set(i.id,i);
  }
  const backwards=openVectorGeneration(map);
  for(const [k,page] of [...owners].reverse().filter((_,i)=>i===0||i===owners.length-1||i===Math.floor(owners.length/2))){
    const out=await backwards.page({page,lod:2});
    expect(out.issues).toEqual([]);
    expect(sha(out.instances,road),k+" reverse order").toEqual(receipts.get(k));
  }
  const roadStock=[...stock.values()];
  for(const p of samples){
    let y=-Infinity;
    for(const i of roadStock)if(metres(i.at,p)<133)
      y=Math.max(y,carriageway(i,p));
    expect(Number.isFinite(y),"no native carriageway at "+p.x+","+p.z).toBe(true);
    expect(y).toBeGreaterThan(4.98);
    expect(y).toBeLessThan(5.18);
  }
  const modes=new Set([...stock.values()].filter(i=>mine(i,road))
    .map(i=>String(i.context?.region)+":"+String(i.context?.era)));
  return { owners:owners.length, samples:samples.length, modes, instances:roadStock };
}
