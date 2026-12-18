import {describe,expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {centralShopByGroup,centralShopCards,centralShopSourceIds,drawCentralShops}
 from "../../asset-packs/real-cities/perm/kondratovo/chunks/area-central-public-shops";
import hip from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/shop-five-one-hip.json";
import orange from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/shop-five-a-grocer.json";
import green from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/shop-three-a-green.json";
import grey from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/shop-low-grey-kiosk.json";
import corner from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/shop-brown-corner-kiosk.json";
type Mode="panorama"|"archive";
const build=(id:string,lod:LOD,mode:Mode="panorama")=>centralShopByGroup[id]!.card.build({lod,heightMode:mode});
const parts=(a:ReturnType<Survey["model"]>)=>a.meshes.flatMap(m=>(m.surfaces??[]).map(s=>s.part));
const geometry=(a:ReturnType<Survey["model"]>,k:string)=>a.meshes.flatMap(m=>(m.surfaces??[]).filter(x=>x.part.endsWith(k))
 .flatMap(q=>Array.from({length:q.indexCount},(_,i)=>{const n=m.indices[q.firstIndex+i]!*3;
  return [m.positions[n]!,m.positions[n+1]!,m.positions[n+2]!] as const;})));
function area(v:ReturnType<typeof geometry>){
 let n=0;for(let i=0;i<v.length;i+=3){
  const a=v[i]!,b=v[i+1]!,c=v[i+2]!;
  n+=Math.abs((b[0]-a[0])*(c[2]-a[2])-(c[0]-a[0])*(b[2]-a[2]))/2;
 }return n;
}
describe("central retail owners",()=>{
 it("registers eight stable groups, no guessed numbers, and one catalogue name per shop",()=>{
  expect(centralShopSourceIds).toHaveLength(8);
  expect(new Set(centralShopCards.map(c=>c.name)).size).toBe(8);
  expect(centralShopCards.every(c=>c.category.endsWith("Магазины"))).toBe(true);
  expect(grey.number).toBe("без номера");expect(corner.number).toBe("без номера");
  expect(centralShopCards.map(c=>c.build({lod:"far"}).facts?.sourceGroup)).toEqual(centralShopSourceIds);
  expect(centralShopByGroup["4164973759"]).toBeUndefined();
 });
 it("keeps both exact hip roof footprints while allowing the panorama peak",()=>{
  for(const [shape,peak] of [[hip,8.08],[orange,7.24]] as const){
   for(const lod of ["near","mid","far"] as const){
    const key="kondratovo."+shape.group+"."+shape.group+".roof";
    const a=geometry(build(shape.group,lod,"archive"),key),model=build(shape.group,lod),f=geometry(model,key);
    expect(a.every(p=>p[1]===3)).toBe(true);
    expect(Math.max(...f.map(p=>p[1]))).toBeCloseTo(peak,4);
    expect(area(f)).toBeCloseTo(area(a),3);
    expect(parts(model).some(p=>p.endsWith(".shortGable"))).toBe(false);
   }
  }
 });
 it("keeps physical ribbon strips and thin supports without a hovering post",()=>{
   const m=build(hip.group,"near"),p=parts(m);
   expect(p.some(x=>x.includes(".thinGreenDrip"))).toBe(true);
   const pil=geometry(m,".publicHood.post.0.0"),hood=geometry(m,".publicHood.skin");
   expect(hood.length).toBeGreaterThan(18);
   expect(Math.max(...hood.map(p=>p[1]))).toBeGreaterThan(2.98);
   expect(Math.max(...hood.map(p=>p[1]))).toBeLessThan(3.13);
   expect(pil.length).toBeGreaterThan(0);
   expect(Math.min(...pil.map(p=>p[1]))).toBe(0);
   expect(Math.max(...pil.map(p=>p[1]))).toBeGreaterThan(2.51);
   expect(parts(build(orange.group,"near")).some(x=>x.includes(".orangeEaveStrip"))).toBe(true);
   expect(parts(build(green.group,"near")).some(x=>x.includes(".greenBandDisplay"))).toBe(true);
 });
 it("matches the teal roof and uneven street sashes without adding another source body",()=>{
   const owner="kondratovo."+hip.group+"."+hip.group;
   for(const lod of ["near","mid","far"] as const){
     const m=build(hip.group,lod),a=build(hip.group,lod,"archive"),s=parts(m);
     expect(m.facts).toMatchObject({sourceVolumes:1,sourceDoorAnchors:0,anchoredDoors:0});
     expect(m.meshes.some(b=>b.part==="realcity.weatheredTealRoof"&&b.stock==="metal")).toBe(true);
     expect(geometry(m,owner+".base")).toEqual(geometry(a,owner+".base"));
     expect(s.filter(x=>x.startsWith(owner+".wall.0.6.")&&x.includes(".observedStreetSash.")&&x.endsWith(".casing")))
       .toHaveLength(9);
     expect(s.filter(x=>x.includes(".observedSideSash.")&&x.endsWith(".casing"))).toHaveLength(3);
     const seams=geometry(m,owner+".standingSeam");
     expect(seams.length>0).toBe(lod!=="far");
     expect(geometry(a,owner+".standingSeam")).toHaveLength(0);
     expect(geometry(a,".publicHood.skin")).toHaveLength(0);
     expect(geometry(a,".entryCanopyUpright.14.95").length).toBeGreaterThan(0);
   }
 });
 it("gives 5A separate façades instead of projecting the 5/1 photograph through its occluder",()=>{
   const owner="kondratovo."+orange.group+"."+orange.group;
   for(const lod of ["near","mid","far"] as const){
     const m=build(orange.group,lod),a=build(orange.group,lod,"archive"),s=parts(m);
     expect(m.facts).toMatchObject({sourceVolumes:1,sourceDoorAnchors:0,anchoredDoors:0});
     expect(m.meshes.some(b=>b.part==="realcity.weatheredAnthraciteRoof"&&b.stock==="metal")).toBe(true);
     expect(geometry(m,owner+".base")).toEqual(geometry(a,owner+".base"));
     expect(s.filter(x=>x.startsWith(owner+".wall.0.3.")&&x.includes(".observedEastWhitePane.")&&x.endsWith(".casing")))
       .toHaveLength(3);
     expect(s.filter(x=>x.startsWith(owner+".wall.0.2.")&&x.includes(".observedNorthSmallSash.")&&x.endsWith(".casing")))
       .toHaveLength(2);
     expect(geometry(m,".westOpaqueGreenField")).toHaveLength(6);
     expect(s.some(x=>x.includes(".glazedBank.")||x.includes(".entry."))).toBe(false);
     expect(s.some(x=>x.includes(".northSilverHood.roof"))).toBe(true);
     for(const i of [0,1]){
       const support=geometry(m,".northSilverHood.support."+i+".0");
       expect(Math.min(...support.map(x=>x[1]))).toBe(0);
       expect(Math.max(...support.map(x=>x[1]))).toBeGreaterThan(2.71);
       expect(Math.max(...support.map(x=>x[1]))).toBeLessThan(2.79);
     }
     expect(geometry(a,".northSilverHood.roof")).toHaveLength(0);
   }
 });
 it("does not introduce a partition wall on the source tile boundary",()=>{
  for(const group of [green,grey]){
    const part=group.parts[0]!;
    expect(part.source.length).toBe(2);
    const r=part.rings[0]!;
    expect(r.some(p=>p[0]!<16384)).toBe(true);
    expect(r.some(p=>p[0]!>16384)).toBe(true);
    expect(r.some((p,i)=>p[0]===16384&&r[(i+1)%r.length]![0]===16384)).toBe(false);
  }
 });
 it("draws the photographed part at all three LODs with no residential or invented access",()=>{
  const sizes=[];
  for(const lod of ["near","mid","far"] as const){
   const d=new Survey(lod),v=drawCentralShops(d),m=d.model();
   expect(v).toEqual({centralShopBuildings:8,centralShopVolumes:9,centralShopFacadeStations:20,
     centralShopResidentialDoors:0});
   expect(parts(m).some(p=>p.includes(".entry."))).toBe(false);
   expect(m.meshes.every(x=>x.positions.every(Number.isFinite)&&x.indices.every(i=>3*i<x.positions.length))).toBe(true);
   sizes.push(m.meshes.reduce((n,k)=>n+k.indices.length,0));
  }
  expect(sizes[2]).toBeLessThan(sizes[1]!);
 });
});
