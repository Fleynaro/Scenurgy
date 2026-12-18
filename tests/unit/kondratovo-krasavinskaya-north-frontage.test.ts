import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {bandLimits,krasavinskayaNorthParking,frontMasts,frontPlants,northApron,westApron,
 drawKrasavinskayaNorthFrontage,krasavinskayaNorthFrontageBounds,outsideArchivedDrive}
 from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/krasavinskaya-north-frontage";

describe("north Krasavinskaya observed public frontage",()=>{
 it("keeps all marked poses inside the apron and clear of standing objects and road centre",()=>{
  const seen=new Set<string>();
  for(const s of krasavinskayaNorthParking){
   const [e,,n]=s.position,[a,b]=bandLimits(northApron,e)!;
   expect(n-2).toBeGreaterThan(a);
   expect(n+2).toBeLessThan(b);
   expect(s.autoPlace).toBe(false);expect(seen.has(s.id)).toBe(false);seen.add(s.id);
   for(const o of frontMasts) expect(Math.hypot(e-o.p[0],n-o.p[1])).toBeGreaterThan(2.5);
  }
  expect(seen.size).toBe(15);
  for(const o of [...frontMasts,...frontPlants]){
   const [e,n]=o.p,g=bandLimits(northApron,e)??bandLimits(westApron,e);
   if(g)expect(n-g[1]).toBeGreaterThan(.38);
   expect(n).toBeLessThan(outsideArchivedDrive(e));
  }
 });
 it("splits draws into actual game cells, with no global scatter or mutable route",()=>{
  const none=new Survey("near");drawKrasavinskayaNorthFrontage(none,"x10-z13");expect(none.model().meshes).toHaveLength(0);
  for(const k of Object.keys(krasavinskayaNorthFrontageBounds)){
   const d=new Survey("near");drawKrasavinskayaNorthFrontage(d,k);expect(d.model().meshes.length).toBeGreaterThan(0);
  }
 });
 it("reduces lights/foliage paint by LOD while preserving solid surfaces",()=>{
  const counts=["near","mid","far"].map(l=>{
   const d=new Survey(l as "near"|"mid"|"far");drawKrasavinskayaNorthFrontage(d);
   return d.model().meshes.reduce((out,m)=>out+m.indices.length/3,0);
  });
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
  expect(counts[0]).toBeLessThan(4000);
 });
});
