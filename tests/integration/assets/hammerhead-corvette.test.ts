import { expect, it } from "vitest";
import { hammerDefaults, hammerGallery, hammerConstruction } from "../../../asset-packs/star-wars/spacecraft/ships/hammerhead";
import { first, interval } from "./live-geometry";

it("retains the tall solid silhouette and recessed viewport while increasing the open engineering gaps",async()=>{
  const triangles:number[]=[];
  for(const lod of ["near","mid","far"]){
    const model=await hammerGallery.build({...hammerDefaults,lod});
    expect(first(model,[],2,0,11)).toBe("bridge");
    expect(first(model,[],2,0,.9)).toBe("bridge");
    expect(first(model,[],2,0,15)).toBeDefined();
    expect(first(model,[],2,0,-15)).toBeDefined();
    for(const sign of [-1,1]){
      const owner=sign<0?"port.jaw":"starboard.jaw";
      expect(first(model,[],2,sign*5.3,9)).toBe(owner+".structure");
      expect(interval(model,owner,[],1)[1]).toBeGreaterThan(17);
    }
    const apertures=new Set(model.meshes.flatMap(mesh=>mesh.surfaces?.map(x=>x.part)??[]).filter(p=>/^drive\.\d\.emitter$/.test(p)));
    expect(apertures.size).toBe(3);
    const sternSpan=interval(model,"stern.deck",[],0);
    expect(sternSpan[0]).toBeGreaterThan(-7.24);
    expect(sternSpan[1]).toBeLessThan(7.24);
    expect(interval(model,"stern.deck",[],1)[1]).toBeGreaterThan(10);
    expect(interval(model,"stern.keel",[],1)[0]).toBeLessThan(-12);
    // No filled plate connects the nacelles across the frontal void where
    // the real reference shows three visibly independent outer drums.
    expect(first(model,[],2,11.5,4.4)).toBeUndefined();
    expect(interval(model,"drive.2.emitter",[],2)[0]).toBeCloseTo(-56.1,3);
    triangles.push(model.meshes.reduce((n,m)=>n+m.indices.length/3,0));
  }
  expect(triangles[0]).toBeGreaterThan(triangles[1]??Infinity);
  expect(triangles[1]).toBeGreaterThan(triangles[2]??Infinity);
  expect(hammerConstruction(hammerDefaults).colliders).toHaveLength(7);
});

it("shares only two generated opaque paint atlases and keeps every vertex and owner when changing finish tier",async()=>{
  const params={...hammerDefaults,lod:"near"};
  const eco=await hammerGallery.buildInspection(params,"eco");
  const hd=await hammerGallery.buildInspection(params,"hd");
  const ultra=await hammerGallery.buildInspection(params,"ultra");
  const clean=await hammerGallery.buildInspection({...params,wear:0},"hd");
  expect(eco.meshes.every(m=>!m.surfaceMap)).toBe(true);
  expect(clean.meshes.every(m=>!m.surfaceMap)).toBe(true);
  const geometry=(m:(typeof eco)["meshes"][number])=>({
    part:m.part,positions:m.positions,normals:m.normals,indices:m.indices,surfaces:m.surfaces
  });
  expect(hd.meshes.map(geometry)).toEqual(eco.meshes.map(geometry));
  expect(ultra.meshes.map(geometry)).toEqual(eco.meshes.map(geometry));
  const counts=new Set(hd.meshes.flatMap(m=>m.surfaceMap?[m.surfaceMap.rgba]:[]));
  expect(counts.size).toBe(2);
  expect([...counts].map(pixel=>pixel.length)).toEqual([131072,131072]);
  for(const [i,m] of hd.meshes.entries()){
    if(!m.surfaceMap)continue;
    expect(m.surfaceMap.uv.length*3).toBe(m.positions.length*2);
    expect(m.surfaceMap.uv.every(x=>x>=0&&x<=1)).toBe(true);
    expect(m.surfaceMap.uv).toEqual(ultra.meshes[i]!.surfaceMap?.uv);
  }
});

it("retains the builder's configurable nondefault preset at both high and distant detail",async()=>{
  const preset=hammerGallery.presets[1]!;
  for(const lod of ["near","far"]){
    const request={...preset.values,jaw:1.22,bands:7,lod};
    const m=await hammerGallery.buildGeometry(request,{geometryQuality:"ultra"});
    expect(interval(m,"port.jaw",[],1)[1]).toBeGreaterThan(29);
    expect(m.meshes.every(draw=>draw.normals?.every(Number.isFinite))).toBe(true);
  }
});
