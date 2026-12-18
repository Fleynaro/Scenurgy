import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {southCentralDraftIds,southCentralDraftLoads} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central";
import {owner as no2} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/g1580484734";
import {owner as no8} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/g57227805";
import {owner as blocked} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/g1580486064";
import archive from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
import audit from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/inventory.json";
const known=new Set(["105867342","105869731","105880519","105881347","105883540","105887807","105902963","1580484764","1580484964","1580485474","1580487354","1580487994","1580620244","1592679997","57228051","6457132832"]);
function extent(a:readonly number[]) {return [Math.min(...a),Math.max(...a)];}
describe("Kondratovo | geographic source tile 15/21490/9903 | SC draft owners",()=>{
 it("selects 52 original groups without superseding 16 existing builders",()=>{
   expect(southCentralDraftIds).toHaveLength(52);expect(new Set(southCentralDraftIds).size).toBe(52);
   expect(audit.reduce((a,x)=>a+x.sourcePartCount,0)).toBe(67);
   expect(southCentralDraftIds.some(x=>known.has(x))).toBe(false);expect(Object.keys(southCentralDraftLoads).sort()).toEqual(audit.map(x=>x.id).sort());
 });
 it("keeps all 67 source footprints, exact roof heights, valid meshes and holes in archive mode",async()=>{
  for(const id of southCentralDraftIds){
   const record=archive.buildings.find(g=>g.id===id)!;const place=await southCentralDraftLoads[id]!();const s=new Survey("far");place(s,"archive");
   const mm=s.model().meshes;const positions=mm.flatMap(m=>Array.from(m.positions));
   expect(positions.length).toBeGreaterThan(0);expect(positions.every(Number.isFinite)).toBe(true);
   const p=record.parts.flatMap(p=>p.polys.flatMap(x=>x.rings.flat()));const x=extent(p.map(p=>p[0]!/100));const z=extent(p.map(p=>p[1]!/100));
   for(const [ax,b] of [[0,x],[2,z]] as const){const raw=extent(positions.filter((_,k)=>k%3===ax));expect(raw[0]).toBeCloseTo(b[0]!,3);expect(raw[1]).toBeCloseTo(b[1]!,3);}
   expect(Math.max(...positions.filter((_,k)=>k%3===1))).toBeCloseTo(Math.max(...record.parts.map(x=>x.h??0)),4);
   const expectedRoof=record.parts.reduce((n,p)=>n+p.polys.reduce((n,s)=>n+s.roof.length,0),0),drawnRoof=mm.flatMap(m=>m.surfaces??[]).filter(r=>r.part.endsWith(".roof")).reduce((n,r)=>n+r.indexCount,0);
   expect(drawnRoof).toBe(expectedRoof);
  }
 });
 it("keeps photographed masonry scoped to its two signed bearings; inferred roofs never transfer to a blocked neighbour",()=>{
  expect(no2.config.stationIds).toHaveLength(2);expect(audit.find(x=>x.id===no2.config.group.id)?.streetViews.every(x=>x.firstSource===no2.config.group.id)).toBe(true);
  expect(no2.config.parts.some(p=>p.profile==="gable"&&p.wall==="russet")).toBe(true);
  expect(blocked.config.parts.some(p=>p.profile==="gable"&&p.wall==="russet")).toBe(false);
  expect(audit.find(x=>x.id===blocked.config.group.id)?.coverage).toBe("massing-draft");
 });
 it("materializes an archive-linked residential entrance on the residential part only; drops fine windows and sills on distance LODs",()=>{
   expect(no8.config.doors).toHaveLength(1);const inc=no8.config.doors[0]!;expect(no8.config.parts.find(p=>p.id===inc.part)?.use).toBe("residential");
   const results=(["near","mid","far"] as const).map(lod=>{const s=new Survey(lod);no8.place(s,"panorama");return s.model().meshes;});
   const counts=results.map(mm=>mm.reduce((a,m)=>a+m.indices.length,0));expect(counts[0]).toBeGreaterThan(counts[1]!);expect(counts[1]).toBeGreaterThan(counts[2]!);
   expect(results[0]!.some(m=>m.surfaces?.some(r=>r.part.endsWith(".entry"+inc.source)))).toBe(true);
 });

 it("keeps the photo-fitted stepped roof and dormer out of the archived six-metre shell; upper crown stays within its source wing",()=>{
   const range=(mode:"panorama"|"archive")=>{const s=new Survey("near");no2.place(s,mode);return s.model().meshes;};
   const a=range("archive"),b=range("panorama");const max=(mm:typeof a)=>Math.max(...mm.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1)));
   expect(max(a)).toBe(6);expect(max(b)).toBeCloseTo(11.225,2);
   expect(a.some(m=>m.surfaces?.some(r=>r.part.includes(".crown")))).toBe(false);
   expect(b.some(m=>m.surfaces?.some(r=>r.part.includes(".dormerLight")))).toBe(true);
   const main=no2.config.group.parts.find(p=>p.id==="1580487634")!.polys[0]!.rings[0]!;
   const inside=(x:number,z:number)=>{let hit=false;for(let i=0,j=main.length-1;i<main.length;j=i++){const a=main[i]!,b=main[j]!;if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;};
   for(const m of b)for(const r of m.surfaces??[])if(r.part.includes(".crown"))for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++){const v=m.indices[i]!*3;expect(inside(m.positions[v]!*100,m.positions[v+2]!*100)).toBe(true);}
 });});
