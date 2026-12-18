import {it,expect} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {drawPublicSideExteriors,publicSideExteriors} from "../../asset-packs/real-cities/perm/kondratovo/chunks/area-public-sides";
import hip from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/southeast-public/central-steep-hip.source.json";
import pavilion from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/kultura-side/dark-path-pavilion.source.json";

const IDs=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces?.map(p=>p.part)??[]);
it("retains two exact disconnected owner plans and leaves their nominal source heights intact",()=>{
 for(const {id,refs,parts,ownerTile} of [hip,pavilion])expect(areaTiles.find(t=>t.key===ownerTile)?.buildings.find(b=>b.id===id)).toEqual({id,refs,parts});
 expect(publicSideExteriors.map(x=>x.id)).toEqual(["6457132832","2048244270"]);
 const builder=publicSideExteriors[1],a=new Survey("near"),p=new Survey("near");
 expect(builder.place(a,"archive").displayedRoofMaxM).toBe(6);
 const b=builder.place(p,"panorama");
 expect(b.archiveRoofMaxM).toBe(6);
 expect(b.displayedRoofMaxM).toBeGreaterThan(7.1);
 expect(b.displayedRoofMaxM).toBeLessThan(8.2);
 expect(IDs(p).some(s=>s.endsWith(".foldedRoof")&&s.startsWith("kondratovo.2048244270."))).toBe(true);
 expect(IDs(a).some(s=>s.endsWith(".foldedRoof"))).toBe(false);
});
it("captures observed differences without a copied neighboring logo or guessed entrances; LODs get lighter",()=>{
 const totals:Record<LOD,number>={near:0,mid:0,far:0};
 for(const lod of ["near","mid","far"] as const){
  const s=new Survey(lod),f=drawPublicSideExteriors(s);
  expect(f.publicSideExteriorCount).toBe(2);
  const all=IDs(s);
  expect(all.some(x=>x.startsWith("kondratovo.6457132832.")&&x.endsWith(".lowWindow.glass"))).toBe(true);
  expect(all.some(x=>x.startsWith("kondratovo.2048244270.")&&x.endsWith(".brightUpperSash.glass"))).toBe(true);
  expect(all.some(x=>x.includes(".entry")||x.includes(".glyph"))).toBe(false);
  for(const m of s.model().meshes){
   expect(m.positions.every(Number.isFinite)).toBe(true);expect(m.indices.every(i=>i<m.positions.length/3)).toBe(true);
   expect(m.surfaces?.reduce((sum,p)=>sum+p.indexCount,0)).toBe(m.indices.length);
   totals[lod]+=m.indices.length/3;
  }
 }
 expect(totals.near).toBeGreaterThan(totals.mid);
 expect(totals.mid).toBeGreaterThan(totals.far);
 expect(totals.far).toBeLessThan(410);
});
