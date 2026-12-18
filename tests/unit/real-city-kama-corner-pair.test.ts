import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {brickRowOneV} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/kama-frontages/brick-row-one-v";
import {eastGroceryOneB} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/kama-frontages/east-grocery-one-b";
import brickSource from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/kama-frontages/brick-row-one-v.source.json";
import shopSource from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/kama-frontages/east-grocery-one-b.source.json";

const v="kondratovo.1956066021.1956066021.outline0.edge0.";
const b="kondratovo.1580621664.1580621664.outline0.edge0.";
const sourceFacts=[{id:"1956066021",edges:8,source:brickSource},{id:"1580621664",edges:6,source:shopSource}] as const;
function draw(lod:"near"|"mid"|"far",mode:"archive"|"panorama"="panorama"){
 const d=new Survey(lod),f=[brickRowOneV.place(d,mode),eastGroceryOneB.place(d,mode)],m=d.model();
 const refs=m.meshes.flatMap(mesh=>(mesh.surfaces??[]).map(r=>({mesh,r})));
 const points=(key:string)=>refs.filter(x=>x.r.part===key).flatMap(({mesh,r})=>Array.from({length:r.indexCount},(_,ix)=>{
  const t=mesh.indices[r.firstIndex+ix]!*3;return [mesh.positions[t]!,mesh.positions[t+1]!,mesh.positions[t+2]!] as const;
 }));
 return {f,m,refs,points};
}
const box=(p:ReadonlyArray<readonly [number,number,number]>,axis:0|1|2)=>
 [Math.min(...p.map(v=>v[axis])),Math.max(...p.map(v=>v[axis]))] as const;
describe("Kamskaya southeast corner and two-section pavilion",()=>{
 it("preserves each exact source polygon and its 3 m archive and displayed roof",()=>{
  for(const mode of ["panorama","archive"] as const){
   const {f,points}=draw("near",mode);
   for(const [{id,edges,source},fact] of sourceFacts.map((s,i)=>[s,f[i]!] as const)){
    expect(fact.sourceGroup).toBe(id);
    expect(fact.exactWallEdges).toBe(edges);
    expect(fact.archiveRoofMaxM).toBe(3);expect(fact.displayedRoofMaxM).toBe(3);
    const roof=points("kondratovo."+id+"."+id+".outline0.roof"),pts=source.parts[0]!.polys[0]!.rings[0]!;
    expect(roof.length).toBeGreaterThan(0);
    for(const [x,y,z] of roof){
     expect(y).toBe(3);
     expect(pts.some(([a,c])=>Math.hypot(x-a!/100,z-c!/100)<.00003)).toBe(true);
    }
   }
  }
 });
 it("keeps the cafe apertures and glazed florist distinct, with one closed door in the otherwise blank return",()=>{
  const {refs,points}=draw("near");
  for(let i=0;i<5;i++)expect(points(v+"3.cafeNarrowBay"+i+".pane0")).toHaveLength(6);
  expect(points(v+"3.cafeDoubleGlazing.pane1")).toHaveLength(6);
  expect(points(v+"3.floristEntryGlazing.pane0")).toHaveLength(6);
  expect(points(v+"4.wraparoundFlorist.pane0")).toHaveLength(6);
  expect(points(v+"2.sideOpaqueLeaf")).toHaveLength(6);
  expect(points(v+"2.sideMetalHood")).toHaveLength(36);
  expect(refs.filter(q=>q.r.part.startsWith(v+"2.")&&q.r.part.includes(".glass"))).toHaveLength(0);
  expect(box(points(v+"2.sideOpaqueLeaf"),1)[1]).toBeLessThan(box(points(v+"2.sideMetalHood"),1)[0]);
  expect(box(points(v+"2.sideMetalHood"),1)[1]).toBeLessThan(box(points(v+"2.smallCooler"),1)[0]);
  expect(points(v+"5.brickRetailBay0.pane0")).toHaveLength(6);
  expect(draw("near","archive").points(v+"3.floristEntryGlazing.pane0")).toHaveLength(0);
 });
 it("leaves the green side as it was and distinguishes the four dark bays at all LODs",()=>{
  const counts=[];
  for(const lod of ["near","mid","far"] as const){
   const {m,points,refs}=draw(lod);
   for(const id of ["shadowWideDisplay","shadowNarrowDisplay","shadowGlazedLeaf","shadowEndDisplay"])
    expect(points(b+"5."+id+".pane0")).toHaveLength(6);
   expect(points(b+"5.pantryRibbon.header0")).toHaveLength(6);
   expect(points(b+"0.horizontalSidingLap")).toHaveLength(6);
   expect(refs.filter(q=>q.r.part.startsWith(b+"0.")&&q.r.part.includes(".pane"))).toHaveLength(0);
   counts.push(m.meshes.reduce((sum,x)=>sum+x.indices.length/3,0));
  }
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
  expect(counts[2]).toBeLessThan(800);
 });
});
