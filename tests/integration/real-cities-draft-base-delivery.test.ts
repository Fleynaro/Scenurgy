import {createHash} from "node:crypto";
import type {GalleryModel} from "@scenurgy/asset-sdk";
import {describe,expect,it} from "vitest";
import {measure} from "../../apps/client/gallery/catalog";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {draftJobs,drawDraftJobs} from "../../asset-packs/real-cities/perm/kondratovo/area/draft-jobs";
import {draftOwners} from "../../asset-packs/real-cities/perm/kondratovo/area/draft-owners";
import {promotedGroups} from "../../asset-packs/real-cities/perm/kondratovo/area/district";
import gallery from "../../asset-packs/real-cities/gallery-full";
function vertexAndPigmentDigest(model:GalleryModel):string{
 const hash=createHash("sha256");
 for(const m of model.meshes){
  hash.update(JSON.stringify([m.part,m.material,m.color,m.roughness,m.metallic,m.stock,m.surfaces]));
  for(const source of [m.positions,m.normals,m.indices,m.colors,m.flow,m.surfaceMap?.uv,m.surfaceMap?.rgba])
   if(source)hash.update(Buffer.from(source.buffer,source.byteOffset,source.byteLength));
 }
 return hash.digest("hex");
}
const tags=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));
const jobs=draftJobs(areaTiles,draftOwners,promotedGroups);
const old=jobs.map(({source,owner:{base:_,...owner}})=>({source,owner}));
describe("base pass in the original Kondratovo draft registry",()=>{
 it("selects schematic work only for untouched jobs and keeps the archive comparison untouched",async()=>{
  expect(jobs).toHaveLength(246);
  const a=jobs.find(j=>j.source.id==="1580389184")!,b=jobs.find(j=>j.source.id==="1580384364")!,c=jobs.find(j=>j.source.id==="1580484774")!;
  expect(a.owner.base).toBeDefined();expect(b.owner.base).toBeUndefined();expect(c.owner.base).toBeDefined();
  const base=new Survey("near"),retained=new Survey("near"),compared=new Survey("near");
  await drawDraftJobs([a,c],base,"panorama");
  await drawDraftJobs([b],retained,"panorama");
  await drawDraftJobs([a,c],compared,"archive");
  expect(tags(base).some(p=>p.includes(".base.schematicWindow."))).toBe(true);
  expect(tags(compared).some(p=>p.includes(".base."))).toBe(false);
  expect(tags(retained).some(p=>p.includes("frontGlazing"))).toBe(true);
 });
 it("measures full district payload and the legacy before/after for each actual displayed LOD",async()=>{
  const district=gallery.find(g=>g.id==="perm-kondratovo-karl-marx")!;
  let previous=Infinity;
  for(const lod of ["near","mid","far"] as const){
   const t0=performance.now();
   const baseline=new Survey(lod),detail=new Survey(lod);
   await drawDraftJobs(old,baseline,"panorama");const t1=performance.now();
   await drawDraftJobs(jobs,detail,"panorama");const t2=performance.now();
   const a=measure(baseline.model()),d=measure(detail.model());
   const start=performance.now(),full=await district.build({...district.presets[0]!.values,lod}),m=measure(full),t3=performance.now();
   console.log("draft-metrics",JSON.stringify({lod,original:a,base:d,full:m,actualSchematicLod:full.facts?.["Schematic facade detail"],trials:full.facts?.["Full preview budget trials"],legacyBuildMs:Math.round(t1-t0),baseBuildMs:Math.round(t2-t1),fullBuildMs:Math.round(t3-start),schematicOwners:full.facts?.schematicBaseGroups}));
   expect(full.facts?.schematicBaseGroups).toBeGreaterThan(205);
   expect(full.facts?.["Full preview bytes"]).toBe(m.bytes);
   expect(full.facts?.["Full preview requested LOD"]).toBe(lod);
   const detailOrder=["near","mid","far"] as const;
   const effective=full.facts?.["Full preview delivered LOD"] as typeof detailOrder[number];
   expect(detailOrder).toContain(effective);
   expect(detailOrder.indexOf(effective)).toBeGreaterThanOrEqual(detailOrder.indexOf(lod));
   const geometryAttempts=String(full.facts?.["Full preview geometry trials"]).split(", ");
   expect(geometryAttempts[0]?.split(":")[0]).toBe(lod+"/"+lod);
   expect(geometryAttempts.at(-1)?.split(":")[0]).toBe(effective+"/"+full.facts?.["Schematic facade detail"]);
   expect(m.bytes).toBeLessThanOrEqual(64*1024*1024);
   const attempts=String(full.facts?.["Full preview budget trials"]).split(", ");
   expect(attempts[0]?.split(":")[0]).toBe(lod);
   for(const attempt of attempts.slice(0,-1))expect(Number(attempt.split(":")[1])).toBeGreaterThan(64*1024*1024);
   expect(attempts.at(-1)?.split(":")[0]).toBe(full.facts?.["Schematic facade detail"]);
   expect(m.triangles).toBeLessThanOrEqual(previous);previous=m.triangles;
   if(lod==="near"){
    // Exact semantic recipe with different insertion order still hits the
    // worker's learned tier. Hash geometry, per-face labels and pigment
    // buffers, not only counts or a representative window.
    const expected=vertexAndPigmentDigest(full);
    const reordered=Object.fromEntries(Object.entries({...district.presets[0]!.values,lod}).reverse());
    const warm=await district.build(reordered);
    expect(String(warm.facts?.["Full preview budget trials"]).split(", ")).toEqual([attempts.at(-1)]);
    expect(measure(warm)).toEqual(m);
    expect(vertexAndPigmentDigest(warm)).toBe(expected);
   }
  }
 },60000);
});