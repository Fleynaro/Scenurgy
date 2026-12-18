import {expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {drawSoutheastPublic,southeastPublic} from "../../asset-packs/real-cities/perm/kondratovo/chunks/area-southeast-public";
import type {VerifiedSource} from "../../asset-packs/real-cities/perm/kondratovo/construction/observed-frontage";

const inputs=import.meta.glob<{default:VerifiedSource}>(["../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/southeast-public/*.source.json","!**/central-steep-hip.source.json"],{eager:true});
const ids=(s:Survey)=>s.model().meshes.flatMap(x=>(x.surfaces??[]).map(k=>k.part));
it("pins all four individual addresses/owners to the same archive plan and nominal source heights",()=>{
 const src=Object.values(inputs).map(m=>m.default);
 expect(src).toHaveLength(4);
 const tile=areaTiles.find(a=>a.key==="15/21491/9903")!;
 for(const {id,refs,parts,ownerTile} of src){
  expect(ownerTile).toBe(tile.key);
  expect(tile.buildings.find(x=>x.id===id)).toEqual({id,refs,parts});
 }
 expect(new Set(southeastPublic.map(o=>o.id))).toEqual(new Set(src.map(x=>x.id)));
 expect(new Set(southeastPublic.map(o=>o.card.id)).size).toBe(4);
});
it("preserves the difference between archived solids and individually photographed exteriors",()=>{
 for(const owner of southeastPublic){
  const archive=new Survey("near"),detailed=new Survey("near");
  const a=owner.place(archive,"archive"),b=owner.place(detailed,"panorama");
  const x=ids(archive),y=ids(detailed);
  expect(a.archiveRoofMaxM).toBe(b.archiveRoofMaxM);
  expect(a.exactWallEdges).toBe(b.exactWallEdges);
  expect(x.every(id=>y.includes(id))).toBe(true);
  expect(y.length).toBeGreaterThan(x.length);
 }
 const detailed=new Survey("near");drawSoutheastPublic(detailed);
 const p=ids(detailed);
 expect(p.some(x=>x.startsWith("kondratovo.105890290.")&&x.includes("publicShopFront.glass"))).toBe(true);
 expect(p.some(x=>x.startsWith("kondratovo.1580492374.")&&/Entrance|Reveal|equipment|PanelAccess|Leaf|glazing/.test(x))).toBe(false);
 expect(p.some(x=>x.startsWith("kondratovo.6010424786.")&&x.endsWith("coffeePaint"))).toBe(true);
 expect(p.some(x=>x.startsWith("kondratovo.6010427066.")&&x.endsWith("creamRaisedLouver7"))).toBe(true);
});
it("keeps all material triangles finite, identified and progressively lighter under Near/Mid/Far",()=>{
 const tris:Record<LOD,number>={near:0,mid:0,far:0};
 for(const lod of ["near","mid","far"] as const){
  const s=new Survey(lod),f=drawSoutheastPublic(s);
  expect(f.southeastPublicOwnerCount).toBe(4);
  expect(f.southeastPublicArchiveParts).toBe(4);
  for(const mesh of s.model().meshes){
   const v=mesh.positions.length/3,n=mesh.indices.length;
   expect(n%3).toBe(0);
   expect([...mesh.positions].every(Number.isFinite)).toBe(true);
   expect([...mesh.indices].every(i=>i<v)).toBe(true);
   expect(mesh.surfaces?.reduce((a,p)=>a+p.indexCount,0)).toBe(n);
   tris[lod]+=n/3;
  }
 }
 expect(tris.near).toBeGreaterThan(tris.mid);
 expect(tris.mid).toBeGreaterThan(tris.far);
 expect(tris.far).toBeLessThan(450);
});
it("keeps the archived east corner closed and no longer hides the raised grocery caption with flashing",()=>{
 const s=new Survey("near");
 const target=southeastPublic.find(x=>x.id==="105890290")!;
 target.place(s);
 const src=Object.values(inputs).find(a=>a.default.id===target.id)!.default.parts[0]!;
 const ring=src.polys[0]!.rings[0]!,a=ring[3]!,b=ring[0]!;
 const l=Math.hypot(b[0]-a[0],b[1]-a[1]);
 const east=(b[0]-a[0])/l,north=(b[1]-a[1])/l;
 const gather=(needle:string)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).flatMap(p=>{
  if(!p.part.includes(".edge0.3.")||!p.part.includes(needle))return [];
  return Array.from(m.indices.slice(p.firstIndex,p.firstIndex+p.indexCount),i=>[m.positions[3*i]!,m.positions[3*i+1]!,m.positions[3*i+2]!] as const);
 }));
 const projection=([x,,z]:readonly[number,number,number])=>east*(x-a[0]/100)+north*(z-a[1]/100);
 const g=gather("publicShopFront.glass"),w=gather("paleClosedPanel");
 expect(g.length).toBeGreaterThan(0);
 expect(w.length).toBeGreaterThan(0);
 // Increasing U along this clockwise edge is toward the camera-left east
 // corner. All glazing must be farther west than the pale closed panel.
 expect(Math.max(...g.map(projection))).toBeLessThan(Math.min(...w.map(projection)));
 const flashing=gather(".rainEdge"),letters=gather(".groceryLetters.");
 expect(letters.length).toBeGreaterThan(45);
 expect(Math.max(...letters.map(v=>v[1]))).toBeLessThan(Math.min(...flashing.map(v=>v[1])));
});
