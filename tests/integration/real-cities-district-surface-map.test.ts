import {expect,it} from "vitest";
import {measure} from "../../apps/client/gallery/catalog";
import {RetainedWardrobe} from "../../apps/client/gallery/retained-wardrobe";
import gallery from "../../asset-packs/real-cities/gallery-full";

it("keeps all manual district LODs valid after the Gallery worker transfers the previous model",async()=>{
 const district=gallery.find(g=>g.id==="perm-kondratovo-karl-marx");
 expect(district).toBeDefined();
 if(!district)throw Error("District builder not installed");
 const transport=new RetainedWardrobe(),summary=[] as number[];
 // This is the actual full-district worker sequence, not independent LODs
 // in fresh workers. The atlas is shared within each delivery and detached
 // on send. Far does not need the crown stock; a subsequent Near rebuild does.
 for(const lod of ["near","mid","far","near"] as const){
  const model=await district.build({...district.presets[0]!.values,lod});
  summary.push(measure(model).triangles);
  const crownAtlas=model.meshes.find(m=>m.surfaceMap&&m.material.endsWith(".yardFoliage"))?.surfaceMap?.rgba;
  if(model.facts?.["Full preview delivered LOD"]==="far")expect(crownAtlas).toBeUndefined();else expect(crownAtlas?.byteLength).toBe(128*128*4);
  const {transfer}=transport.delivery(model,model);
  if(crownAtlas)expect(transfer).toContain(crownAtlas.buffer);
  structuredClone(undefined,{transfer});
  if(crownAtlas)expect(crownAtlas.byteLength).toBe(0);
 }
 expect(summary[0]).toBeGreaterThanOrEqual(summary[1]!);
 expect(summary[1]).toBeGreaterThanOrEqual(summary[2]!);
 expect(summary[0]).toBe(summary[3]);
},45000);