import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {northCentralDraftIds as ids,northCentralDraftByGroup as by,northCentralDraftCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/area-north-central-draft";
import {northCentralDraftLoads} from "../../asset-packs/real-cities/perm/kondratovo/chunks/north-central-draft-loaders";
import {fiveBRoofEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/north-central-draft/photo-five-b";
import {oneAStreetEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/north-central-draft/photo-one-a";
import {solveParkingCentre} from "../../asset-packs/real-cities/perm/kondratovo/construction/parking-observation";
import {entranceSurvey} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/north-central-draft/photo-seven";
import tile from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/archive-inventory.json";
describe("Kondratovo north-central draft owners",()=>{
 it("binds exactly one independent, loadable card per formerly unowned source group",async()=>{
   expect(ids.length).toBe(12);expect(new Set(northCentralDraftCards.map(c=>c.id)).size).toBe(12);
   for(const id of ids){const place=await northCentralDraftLoads[id]();expect(place).toBe(by[id].place);}
 });
 it("keeps every source footprint and archive height in registered global frame",()=>{
  for(const id of ids){const src=tile.buildings.find(b=>b.id===id)!;
   const d=new Survey("far");by[id].place(d,"archive");const m=d.model(),xyz=m.meshes.flatMap(m=>Array.from(m.positions));
   expect(xyz.every(Number.isFinite)).toBe(true);
   const coords=new Set<string>();for(let i=0;i<xyz.length;i+=3)coords.add([Math.round(xyz[i]!*100),Math.round(xyz[i+2]!*100)].join(","));
   for(const p of src.parts)for(const poly of p.polys)for(const ring of poly.rings)for(const pt of ring)expect(coords.has(pt.join(","))).toBe(true);
   const y=xyz.filter((_,i)=>i%3===1);expect(Math.max(...y)).toBeCloseTo(Math.max(...src.parts.map(p=>p.h??.013)),4);
  }
 });
 it("does not invent an archive height for 1A; independent roof bearings identify its exact source footprint",async()=>{
  const id="1580456504",b=by[id],raw=await b.card.build({heightMode:"archive",lod:"near"});expect(raw.facts?.footprintsOnly).toBe(1);expect(raw.facts?.maxHeightM).toBe(.013);
  const working=await b.card.build({heightMode:"panorama",lod:"near"});expect(working.facts?.estimatedRidgeM).toBe(9.12);expect(working.facts?.photoEstimated).toBe(1);expect(working.facts?.sourceHeights).toBe(0);expect(working.facts?.inferredHeights).toBe(1);
  const source=tile.buildings.find(o=>o.id===id)!.parts[0]!;expect(source.h).toBeNull();const ring=source.polys[0]!.rings[0]!;
  // No roof triangle may bridge the cutout in the six-edge archival outline. Its projected
  // area must equal the entire base footprint even in the middle/far silhouette.
  const footprintM2=Math.abs(ring.reduce((a,p,i)=>{const n=ring[(i+1)%ring.length]!;return a+p[0]!*n[1]!-p[1]!*n[0]!;},0))/20000;
  for(const lod of ["near","mid","far"] as const){const s=new Survey(lod);b.place(s,"panorama");const model=s.model();let roofM2=0;
   for(const mesh of model.meshes)for(const r of mesh.surfaces??[])if(r.part.startsWith("nc1a.roof."))for(let j=r.firstIndex;j<r.firstIndex+r.indexCount;j+=3){
    const [a,k,l]=[0,1,2].map(n=>mesh.indices[j+n]!*3) as [number,number,number],P=mesh.positions;
    roofM2+=Math.abs((P[k]!-P[a]!)*(P[l+2]!-P[a+2]!)-(P[k+2]!-P[a+2]!)*(P[l]!-P[a]!))/2;}
   expect(roofM2).toBeCloseTo(footprintM2,2);}
  for(const key of ["gable","hip","stack"] as const){
   const views=oneAStreetEvidence.map(v=>({view:v,px:v[key][0],py:v[key][1]}));const hit=solveParkingCentre(views);
   const ex=hit.position[0]*100,nz=hit.position[2]*100;let inside=false,edge=Infinity;
   for(let i=0;i<ring.length;i++){const a=ring[i]!,b=ring[(i+1)%ring.length]!,x=a[0]!,z=a[1]!,dx=b[0]!-x,dz=b[1]!-z;
    if((z>nz)!==(z+dz>nz)&&ex<x+dx*(nz-z)/dz)inside=!inside;
    const t=Math.max(0,Math.min(1,((ex-x)*dx+(nz-z)*dz)/(dx*dx+dz*dz)));edge=Math.min(edge,Math.hypot(ex-x-t*dx,nz-z-t*dz)/100);}
   expect(inside||edge<.35).toBe(true);expect(hit.angularSeparationDeg).toBeGreaterThan(40);
  }
  for(const lod of ["near","mid","far"] as const){const s=new Survey(lod);b.place(s,"panorama");const m=s.model();expect(m.meshes.some(b=>b.surfaces?.some(r=>r.part==="nc1a.chimney.cap"))).toBe(true);}
 });
 it("maps the two independent low green street roofs, not the tall building behind them",async()=>{
   for(const [id,prefix,ridge] of [["3904506790","nc390s",3.38],["4178825723","nc417s",3.31]] as const){
    for(const lod of ["near","mid","far"]){const owner=by[id],w=await owner.card.build({lod,heightMode:"panorama"}),raw=await owner.card.build({lod,heightMode:"archive"});
     expect(w.facts?.reviewedStreetCameras).toBe(2);expect(w.facts?.estimatedRidgeM).toBe(ridge);expect(raw.facts?.maxHeightM).toBe(3);
     const parts=w.meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);expect(parts).toContain(prefix+".sheet.front");
     expect(parts.includes(prefix+".seam.front.3")).toBe(lod==="near");expect(raw.meshes.some(m=>m.surfaces?.some(r=>r.part.startsWith(prefix)))).toBe(false);}
   }
 });
 it("does not flatten the photographed 5B wings or extend guessed bays/access around the envelope",async()=>{
   const id="57228724",src=tile.buildings.find(o=>o.id===id)!;expect(src.parts.map(p=>p.h)).toEqual([6,3,3]);
   const hip=solveParkingCentre(fiveBRoofEvidence.map(v=>({view:v,px:v.hip[0],py:v.hip[1]})));expect(hip.position[0]).toBeCloseTo(133.96,1);expect(hip.position[2]).toBeCloseTo(167.68,1);
   for(const lod of ["near","mid","far"]){const owner=by[id],w=await owner.card.build({lod,heightMode:"panorama"}),raw=await owner.card.build({lod,heightMode:"archive"});
    expect(raw.facts?.maxHeightM).toBe(6);expect(w.facts?.westWingEstimateM).toBe(7.85);expect(w.facts?.eastHipEstimateM).toBe(11.7);
    const parts=w.meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);expect(parts.filter(p=>p.startsWith("nc5b.east.hip.")).length).toBe(9);
    expect(parts.some(p=>p.includes("door")||p.includes("entrance"))).toBe(false);expect(parts.includes("nc5b.west.face.glass.upper.7")).toBe(true);}
 });
 it("keeps the photographed 7A/1 exterior separate from the main church and archive",async()=>{
   const owner=by["772956005"],src=tile.buildings.find(o=>o.id==="772956005")!,ring=src.parts[0]!.polys[0]!.rings[0]!;
   const footprintM2=Math.abs(ring.reduce((a,p,i)=>{const n=ring[(i+1)%ring.length]!;return a+p[0]!*n[1]!-p[1]!*n[0]!;},0))/20000;
   for(const lod of ["near","mid","far"] as const){
    const raw=await owner.card.build({lod,heightMode:"archive"}),working=await owner.card.build({lod,heightMode:"panorama"});
    expect(raw.facts?.maxHeightM).toBe(6);expect(working.facts?.estimatedRoofTipM).toBe(12.05);
    const s=new Survey(lod);owner.place(s,"panorama");const model=s.model();let roofArea=0;
    for(const mesh of model.meshes)for(const r of mesh.surfaces??[])if(r.part.startsWith("nc7a1.roof."))for(let j=r.firstIndex;j<r.firstIndex+r.indexCount;j+=3){const [a,b,c]=[0,1,2].map(n=>mesh.indices[j+n]!*3) as [number,number,number],P=mesh.positions;
     roofArea+=Math.abs((P[b]!-P[a]!)*(P[c+2]!-P[a+2]!)-(P[b+2]!-P[a+2]!)*(P[c]!-P[a]!))/2;}
    const parts=working.meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);expect(roofArea).toBeCloseTo(footprintM2,2);
    expect(parts.includes("nc7a1.stack.cap")).toBe(true);expect(parts.some(v=>v.includes("entrance")||v.includes("door")||v.startsWith("nc7a."))).toBe(false);
    expect(raw.meshes.some(m=>m.surfaces?.some(r=>r.part.startsWith("nc7a1.")))).toBe(false);
   }
 });
 it("retains four mapped residential doorway stations and eight visible loggias across LODs",async()=>{
   for(const lod of ["near","mid","far"]){const m=await by["105870552"].card.build({lod});const parts=m.meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);
    expect(m.facts?.roundedLoggiaStacks).toBe(8);expect(m.facts?.observedStoreys).toBe(5);
    expect(m.facts?.sourceDoorAnchors).toBe(4);
    for(const [id] of entranceSurvey){expect(parts.some(s=>s==="nc7.door."+id)).toBe(true);expect(parts.some(s=>s==="nc7.porch."+id+".outer.rail.1.0")).toBe(true);} expect(m.facts?.publicEntryPorches).toBe(4);
    for(let i=0;i<8;i++)expect(parts.some(s=>s.startsWith("nc7.bay."+i+"."))).toBe(true);
   }
 });
 it("keeps the working roof profiles separate from raw archive mode",async()=>{
   for(const id of ["105867818","1962756978"] as const){
    const working=await by[id].card.build({lod:"mid",heightMode:"panorama"}),raw=await by[id].card.build({lod:"mid",heightMode:"archive"});
    expect(working.meshes.some(m=>m.surfaces?.some(r=>r.part.includes("nc7a.")||r.part.includes("nc2.")))).toBe(true);
    expect(raw.meshes.some(m=>m.surfaces?.some(r=>r.part.includes("nc7a.")||r.part.includes("nc2.")))).toBe(false);
   }
 });
 it("keeps the six-metre church baseline while the visible upper masses are explicitly estimates",async()=>{
  for(const lod of ["near","mid","far"]){const owner=by["105867818"],raw=await owner.card.build({lod,heightMode:"archive"}),working=await owner.card.build({lod,heightMode:"panorama"});
   const maxY=(m:typeof raw)=>Math.max(...m.meshes.flatMap(q=>Array.from(q.positions).filter((_,i)=>i%3===1)));
   expect(maxY(raw)).toBeCloseTo(6,5);expect(working.facts?.estimatedRoofTipM).toBeCloseTo(22.72,2);
   expect(working.facts?.reviewedStreetCameras).toBe(6);expect(maxY(working)).toBeCloseTo(22.72,2);
   expect(working.facts?.northBelfryOpenArches).toBe(3);expect(working.facts?.observedUpperLanterns).toBe(2);
   const p=working.meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);for(let n=0;n<3;n++)expect(p.includes("nc7a.arc.north."+n+".soffit")).toBe(true);
      const mids=working.meshes.flatMap(m=>(m.surfaces??[]).filter(r=>r.part==="nc7a.small.roof.band.1").map(r=>{let low=Infinity;for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++)low=Math.min(low,m.positions[m.indices[i]!*3+1]!);return low;}));expect(Math.min(...mids)).toBeCloseTo(6,4);
   const metal=working.meshes.find(m=>m.material==="real-cities:gildedCopper");expect(metal?.stock).toBe("metal");expect(metal?.metallic).toBeGreaterThan(.7);
   expect(raw.meshes.some(m=>m.material==="real-cities:gildedCopper")).toBe(false);
  }
 });
});