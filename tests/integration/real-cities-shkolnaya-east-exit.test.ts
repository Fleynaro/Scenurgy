import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawShkolnayaEastExit as draw,shkolnayaEastExitBounds as bounds,shkolnayaEastExitEvidence as e,shkolnayaSideServiceCard as card} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-east-exit";
import {drawShkolnayaObservedGround,shkolnayaObservedGroundBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-east-exit/east-exit.generated.json";

describe("the east end of the Shkolnaya pedestrian passage",()=>{
 it("continues the source path and two genuine branches, without overlay or a guessed road",()=>{
  expect(e.paths.map(p=>p.id)).toEqual(["14616861","2137828","6357360"]);
  expect(e.metrics.walkM2).toBeCloseTo(93.398,2);
  expect(e.metrics.apronM2).toBeCloseTo(9.118,2);
  expect(e.metrics.maxProtectedOverlapM2).toBeLessThan(.001);
  expect(e.observation).toHaveLength(2);
  expect(e.structure.visibleFaces).toEqual([1,2]);
  expect(Object.keys(bounds)).toEqual(["x9-z11"]);
  const s=new Survey("near"),ret=draw(s,"x9-z11");
  expect(ret).toEqual({triangles:21,paintedFaces:2,serviceOwners:1});
  expect(drawShkolnayaObservedGround(new Survey("near"),"x9-z11").eastExit).toEqual(ret);
  expect(draw(s,"x10-z11")).toEqual({triangles:0,paintedFaces:0,serviceOwners:0});
  const [w,z,east,n]=shkolnayaObservedGroundBounds["x9-z11"];
  for(const m of s.model().meshes)for(let i=0;i<m.positions.length;i+=3){
   expect(m.positions[i]!).toBeGreaterThanOrEqual(w!);expect(m.positions[i]!).toBeLessThanOrEqual(east!);
   expect(m.positions[i+2]!).toBeGreaterThanOrEqual(z!);expect(m.positions[i+2]!).toBeLessThanOrEqual(n!);
  }
  expect(source.service.ring).toHaveLength(4);expect(source.service.top).toBe(3);
 });
 it("keeps the fixed 3m utility exterior and concentrates panels in Near",async()=>{
  const models=await Promise.all([card.build({lod:"near"}),card.build({lod:"mid"}),card.build({lod:"far"})]);
  const box=(model:typeof models[number])=>{
   const p=model.meshes.flatMap(m=>Array.from(m.positions));
   return [0,1,2].flatMap(k=>{const values=p.filter((_,i)=>i%3===k);return [Math.min(...values),Math.max(...values)];});
  };
  expect(box(models[0]!)).toEqual(box(models[2]!));expect(box(models[1]!)).toEqual(box(models[2]!));
  expect(box(models[0]!).slice(2,4)).toEqual([0,3]);
  const counts=models.map(model=>model.meshes.reduce((n,m)=>n+m.indices.length/3,0));
  expect(counts[0]!).toBeGreaterThan(counts[1]!);expect(counts[1]!).toBeGreaterThan(counts[2]!);
  expect(counts[0]!).toBeLessThan(80);expect(counts[2]).toBe(10);
 });
});
