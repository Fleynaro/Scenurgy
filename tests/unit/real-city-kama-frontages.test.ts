import {expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {drawKamaFrontages,kamaFrontages} from "../../asset-packs/real-cities/perm/kondratovo/chunks/area-kama-frontages";
import type {VerifiedSource} from "../../asset-packs/real-cities/perm/kondratovo/construction/observed-frontage";

const sources=import.meta.glob<{default:VerifiedSource}>("../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/kama-frontages/*.source.json",{eager:true});
const near=(mode:"archive"|"panorama")=>{const s=new Survey("near");const f=drawKamaFrontages(s,mode);return {f,m:s.model().meshes};};
it("keeps each observed Kamaskaya storefront tied to one unchanged archived owner",()=>{
 const src=Object.values(sources).map(v=>v.default);
 expect(src).toHaveLength(7);
 const tile=areaTiles.find(x=>x.key==="15/21491/9903")!;
 for(const g of src)expect(tile.buildings.find(b=>b.id===g.id)).toEqual({id:g.id,refs:g.refs,parts:g.parts});
 expect(new Set(kamaFrontages.map(g=>g.card.id)).size).toBe(7);
 expect(new Set(kamaFrontages.map(g=>g.id))).toEqual(new Set(src.map(g=>g.id)));
});
it("keeps the date-specific open counter and roof trusses open rather than hiding a guessed finished shell",()=>{
 const arch=near("archive"),photo=near("panorama");
 const parts=(m:ReturnType<typeof near>["m"])=>m.flatMap(x=>x.surfaces?.map(y=>y.part)??[]);
 const a=parts(arch.m),b=parts(photo.m),site="kondratovo.7091594176.7091594116.";
 expect(a.some(x=>x.startsWith(site)&&x.endsWith(".roof"))).toBe(true);
 expect(b.some(x=>x.startsWith(site)&&x.endsWith(".roof"))).toBe(false);
 expect(b.some(x=>x.startsWith(site)&&x.includes(".truss"))).toBe(true);
 expect(b.some(x=>x.startsWith(site)&&x.endsWith(".archivedGreenFence"))).toBe(true);
 expect(a.includes("kondratovo.4164971589.4164971589.outline0.edge0.2.wall")).toBe(true);
 expect(b.includes("kondratovo.4164971589.4164971589.outline0.edge0.2.wall")).toBe(false);
 expect(b.some(x=>x.startsWith("kondratovo.1580621614.")&&x.endsWith(".foldedRoof"))).toBe(true);
 expect(b.some(x=>x.startsWith("kondratovo.7091594176.1580394334.")&&x.endsWith(".foldedRoof"))).toBe(true);
 expect(photo.f.kamaArchivePortions).toBe(8);
});
it("exports seven lightweight coherent exterior geometries at all LODs",()=>{
 const totals:Record<LOD,number>={near:0,mid:0,far:0};
 for(const lod of ["near","mid","far"] as const){
  const s=new Survey(lod);const f=drawKamaFrontages(s);
  expect(f.kamaFrontageOwners).toBe(7);expect(f.kamaReferenceCount).toBeGreaterThan(20);
  for(const m of s.model().meshes){
   const N=m.positions.length/3;
   expect(m.surfaceMap).toBeUndefined();expect(m.indices.length%3).toBe(0);
   for(const i of m.indices)expect(i).toBeLessThan(N);
   expect(Array.from(m.positions).every(Number.isFinite)).toBe(true);
   totals[lod]+=m.indices.length/3;
  }
 }
 expect(totals.near).toBeGreaterThan(totals.mid);expect(totals.mid).toBeGreaterThan(totals.far);
 expect(totals.far).toBeLessThan(2300);
});

function showcaseStock(lod:LOD,mode:"archive"|"panorama"="panorama"){
 const scene=new Survey(lod);drawKamaFrontages(scene,mode);
 const out=new Map<string, {indices:number; ys:number[]; material:string}>();
 for(const m of scene.model().meshes)for(const s of m.surfaces??[]){
  const ys=Array.from(m.indices.slice(s.firstIndex,s.firstIndex+s.indexCount),i=>m.positions[3*i+1]!);
  const old=out.get(s.part);
  if(old){old.indices+=s.indexCount;old.ys.push(...ys);}
  else out.set(s.part,{indices:s.indexCount,ys,material:m.material??""});
 }
 return out;
}

it("keeps the photographed showcase subdivisions legible in Near and Mid without changing the archive fallback",()=>{
 const near=showcaseStock("near"),mid=showcaseStock("mid"),far=showcaseStock("far");
 const flower="kondratovo.1580621614.1580621614.outline0.edge0.2.";
 const grocer="kondratovo.1580621664.1580621664.outline0.edge0.5.";
 const brick="kondratovo.1956066021.1956066021.outline0.edge0.5.";
 for(const stock of [near,mid]){
  expect([...stock.keys()].filter(k=>k.startsWith(flower+"flowerBay")&&k.endsWith(".lower0"))).toHaveLength(3);
  for(let i=0;i<7;i++){
   const glass=stock.get(grocer+"pantryRibbon.pane"+i)!;
   const opaque=stock.get(grocer+"pantryRibbon.lower"+i)!;
   const header=stock.get(grocer+"pantryRibbon.header"+i)!;
   expect(glass.material).not.toEqual(opaque.material);
   expect(header.material).toBe("real-cities:storefrontGreen");
   expect(Math.max(...opaque.ys)).toBeLessThan(Math.min(...glass.ys));
   expect(Math.max(...glass.ys)).toBeLessThan(Math.min(...header.ys));
  }
  for(let i=0;i<3;i++){
   const bay=brick+"brickRetailBay"+i;
   const regular=stock.get(bay+".pane0")!, upper=stock.get(bay+".headlight0")!;
   expect(Math.min(...regular.ys)).toBeGreaterThan(.68);
   expect(Math.max(...regular.ys)).toBeLessThan(Math.min(...upper.ys));
   expect(stock.get(bay+".transom")?.indices).toBe(stock===near?36:6);
   expect([...stock.keys()].filter(k=>k.startsWith(bay+".lightBar"))).toHaveLength(stock===near?7:3);
  }
 }
 expect([...far.keys()].filter(k=>k.startsWith(brick+"brickRetailBay")&&k.includes(".lightBar"))).toHaveLength(0);
 expect(far.get(grocer+"pantryRibbon.lower0")).toBeDefined();
 expect(far.get(grocer+"pantryRibbon.header0")).toBeDefined();
 const archive=showcaseStock("near","archive");
 expect(archive.get(flower+"flowerDisplay.glass")).toBeDefined();
 expect(archive.get(grocer+"largePantry.glass")).toBeDefined();
 expect(archive.get(brick+"shopGlass2.glass")).toBeDefined();
 expect([...archive.keys()].some(k=>[flower+"flowerBay",grocer+"pantryRibbon",brick+"brickRetailBay"].some(prefix=>k.startsWith(prefix)))).toBe(false);
});
