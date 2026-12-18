import {expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {owner} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/rough-nw/g3786344570";
const ring=[[-216.25,215.60],[-210.54,203.85],[-211.81,203.22],[-211.49,201.95],[-217.52,199.09],[-218.16,200.36],[-223.87,197.51],[-229.58,209.57]];
const area=(q:readonly number[][])=>Math.abs(q.reduce((s,p,i)=>{const b=q[(i+1)%q.length]!;return s+p[0]!*b[1]!-p[1]!*b[0]!;},0))/2;
it("covers the true stepped footprint at all LOD, leaves 5m archive untouched and does not fabricate unseen openings",()=>{
 for(const lod of ["near","mid","far"] as const)for(const mode of ["panorama","archive"] as const){const s=new Survey(lod),f=owner.place(s,mode);let projected=0,maxY=0;const parts=new Set<string>();
 for(const m of s.model().meshes){for(let j=1;j<m.positions.length;j+=3)maxY=Math.max(maxY,m.positions[j]!);for(const r of m.surfaces??[]){parts.add(r.part);
 if(!r.part.endsWith(".publicRedRoof"))continue;for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){const v=[0,1,2].map(n=>{const ix=m.indices[i+n]!*3;return[m.positions[ix]!,m.positions[ix+2]!];});projected+=area(v);}}}
 expect(f.maxHeightM).toBe(mode==="panorama"?9:5);expect(f.photoWitnessCount).toBe(mode==="panorama"?3:0);
 expect(projected).toBeCloseTo(mode==="panorama"?area(ring):0,2);expect(maxY).toBeCloseTo(mode==="panorama"?9:5,0);
 expect([...parts].some(p=>/publicGlass|casement|observedDoor/.test(p))).toBe(false);}
});
