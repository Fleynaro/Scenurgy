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
   const names=new Set<string>();let count=0,plants=0;for(const m of g.meshes){for(const f of m.surfaces??[]){if(f.part.includes(".plants."))plants+=f.indexCount/3;else count+=f.indexCount/3;expect(f.part.startsWith("nw.play.s"+id+".")).toBe(true);names.add(f.part.split(".")[3]!);}
   for(let i=0;i<m.positions.length;i+=3){const x=m.positions[i]!,z=m.positions[i+2]!;expect(`x${Math.floor(x/96)}-z${Math.floor(z/96)}`).toBe(r.placementCell);}}
   expect(plants).toBeGreaterThan(0);expect(count+plants).toBeLessThan(8000);for(const fixture of expected)expect(names.has(fixture)).toBe(true);expect(names.has("seesaw")).toBe(id==="209586");return count;});
  expect(values[0]!).toBeGreaterThan(values[1]!);expect(values[1]!).toBeGreaterThan(values[2]!);expect(values[0]!).toBeLessThan(4000);
  console.log("Public NW playground",id,"triangles",values);
 }
});
it("card is individually centred and does not claim a photo survey for the whole yard",async()=>{
 for(const id of playgroundIds){const k=northwestPlaygroundCard(id);const g=await k.build({lod:"near"});expect(g.facts?.sourcePlayground).toBe(id);expect(g.facts?.photoStations).toBeGreaterThanOrEqual(4);for(const b of g.meshes)for(const p of b.positions)expect(Math.abs(p)).toBeLessThan(22);}
});
import {publicYardBands} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/northwest-playgrounds/planting";
import oneTile from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/archive-inventory.json";
it("plants the two different public views on their actual three source lawns, not in the drive or the children's equipment",()=>{
 expect(new Set(publicYardBands.map(v=>v.lawn))).toEqual(new Set(["2515240","4708165","3689233"]));const roads=oneTile.streets.filter(s=>s.kind==="road").flatMap(s=>s.lines??[]);
 const seg=(x:number,z:number,a:number[],b:number[])=>{const ax=a[0]!/100,az=a[1]!/100,dx=b[0]!/100-ax,dz=b[1]!/100-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/Math.max(.0000001,dx*dx+dz*dz)));return Math.hypot(x-ax-t*dx,z-az-t*dz);};
 for(const band of publicYardBands){const turf=oneTile.streets.find(s=>s.id===band.lawn);expect(turf?.kind).toBe("green");
  const rr=turf!.polys!.map(p=>p.rings[0]!.map(a=>[a[0]!*.01,a[1]!*.01]));const field=playgroundRing(band.site);
  for(const [x,z]of band.knots){expect(rr.some(r=>inRing([x,z],r))).toBe(true);expect(inRing([x,z],field)).toBe(false);let d=Infinity;
   for(const l of roads)for(let i=1;i<l.length;i++)d=Math.min(d,seg(x,z,l[i-1]!,l[i]!));expect(d).toBeGreaterThan(3.0);}
 }
});
import {playgroundLeafInk} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/northwest-playgrounds/leaf-coverage";
import {GallerySurfaceMapBudget} from "../../packages/asset-sdk/gallery-surface-map";
it("reuses one small cutout leaf stock with genuine air gaps near the street; Far carries neither map nor UV payload",()=>{
 const a=playgroundLeafInk(),ink=a.filter((v,i)=>i%4===3&&v>109).length/(128*128);expect(ink).toBeGreaterThan(.30);expect(ink).toBeLessThan(.82);
 const budget=new GallerySurfaceMapBudget(),backings=new Set<ArrayBufferLike>();
 for(const lod of ["near","mid","far"] as const)for(const id of playgroundIds){const m=buildNorthwestYardPlay(lod,northwestPlaygrounds[id].placementCell),fol=m.meshes.filter(q=>q.stock==="broadleaf");expect(fol.length).toBeGreaterThan(0);
  for(const q of fol)if(lod==="far")expect(q.surfaceMap).toBeUndefined();else{expect(q.surfaceMap?.alphaCutoff).toBe(.43);expect(q.surfaceMap?.rgba).toBe(a);backings.add(q.surfaceMap!.rgba.buffer);expect(()=>budget.bytes(q.surfaceMap,q.positions.length/3)).not.toThrow();}
 }
 expect(backings.size).toBe(1);expect(a.byteLength).toBe(65536);
});
