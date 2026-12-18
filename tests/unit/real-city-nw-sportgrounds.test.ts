import {drawNorthwestSportFrontage} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/northwest-sportgrounds/frontage";
import {it,expect} from "vitest";
import {groundRing,buildNorthwestSportgrounds,sportgroundCell,northwestSportgroundDraw,northwestSportgroundEvidence as e,type SportId} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/northwest-sportgrounds";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
const ids=Object.keys(e.rings) as SportId[];
const area=(q:readonly (readonly[number,number])[])=>Math.abs(q.reduce((sum,p,i)=>{const a=q[(i+1)%q.length]!;return sum+p[0]*a[1]-p[1]*a[0];},0))*.5;
it("keeps all three separate archive quads in their sole physical game cell instead of filling the 13,275 mВІ land-use zone",()=>{
 expect(ids.sort()).toEqual(["464340","477258","477260"]);const sum=ids.reduce((n,id)=>n+area(groundRing(id)),0);expect(sum).toBeGreaterThan(1218);expect(sum).toBeLessThan(1228);
 for(const id of ids){const s=new Survey("near");northwestSportgroundDraw[id](s);let count=0;const actual=new Set<string>();
  for(const m of s.model().meshes)for(const r of m.surfaces??[]){if(r.part!=="nw.sports."+id+".sourceGround")continue;count+=r.indexCount/3;for(const pos of m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)){actual.add(m.positions[3*pos]!.toFixed(3)+":"+m.positions[3*pos+2]!.toFixed(3));}}
  expect(count).toBe(2);expect(actual).toEqual(new Set(groundRing(id).map(v=>Math.fround(v[0]).toFixed(3)+":"+Math.fround(v[1]).toFixed(3))));}
 expect(e.stations).toHaveLength(4);expect(buildNorthwestSportgrounds("near","x-3-z1").meshes).toHaveLength(0);
});
it("draws open ball-stops, a real hoop and distinct equipment, without substituting a bright plane or inventing far game markings",()=>{
 const counts= [ "near","mid","far" ].map(lod=>{const m=buildNorthwestSportgrounds(lod as "near"|"mid"|"far",sportgroundCell);let triangles=0;const parts=new Set<string>();
  for(const b of m.meshes){triangles+=b.indices.length/3;for(let i=0;i<b.positions.length;i+=3){expect(Math.floor(b.positions[i]!/96)).toBe(-2);expect(Math.floor(b.positions[i+2]!/96)).toBe(1);expect(Number.isFinite(b.positions[i+1]!)).toBe(true);}for(const a of b.surfaces??[])parts.add(a.part);}
  expect([...parts].filter(p=>p.endsWith(".sourceGround"))).toHaveLength(3);expect(parts.has("nw.sports.477258.basketBack")).toBe(true);expect([...parts].filter(p=>p.includes(".exercise")).length).toBeGreaterThan(10);
  expect([...parts].filter(p=>p.includes(".meshH")).length).toBe(lod==="far"?0:4);expect(m.meshes.some(b=>b.material==="real-cities:northwestOutdoorCourtRubber"&&b.stock==="asphalt")).toBe(true);return triangles;});
 console.log("NW native 3 sportgrounds near/mid/far triangles",counts);
 expect(counts[0]!).toBeGreaterThan(counts[1]!);expect(counts[1]!).toBeGreaterThan(counts[2]!);expect(counts[0]!).toBeLessThan(7800);
});
it("keeps local inspector cards distinct, centred, native and free of the other two grounds",async()=>{
 const {northwestSportgroundCard}=await import("../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/northwest-sportgrounds");
 for(const id of ids){const card=northwestSportgroundCard(id);const m=await card.build({lod:"near"});expect(card.id).toBe("perm-kondratovo-sportground-"+id);
  expect(m.facts?.sourceSportground).toBe(id);for(const q of m.meshes)for(const r of q.surfaces??[])expect(r.part.startsWith("nw.sports."+id+".")).toBe(true);
  for(const q of m.meshes)for(const x of q.positions)expect(Math.abs(x)).toBeLessThan(29);}
});

it("keeps the public roadside footpath, planted strip and cream front fence on one side of the original 3495268 curve",()=>{
 const a=new Survey("near");drawNorthwestSportFrontage(a,"x-3-z1");expect(a.model().meshes).toHaveLength(0);const stats=[];
 for(const l of ["near","mid","far"] as const){const s=new Survey(l);drawNorthwestSportFrontage(s);
  const m=s.model().meshes,ids=m.flatMap(q=>q.surfaces??[]).map(r=>r.part);expect(ids.some(v=>v.includes("walk"))).toBe(true);
  expect(ids.some(v=>v.includes("lawn"))).toBe(true);expect(ids.filter(v=>/\.frame\d+$/.test(v))).toHaveLength(23);
  for(const b of m)for(let i=0;i<b.positions.length;i+=3){expect(Math.floor(b.positions[i]!/96)).toBe(-2);expect(Math.floor(b.positions[i+2]!/96)).toBe(1);}
  stats.push(m.reduce((n,r)=>n+r.indices.length/3,0));}
 expect(stats[0]!).toBeGreaterThan(stats[1]!);expect(stats[1]!).toBeGreaterThan(stats[2]!);expect(stats[0]!).toBeLessThan(4000);
});
