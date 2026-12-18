import {expect,it} from "vitest";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import {ownedNorthernStreet} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/reviewed-corridor";
import {reviewedAnchorIds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/reviewed-corridor-ids";
import {originalContext} from "../../asset-packs/real-cities/perm/kondratovo/reference/north-context";
it("the signed public crossing, kerb and short grass really exist in the native district at ordinary settings",()=>{
 const near=ownedNorthernStreet("near"),mid=ownedNorthernStreet("mid"),far=ownedNorthernStreet("far"),s=near.meshes;
 expect(s.every(m=>m.part.startsWith("owner/15-21490-9902/"))).toBe(true);
 const zebra=s.filter(m=>m.part.includes("road-711474-"));expect(zebra.reduce((n,m)=>n+m.indices.length/6,0)).toBe(15);
 expect(zebra.map(m=>m.material).sort()).toEqual(["crosswalk-paint","weathered-yellow-marking"]);
 expect(s.some(m=>m.material==="observed-verge-kerb"&&m.part.includes("1850470"))).toBe(true);
 const grass=(m:typeof near)=>m.meshes.filter(q=>q.material==="living-grass").reduce((n,q)=>n+q.indices.length/3,0);
 expect(grass(near)).toBeGreaterThan(grass(mid));expect(grass(mid)).toBeGreaterThan(0);expect(grass(far)).toBe(0);
 expect(s.some(m=>m.surfaces?.some(k=>k.part.includes("referenceA.publicVergeRail")))).toBe(true);
 expect(s.every(m=>!m.part.includes("photo-supported-roadside-apron"))).toBe(true);
 const comparison=originalContext("near",false,false);
 expect(comparison.meshes.every(m=>!m.part.includes("road-711474-")&&!m.surfaces?.some(k=>k.part.includes("referenceA.")))).toBe(true);
});
it("replaces exactly the named source fragments, never surface doubles nor cuts to the rest of the archive",()=>{
 const prior=archiveDistrict(areaTiles,new Set(),false,undefined,false),next=archiveDistrict(areaTiles,new Set(),false,undefined,false,true);
 const ids=(q:typeof prior)=>new Set(q.meshes.flatMap(m=>m.surfaces?.map(s=>s.part)??[]));const a=ids(prior),b=ids(next);
 const removed=[...a].filter(k=>!b.has(k));expect(removed.length).toBeGreaterThan(4);
 for(const k of removed){const m=/^source.t15\.21490\.9902\.f(\d+)\.\w+\.1$/.exec(k);expect(m).toBeTruthy();expect(reviewedAnchorIds.has(m![1]!)).toBe(true);}
 expect([...b].some(k=>k.includes(".road.0"))).toBe(true);expect([...b].every(k=>a.has(k))).toBe(true);
});