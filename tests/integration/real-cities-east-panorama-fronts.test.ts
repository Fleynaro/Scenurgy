
import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {baseFacadeStyle} from "../../asset-packs/real-cities/perm/kondratovo/construction/base-facade";
import {paintObservedStreetFront} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/panorama-fronts";
import {owner as residential} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/g4556209861";
import {owner as commercial} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/g4595906213";
const wall={id:"testEastFront",a:[0,0] as const,b:[29.14,0] as const,outward:[0,-1] as const,bottom:0,top:42};
const owned=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));
const shots=(a:typeof residential)=>{const s=new Survey("near");const f=a.place(s);return [s,f] as const;};

describe("panorama-supported east Kondratovo frontages",()=>{
 it("keeps all veneer geometry inside the original wall plane and elevations",()=>{
  const s=new Survey("near");
  const count=paintObservedStreetFront(s,"4556209861","4555972141",0,0,6,wall,baseFacadeStyle("4556209861",42));
  expect(count?.windowCount).toBeGreaterThan(150);
  for(const m of s.model().meshes){
   for(let i=0;i<m.positions.length;i+=3){
    expect(m.positions[i]).toBeGreaterThanOrEqual(-1e-5);
    expect(m.positions[i]).toBeLessThanOrEqual(29.141);
    expect(m.positions[i+1]).toBeGreaterThanOrEqual(0);
    expect(m.positions[i+1]).toBeLessThanOrEqual(42);
    expect(m.positions[i+2]).toBeGreaterThanOrEqual(-1e-5);
   }
  }
  expect(paintObservedStreetFront(new Survey("far"),"4556209861","4555972141",0,0,6,wall,baseFacadeStyle("4556209861",42))).toBeUndefined();
  expect(paintObservedStreetFront(new Survey("near"),"4556209861","4555972141",0,0,7,wall,baseFacadeStyle("4556209861",42))).toBeUndefined();
 });
 it("shows continuous mullioned loggias and the photographed shop entry without editing archive entrances",()=>{
  const [a,ap]=shots(residential), [b,bp]=shots(commercial);
  expect(ap.sourceEntranceCount).toBe(3);
  expect(ap.modeledEntrances).toBe(3);
  expect(bp.sourceEntranceCount).toBe(2);
  expect(bp.modeledEntrances).toBe(2);
  expect(ap.maxHeightM).toBe(42);
  expect(bp.maxHeightM).toBe(52);
  expect(owned(a).some(x=>x.endsWith(".loggiaPane"))).toBe(true);
  expect(owned(a).some(x=>x.endsWith(".olivePier"))).toBe(true);
  expect(owned(b).some(x=>x.endsWith(".streetShopDoorPane"))).toBe(true);
  expect(owned(b).some(x=>x.endsWith(".retailFascia"))).toBe(true);
  expect(owned(b).some(x=>x.endsWith(".retailWordmarkBlank"))).toBe(true);
 });
 it("does not paint inspected-only and reduces shutters and mullions at mid range",()=>{
  const near=new Survey("near"),mid=new Survey("mid"),far=new Survey("far"), archive=new Survey("near");
  residential.place(near);residential.place(mid);residential.place(far);residential.place(archive,"archive");
  const size=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
  expect(size(near)).toBeGreaterThan(size(mid));
  expect(size(mid)).toBeGreaterThan(size(far));
  expect(owned(far).some(x=>x.endsWith(".loggiaPane"))).toBe(false);
  expect(owned(archive).some(x=>x.includes(".loggia"))).toBe(false);
 });
});
