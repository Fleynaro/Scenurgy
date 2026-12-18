import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNortheastKamskayaEarthEdge as draw,earthEdgeEvidence as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/northeast-kamskaya-earth-edge";
import tile from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/archive-inventory.json";

function scan(lod:"near"|"mid"|"far",cell?:string){const s=new Survey(lod);draw(s,cell);return s.model().meshes.flatMap(m=>(m.surfaces??[]).flatMap(f=>Array.from(m.indices.subarray(f.firstIndex,f.firstIndex+f.indexCount)).map(i=>({x:m.positions[3*i]!,z:m.positions[3*i+2]!,part:f.part}))));}
describe("Kamskaya northwestern unpaved boundary",()=>{
 it("ties the wet shoulder to the actual archived road and vegetation, without loading any photos",()=>{
   expect(tile.streets.some(v=>v.id===e.axis&&v.kind==="road")).toBe(true);
   expect(tile.streets.some(v=>v.id===e.green&&v.kind==="green")).toBe(true);
   expect(new Set(e.stations).size).toBe(3);
 });
 it("only emits its one stream cell; every dirt vertex stays on the unpaved side of the real road and below the source cut",()=>{
   expect(scan("near","x3-z3")).toEqual([]);
   const verts=scan("near",e.cell),n=scan("near").length;
   expect(verts.length).toBe(n);expect(n).toBeGreaterThan(100);
   const v=tile.streets.find(s=>s.id===e.axis&&s.kind==="road")!.lines![0]!,a=v.at(-2)!,b=v.at(-1)!;
   const dx=b[0]!-a[0]!,dz=b[1]!-a[1]!,len=Math.hypot(dx,dz);
   const dirt=verts.filter(p=>!p.part.includes("thicket"));
   expect(dirt.length).toBeGreaterThan(0);
   expect(Math.min(...dirt.map(p=>((p.z-a[1]!/100)*dx-(p.x-a[0]!/100)*dz)/len))).toBeGreaterThanOrEqual(3.24996);
   expect(verts.every(p=>Number.isFinite(p.z)&&p.z<=e.cutNorth+.00004&&p.z>=192&&p.x>=288&&p.x<384)).toBe(true);
 });
 it("preserves both patches and foliage in lower LODs, with a smaller far mesh",()=>{
  const sizes=(["near","mid","far"] as const).map(lod=>{const v=scan(lod);expect(v.some(p=>p.part.includes("moist"))).toBe(true);expect(v.some(p=>p.part.includes("thicket"))).toBe(true);return v.length;});
  expect(sizes[0]!).toBeGreaterThan(sizes[1]!);expect(sizes[1]!).toBeGreaterThan(sizes[2]!);
 });
});