import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {magnitOneG} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/observed-frontages/magnit-one-g";

const id="kondratovo.6181363029.6181363029.outline0.edge0.";
const edge=(i:number,tag:string)=>id+i+"."+tag;
function draw(lod:"near"|"mid"|"far",mode:"archive"|"panorama"){
 const d=new Survey(lod),f=magnitOneG.place(d,mode);
 const meshes=d.model().meshes,refs=meshes.flatMap(m=>(m.surfaces??[]).map(r=>{
  const positions=Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount),i=>
   [m.positions[i*3]!,m.positions[i*3+1]!,m.positions[i*3+2]!] as const);
  return {r,positions,material:m.material!};
 }));
 return {f,refs,tri:meshes.reduce((sum,m)=>sum+m.indices.length/3,0)};
}
const ys=(p:ReadonlyArray<readonly [number,number,number]>)=>[Math.min(...p.map(v=>v[1])),Math.max(...p.map(v=>v[1]))] as const;
describe("Kamskaya 1G north display frontage",()=>{
 it("leaves all six other source edges, roof, complete plan and established entrances byte-stable",()=>{
  for(const lod of ["near","mid","far"] as const){
   const a=draw(lod,"archive"),n=draw(lod,"panorama");
   const rest=(v:typeof a)=>v.refs.filter(q=>!q.r.part.startsWith(id+"2."))
    .map(q=>({key:q.r.part,kind:q.r.partType,material:q.material,positions:q.positions}))
    .sort((a,b)=>a.key.localeCompare(b.key));
   expect(rest(n)).toEqual(rest(a));
   expect(n.f).toMatchObject({sourceGroup:"6181363029",exactWallEdges:7,displayedRoofMaxM:6,archiveRoofMaxM:6,verifiedPublicStations:7});
   expect(a.refs.some(q=>q.r.part===edge(2,"short0.glass"))).toBe(true);
   expect(n.refs.some(q=>q.r.part===edge(2,"short0.glass"))).toBe(false);
   expect(n.refs.some(q=>q.r.part===edge(3,"cornerPublicEntry.glass"))).toBe(true);
   expect(n.refs.some(q=>q.r.part===edge(4,"shopDoor.glass"))).toBe(true);
   expect(n.refs.some(q=>q.r.part===edge(5,"returnDoor.glass"))).toBe(true);
  }
 });
 it("places nine upper openings above one display with a visible masonry boundary and no doorway",()=>{
  const counts=[];
  for(const lod of ["near","mid","far"] as const){
   const a=draw(lod,"panorama"),pick=(s:string)=>a.refs.find(x=>x.r.part===edge(2,s))!,pieces=a.refs.filter(x=>x.r.part.startsWith(id+"2."));
   const columns=pieces.filter(p=>p.r.part.includes(".northUpperSlot.")&&p.r.part.endsWith(".glass"));
   expect(columns).toHaveLength(9);
   const p=pick("northDisplayRibbon.pane0"),t=pick("northDisplayLintel"),floor=pick("northDisplayRibbon.lower0");
   expect(ys(floor.positions)[0]).toBeGreaterThan(.46);
   expect(ys(p.positions)[0]).toBeGreaterThan(ys(floor.positions)[1]);
   expect(ys(t.positions)[1]).toBeLessThan(Math.min(...columns.map(c=>ys(c.positions)[0])));
   for(const p of pieces)expect(p.r.part.includes("Door")||p.r.part.includes("Threshold")||p.r.part.includes("Leaf")).toBe(false);
   const glass=pieces.filter(x=>x.r.part.startsWith(id+"2.northDisplayRibbon.pane"));
   expect(glass).toHaveLength(lod==="far"?1:7);
   // All display panes are on the same northern wall, and contained well
   // inside its end points. No surface crosses the modeled corner.
   expect(glass.flatMap(g=>g.positions).every(([x,,z])=>x>367.65&&x<379.12&&z>-209.98&&z<-209.1)).toBe(true);
   counts.push(a.tri);
  }
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
  expect(counts[2]).toBeLessThan(260);
 });
});
