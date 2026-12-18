import {expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {buildNorthwestYardPlay,drawNorthwestPlayground,northwestPlaygroundCard,northwestPlaygrounds,playgroundIds,playgroundRing} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/northwest-playgrounds";
const polygonArea=(q:readonly (readonly number[])[])=>Math.abs(q.reduce((o,a,i)=>{const b=q[(i+1)%q.length]!;return o+a[0]!*b[1]!-b[0]!*a[1]!;},0))/2;
const inRing=(p:readonly number[],q:readonly (readonly number[])[])=>{let inside=false;for(let i=0,j=q.length-1;i<q.length;j=i++){const a=q[i]!,b=q[j]!;if((a[1]!>p[1]!)!==(b[1]!>p[1]!)&&p[0]!<(b[0]!-a[0]!)*(p[1]!-a[1]!)/(b[1]!-a[1]!)+a[0]!)inside=!inside;}return inside;};
it("uses complete unchanged concave archive rings; the observed dirt outside each source has no triangles crossing back into that ring",()=>{
 for(const id of playgroundIds){const r=northwestPlaygrounds[id],q=playgroundRing(id);const s=new Survey("near");drawNorthwestPlayground(s,id);const native=s.model().meshes;
  const vertices=new Set<string>(),areaByKind:Record<string,number>={archiveGround:0,observedApron:0},hash=(a:number,b:number)=>Math.fround(a).toFixed(4)+"/"+Math.fround(b).toFixed(4);
  for(const b of native)for(const p of b.surfaces??[]){const kind=p.part.split(".").at(-1)!;if(!(kind in areaByKind))continue;
    for(let i=p.firstIndex;i<p.firstIndex+p.indexCount;i+=3){const t=[0,1,2].map(j=>{const ix=b.indices[i+j]!*3;return[b.positions[ix]!,b.positions[ix+2]!];});
     const centre=[(t[0]![0]!+t[1]![0]!+t[2]![0]!)/3,(t[0]![1]!+t[1]![1]!+t[2]![1]!)/3];
     expect(inRing(centre,q)).toBe(kind==="archiveGround");areaByKind[kind]!+=polygonArea(t);
     if(kind==="archiveGround")for(const a of t)vertices.add(hash(a[0]!,a[1]!));
    }}
  expect(vertices).toEqual(new Set(q.map(v=>hash(v[0],v[1]))));expect(polygonArea(q)).toBeCloseTo(r.archivedAreaM2,3);
  expect(areaByKind.archiveGround).toBeCloseTo(r.archivedAreaM2,3);expect(areaByKind.observedApron).toBeCloseTo(r.apronAreaM2,3);
 }
});
it("keeps cottages / sand distinct from the rotary and seesaw, emits just one site per cell, and keeps each recognisable at every LOD",()=>{
 expect(buildNorthwestYardPlay("near","x-3-z0").meshes).toHaveLength(0);
 for(const id of playgroundIds){const r=northwestPlaygrounds[id],expected=id==="209585"?["playhouse","sandbox","slide"]:["carousel","seesaw","timberRack","slide"];
  const values=(["near","mid","far"] as const).map(lod=>{const g=buildNorthwestYardPlay(lod,r.placementCell);expect(g.facts?.publicPlaygrounds).toBe(1);
   const names=new Set<string>();let count=0;for(const m of g.meshes){count+=m.indices.length/3;for(const f of m.surfaces??[]){expect(f.part.startsWith("nw.play.s"+id+".")).toBe(true);names.add(f.part.split(".")[3]!);}
   for(let i=0;i<m.positions.length;i+=3){const x=m.positions[i]!,z=m.positions[i+2]!;expect(`x${Math.floor(x/96)}-z${Math.floor(z/96)}`).toBe(r.placementCell);}}
   for(const fixture of expected)expect(names.has(fixture)).toBe(true);expect(names.has("seesaw")).toBe(id==="209586");return count;});
  expect(values[0]!).toBeGreaterThan(values[1]!);expect(values[1]!).toBeGreaterThan(values[2]!);expect(values[0]!).toBeLessThan(4000);
  console.log("Public NW playground",id,"triangles",values);
 }
});
it("card is individually centred and does not claim a photo survey for the whole yard",async()=>{
 for(const id of playgroundIds){const k=northwestPlaygroundCard(id);const g=await k.build({lod:"near"});expect(g.facts?.sourcePlayground).toBe(id);expect(g.facts?.photoStations).toBeGreaterThanOrEqual(4);for(const b of g.meshes)for(const p of b.positions)expect(Math.abs(p)).toBeLessThan(22);}
});
