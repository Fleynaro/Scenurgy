import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { at, type Point } from "./math";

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
