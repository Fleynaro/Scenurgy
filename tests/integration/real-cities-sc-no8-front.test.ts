import {describe,expect,it} from "vitest";
import {owner} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/g57227805";
import {no8FrontEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/no-eight-front";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
describe("SC #8 | observed east-side loggias, not enlarged massing",()=>{
 it("ties every recessed bay behind a real exterior edge, keeps the mapped entry, and leaves the other part alone",()=>{
  const s=new Survey("near");owner.place(s,"panorama");const model=s.model(),ranges=model.meshes.flatMap(m=>m.surfaces??[]);
  const wide=new Set(ranges.map(r=>r.part).filter(p=>/^sc\.no8\.e\d+\.glass\.\dL$/.test(p)));expect(wide.size).toBe(29);
  expect([...wide].some(p=>p==="sc.no8.e29.glass.0L")).toBe(false);expect(ranges.some(r=>r.part.endsWith(".entry78523"))).toBe(true);
  expect(no8FrontEvidence.stations.length).toBe(4);
  const ring=owner.config.group.parts.find(p=>p.id===no8FrontEvidence.residentialPart)!.polys[0]!.rings[0]!;
  for(const m of model.meshes)for(const r of m.surfaces??[]){const result=r.part.match(/^sc\.no8\.e(\d+)\.glass\.\dL$/);if(!result)continue;
   const i=+result[1]!,a=ring[i]!,b=ring[i+1]!,dx=(b[0]-a[0])/100,dz=(b[1]-a[1])/100,l=Math.hypot(dx,dz);
   for(let j=r.firstIndex;j<r.firstIndex+r.indexCount;j++){const v=m.indices[j]!*3,ux=m.positions[v]!-a[0]/100,uz=m.positions[v+2]!-a[1]/100;
    expect((ux*-dz+uz*dx)/l).toBeCloseTo(-.31,3);
   }
  }
 });
 it("keeps all authoring out of the flat archive comparison and the far primary silhouette",()=>{
  for(const [lod,mode] of [["far","panorama"],["near","archive"]] as const){
   const s=new Survey(lod);owner.place(s,mode);const mm=s.model().meshes;
   expect(mm.some(m=>m.surfaces?.some(r=>r.part.startsWith("sc.no8.")))).toBe(false);
   expect(Math.max(...mm.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1)))).toBe(15);
  }
 });
});