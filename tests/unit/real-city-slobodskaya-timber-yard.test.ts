import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawCentralSlobodskaya,centralSlobodskayaHouses as houses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya";
import {drawSlobodskayaTimberFence,placeSlobodskayaTimberAnnex,slobodskayaTimberSource,slobodskayaTimberEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/slobodskaya-timber-yard";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/source.json";
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces?.map(r=>r.part)??[]);
describe("Slobodskaya timber annex and recorded fence",()=>{
 it("preserves archive provenance and replaces just the exposed walls and roof",()=>{
  const h=houses["3319948705"],nav=new Survey("near"),archive=new Survey("near"),far=new Survey("far");
  const original=h.place(archive,"archive");
  expect(placeSlobodskayaTimberAnnex(nav,"3319948705",h)?.sourceHeights).toBe(original.sourceHeights);
  expect(placeSlobodskayaTimberAnnex(far,"3319948705",h)).toBeDefined();
  expect(original.maxHeightM).toBe(4);
  expect(slobodskayaTimberEvidence.photos).toHaveLength(2);
  expect(slobodskayaTimberSource.annex.riseM).toBe(2.45);
  expect(parts(nav).some(p=>p.includes("timberCourse"))).toBe(true);
  expect(parts(nav).some(p=>p.startsWith("rough3319948705.p0.d0.r0.w0."))).toBe(true);
  expect(parts(far).every(p=>!p.includes("timberCourse"))).toBe(true);
  expect(parts(archive).every(p=>!p.includes("slobodskayaTimber"))).toBe(true);
 });
 it("places only the recorded fence section outside the unmodified lane and on one stream cell",()=>{
  const near=new Survey("near"),other=new Survey("near"),overview=new Survey("far"),raw=new Survey("near");
  const cell=slobodskayaTimberSource.fence.cell;
  expect(slobodskayaTimberSource.fence.archiveFeature).toBe("fence_a:648");
  expect(drawSlobodskayaTimberFence(near,cell)).toEqual({fences:1});
  expect(drawSlobodskayaTimberFence(other,"x6-z-2")).toEqual({fences:0});
  expect(drawSlobodskayaTimberFence(overview,cell,true)).toEqual({fences:0});
  const roads=Object.values(source.triangles).flat();
  for(const m of near.model().meshes)for(let i=0;i<m.positions.length;i+=3){
   const x=m.positions[i]!*1000,z=m.positions[i+2]!*1000;
   expect(roads.some(t=>{
    const d=t.map((a,j)=>{const b=t[(j+1)%3]!;return (b[0]!-a[0]!)*(z-a[1]!)-(b[1]!-a[1]!)*(x-a[0]!);});
    return d.every(n=>n>0)||d.every(n=>n<0);
   })).toBe(false);
  }
  expect(drawCentralSlobodskaya(raw,cell,false,true,false)).toEqual(drawCentralSlobodskaya(new Survey("near"),cell));
  expect(parts(raw).every(p=>!p.startsWith("slobodskayaTimber"))).toBe(true);
 });
});
