import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawShkolnayaInnerPassage as draw,shkolnayaInnerPassageBounds as bounds,shkolnayaInnerPassageEvidence as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-inner-passage";
import {drawShkolnayaObservedGround,shkolnayaObservedGroundBounds as allBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";
import {yablokovaHousingStrip} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-housing-strip";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-inner-passage/passage.generated.json";

describe("Shkolnaya inner pedestrian passage",()=>{
 it("ties three original footways to one original signed doorway",()=>{
  expect(e.paths.map(q=>q.id)).toEqual(["14616861","10509143","2137844"]);
  expect(e.paths.every(p=>p.source.layer==="road"&&p.sha256.length===64)).toBe(true);
  expect(e.entry.anchor).toEqual([905.45037,1144.08797]);
  expect(e.entry.id).toBe("3092193");
  expect(e.metrics.walkM2).toBeCloseTo(284.74,2);
  expect(e.metrics.maxProtectedOverlapM2).toBeLessThan(.0001);
  expect(e.observation).toHaveLength(2);
  expect(yablokovaHousingStrip[0].placeBase(new Survey("near"))?.sourceGroup).toBe(e.entry.group);
  const x=data.porch.origin,delta=Math.hypot(x[0]!-e.entry.anchor[0]!,x[1]!-e.entry.anchor[1]!);
  expect(delta).toBeLessThan(.11);
 });
 it("splits the real path across two game cells and only places the porch once",()=>{
  const keys=Object.keys(bounds) as (keyof typeof bounds)[];
  const r=keys.map(k=>{const s=new Survey("near"),ret=draw(s,k);
   const [w,z,e,n]=allBounds[k];
   for(const m of s.model().meshes)for(let i=0;i<m.positions.length;i+=3){
    expect(m.positions[i]!).toBeGreaterThanOrEqual(w!);expect(m.positions[i]!).toBeLessThanOrEqual(e!);
    expect(m.positions[i+2]!).toBeGreaterThanOrEqual(z!);expect(m.positions[i+2]!).toBeLessThanOrEqual(n!);
   }
   expect(drawShkolnayaObservedGround(new Survey("near"),k).passage).toEqual(ret);
   return ret;
  });
  expect(keys.sort()).toEqual(["x9-z11","x9-z12"]);
  expect(r.reduce((n,q)=>n+q.triangles,0)).toBe(45);
  expect(r.reduce((n,q)=>n+q.porches,0)).toBe(1);
  const near=new Survey("near"),mid=new Survey("mid"),far=new Survey("far");
  for(const s of [near,mid])expect(draw(s)).toEqual({triangles:45,porches:1});
  expect(draw(far)).toEqual({triangles:45,porches:0});
  const count=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
  expect(count(near)).toBeGreaterThan(count(mid));expect(count(near)).toBeLessThan(260);
  expect(count(mid)).toBeGreaterThan(count(far));
 });
});
