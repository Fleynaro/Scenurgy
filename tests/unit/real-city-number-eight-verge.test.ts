import {describe,it,expect} from "vitest";
import type {GalleryMesh} from "@scenurgy/asset-sdk";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import {greenContains} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/kama-public-planting";
import areaCell from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x0-z0.json";
import {drawEightVerge,eightVerge,streetClumps} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/number-eight-verge";

const full=areaTiles,cell=areaCell.tiles as unknown as readonly AreaTile[];
const data=(l:"near"|"mid"|"far",tiles:readonly AreaTile[],owner?:string)=>{const s=new Survey(l),facts=drawEightVerge(s,tiles,owner);return {facts,meshes:s.model().meshes}};
const tris=(m:readonly GalleryMesh[])=>m.reduce((v,k)=>v+k.indices.length/3,0);
describe("ordinary residential #8 verge: source lawn belongs to one 96m cell",()=>{
 it("uses two observed roots and only the visible outer edges of the source lawn; no ownership fallback",()=>{
  const a=data("near",full);
  expect(a.facts.publicEightCrownGroups).toBe(2);expect(a.facts.publicEightCurbEdges).toBe(6);expect(a.facts.publicEightWornPathM).toBeGreaterThan(25);
  expect(data("near",cell,"x0-z-1").meshes).toHaveLength(0);expect(data("near",[],eightVerge.cell).meshes).toHaveLength(0);
  const polys=full.find(t=>t.key===eightVerge.tile)!.streets.filter(f=>f.id===eightVerge.lawn).flatMap(f=>f.polys??[]);
  const inLawn=(e:number,n:number)=>polys.some(p=>greenContains(p.rings,e,n));
  for(const c of streetClumps)expect(inLawn(...c.at)).toBe(true);
  for(const m of a.meshes)for(const r of m.surfaces??[])if(r.part.endsWith(".dirtTread")){
   for(const i of m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount))expect(inLawn(m.positions[i*3]!,m.positions[i*3+2]!)).toBe(true);
  }
 });
 it("reprojects each fork contact into the actual public camera, and does not infer parked cars or specific species",()=>{
  const o=eightVerge.middleLens,rad=Math.PI/180,t=o.pitch*rad,y=o.yaw*rad;const [w,h]=o.size,f=.5*w/Math.tan(o.hfov*rad/2);
  for(let i=0;i<streetClumps.length;i++){
   const c=streetClumps[i]!,dx=c.at[0]-o.at[0],dn=c.at[1]-o.at[1],ahead=dx*Math.sin(y)+dn*Math.cos(y),right=dx*Math.cos(y)-dn*Math.sin(y);
   const depth=ahead*Math.cos(t)-o.eye*Math.sin(t),up=-o.eye*Math.cos(t)-ahead*Math.sin(t),u=w/2+f*right/depth,v=h/2-f*up/depth;
   expect(Math.hypot(u-o.observations[i]![0],v-o.observations[i]![1])).toBeLessThan(.6);
  }
  const gr=data("far",full);for(const m of gr.meshes)for(const r of m.surfaces??[])expect(r.part).not.toMatch(/park|fence|species|vehicle|houseEntry/i);
 });
 it("has byte-identical full and streamed owner meshes at all three LODs, finite shading, actual forked stems and gaps under the crown",()=>{
  const counts:number[]=[];
  for(const lod of ["near","mid","far"] as const){
   const a=data(lod,full),b=data(lod,cell,eightVerge.cell);
   expect(b.facts).toEqual(a.facts); expect(a.meshes.length).toEqual(b.meshes.length);
   for(let i=0;i<a.meshes.length;i++){
    const m=a.meshes[i]!,n=b.meshes[i]!;
    expect(Buffer.from(m.positions.buffer)).toEqual(Buffer.from(n.positions.buffer));
    expect(Buffer.from(m.indices.buffer)).toEqual(Buffer.from(n.indices.buffer));expect(m.surfaces).toEqual(n.surfaces);
    expect(m.positions.every(Number.isFinite)&&m.normals.every(Number.isFinite)).toBe(true);
    if(m.stock==="broadleaf"){const ys=Array.from(m.positions).filter((_,i)=>i%3===1);expect(Math.min(...ys)).toBeGreaterThan(1.10);expect(Math.max(...ys)).toBeLessThan(9.4);}
   }
   const sets=new Set(a.meshes.flatMap(m=>m.surfaces?.map(q=>q.part)??[]));
   expect([...sets].filter(x=>x.includes(".stem")).length).toBeGreaterThan(5);
   counts.push(tris(a.meshes));
  }
  expect(counts[0]).toBeGreaterThan(counts[1]!);expect(counts[1]).toBeGreaterThan(counts[2]!);expect(counts[0]).toBeLessThan(6500);
 });
});
