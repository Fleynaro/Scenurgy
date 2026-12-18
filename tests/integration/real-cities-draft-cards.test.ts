import {expect,it} from "vitest";
import descriptor from "../../asset-packs/real-cities/catalogue.generated.json";
import {draftCards} from "../../asset-packs/real-cities/perm/kondratovo/area/draft-cards";

it("discovers all provisional objects separately and centers only the inspection copy",async()=>{
 expect(draftCards).toHaveLength(246);
 const ids=draftCards.map(card=>card.id), archived=descriptor.filter(card=>card.id.startsWith("perm-kondratovo-draft-"));
 expect(new Set(ids).size).toBe(246);
 expect(archived.map(card=>card.id).sort()).toEqual([...ids].sort());
 const card=draftCards.find(v=>v.id==="perm-kondratovo-draft-1580486774");
 expect(card).toBeDefined();
 const model=await card!.build({lod:"near"}), positions=model.meshes.flatMap(m=>Array.from(m.positions));
 const xs=positions.filter((_,i)=>i%3===0), zs=positions.filter((_,i)=>i%3===2);
 expect(xs.length).toBeGreaterThan(30);
 expect(Math.min(...xs)+Math.max(...xs)).toBeCloseTo(0,4);
 expect(Math.min(...zs)+Math.max(...zs)).toBeCloseTo(0,4);
 expect(model.facts?.coverage).toBe("provisional");
});

it("loads both complete district modes and retains original map shells and the same fixed camera in archive mode",async()=>{
 const {default:gallery}=await import("../../asset-packs/real-cities/gallery-full");
 const district=gallery.find(card=>card.id==="perm-kondratovo-karl-marx");
 expect(district).toBeDefined();
 if(!district)throw Error("Unable to find actual district card");
 const v={lod:"far",view:"sadovyyHouseTwo",northContext:"off",archiveBuildings:"on"} as const;
 const [provisional,archive]=await Promise.all([district.build({...v,heightMode:"panorama"}),district.build({...v,heightMode:"archive"})]);
 expect(provisional.facts?.provisionalBuildingGroups).toBe(246);
 expect(archive.facts?.provisionalBuildingGroups).toBeUndefined();
 expect(provisional.stage?.camera).toEqual(archive.stage?.camera);
 expect(provisional.meshes.length).toBeGreaterThan(30);
 expect(archive.meshes.length).toBeGreaterThan(30);
 const parts=(m:typeof archive)=>m.meshes.flatMap(x=>x.surfaces??[]).map(r=>r.part);
 const gray=(m:typeof archive)=>parts(m).filter(p=>p.startsWith("source.g"));
 expect(gray(archive).length).toBeGreaterThan(300);
 expect(gray(provisional).length).toBe(0);
 // Keep the archive axes for both crossings while showing only photo-derived stripes in the normal view.
 for(const id of ["4954355","4948630"]){
   const axis=(p:string)=>p.includes(".f"+id+".crossing.");
   const paint=(p:string)=>p.startsWith("kondratovo.ne.cross"+id+".band");
   expect(parts(archive).some(axis)).toBe(true);
   expect(parts(archive).some(paint)).toBe(false);
   expect(parts(provisional).some(axis)).toBe(false);
   expect(parts(provisional).some(paint)).toBe(true);
 }
},15000);
