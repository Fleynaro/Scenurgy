import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawEastResidentialCrossingLink as draw,eastResidentialCrossingLinkBounds as bounds,eastResidentialCrossingLinkEvidence as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-residential-crossing-link";
import g from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-residential-crossing-link/grounds.generated.json";
import street from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-streetfront/streetfront.generated.json";
import retail from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-streetfront/north-retail-walk.generated.json";
import crossing from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-streetfront/east-through-crossing.generated.json";
import transit from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-streetfront/transit.generated.json";
import neighbors from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-neighborhood/neighborhood.generated.json";
import courtyard from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-supplement/school-approach.generated.json";

function covered(layers:readonly number[][][],[x,z]:readonly number[]){
 return layers.some(tri=>{
  const ds=tri.map(([a,b],i)=>{
   const [c,d]=tri[(i+1)%3]!;
   return (c!-a!)*(z!-b!)-(d!-b!)*(x!-a!);
  });
  return ds.every(q=>q>=-.003)||ds.every(q=>q<=.003);
 });
}
type Existing={cells:Record<string,Record<string,number[][][]>>};
function existing(source:unknown,keys:readonly string[]){
 return Object.values((source as Existing).cells).flatMap(c=>keys.flatMap(k=>c[k]??[]));
}
const scale=(t:number[][])=>t.map(v=>v.map(q=>q/1000));
describe("eastern residential crossing link",()=>{
 it("ties 14465093 to both earlier zebras and follows only the recorded branch",()=>{
  const current=Object.values(g.cells).flat();
  const old=[
   ...existing(street,["road","walk"]),...existing(retail,["lane","walk","crossing"]),
   ...existing(crossing,["approach","white","yellow"]),...existing(transit,["road","platform","stripe","curb"]),
   ...existing(neighbors,["road","walk"]),...Object.values(courtyard.cells).flat(),
  ].map(scale);
  expect(e.axes.map(r=>r.id)).toEqual(["14465093","18935318","18037742","14776553"]);
  expect(e.joins.filter(j=>["4945797","18853536"].includes(j.b))).toHaveLength(2);
  expect(e.lengthM).toBeGreaterThan(178);
  expect(e.pavingM2).toBeCloseTo(277.239,3);
  for(const join of e.joins)expect(covered([...old,...current],join.at),join.a+" "+join.b).toBe(true);
  for(const axis of e.axes)for(let i=1;i<axis.axis.length;i++){
   const [x,z]=axis.axis[i-1]!,[a,b]=axis.axis[i]!;
   for(let j=0;j<=12;j++){
    const f=j/12;
    expect(covered([...old,...current],[x!*(1-f)+a!*f,z!*(1-f)+b!*f]),axis.id).toBe(true);
   }
  }
  expect(e.existingRoadContacts).toHaveLength(2);
  for(const p of e.existingRoadContacts){
   expect(covered(old,p)).toBe(true);
   expect(covered(current,p)).toBe(false);
  }
  expect(e.views).toHaveLength(3);
 });
 it("places its pavement only in the two assigned game cells, with no owner or copied crossing paint",()=>{
  expect(Object.keys(bounds)).toEqual(["x12-z10","x13-z10"]);
  for(const [id,tris] of Object.entries(g.cells)){
   const [,x,z]=id.match(/^x(-?\d+)-z(-?\d+)$/)!.map(Number);
   for(const [a,b] of tris.flat()){
    expect(a).toBeGreaterThanOrEqual(x!*96-.001);expect(a).toBeLessThanOrEqual((x!+1)*96+.001);
    expect(b).toBeGreaterThanOrEqual(z!*96-.001);expect(b).toBeLessThanOrEqual((z!+1)*96+.001);
   }
  }
  const f=new Survey("near");
  for(const id of Object.keys(bounds))expect(draw(f,id)).toBe(0);
  expect(f.model().meshes.flatMap(m=>m.surfaces?.map(q=>q.partType)??[]))
   .toContain("real-cities:archiveResidentialSidewalk");
 });
});
