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
