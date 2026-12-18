import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import {houseFiveSouth} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/five-south";
import {no5SouthEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/five-south-observed-front";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/five-south.json";
type Lod="near"|"mid"|"far";
type Mode="archive"|"panorama";
const model=(lod:Lod,mode:Mode)=>{const s=new Survey(lod),facts=houseFiveSouth.place(s,mode);return {facts,geo:s.model().meshes};};
type Geo=ReturnType<typeof model>["geo"];
function points(ms:Geo,re:RegExp){
 const by=new Map<string,number[][]>();
 for(const m of ms)for(const r of m.surfaces??[]){if(!re.test(r.part))continue;const key=r.part+"|"+m.material,buf=by.get(key)??[];
  for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++){const k=m.indices[i]!*3;buf.push(Array.from(m.positions.slice(k,k+3)));}
  by.set(key,buf);
 }
 return [...by].sort(([a],[b])=>a.localeCompare(b));
}
const ring=source.parts[0]!.rings[0]!.map(p=>sourcePoint(source.anchorTile[1]!,p[0]!/source.units,p[1]!/source.units,source.anchorTile[0]!));
const sign=Math.sign(ring.reduce((s,a,i)=>{const b=ring[(i+1)%ring.length]!;return s+a[0]*b[1]-a[1]*b[0];},0));
describe("Kondratovo No.5 | visible loggia stacks without moving the archive house",()=>{
 it("uses the nine actual source wall steps rather than a second independently laid out facade",()=>{
  const counts:number[]=[];
  for(const lod of ["near","mid","far"] as const){
   const {geo}=model(lod,"panorama"),parts=points(geo,/\.sc5\.loggia\./),slabs=parts.filter(([id])=>id.includes(".deck|"));
   expect(new Set(slabs.map(([id])=>id.split("|")[0])).size).toBe(no5SouthEvidence.glazedUnits);
   expect(slabs).toHaveLength(52);expect(new Set(no5SouthEvidence.stations).size).toBe(7);
   const seen=new Set<number>();
   for(const [id,vs] of parts){
    const edge=Number(id.match(/\.wall\.0\.(\d+)\./)![1]);seen.add(edge);
    const a=ring[edge]!,b=ring[(edge+1)%ring.length]!,len=Math.hypot(b[0]-a[0],b[1]-a[1]),tx=(b[0]-a[0])/len,tz=(b[1]-a[1])/len;
    for(const [x,y,z] of vs){
     const u=(x!-a[0])*tx+(z!-a[1])*tz,n=((x!-a[0])*tz-(z!-a[1])*tx)*sign;
     expect(u).toBeGreaterThan(.03);expect(u).toBeLessThan(len-.03);expect(n).toBeGreaterThan(-.00013);expect(n).toBeLessThan(.326);
     expect(y).toBeGreaterThan(3.35);expect(y).toBeLessThan(14.63);
    }
    const depths=vs.map(([x,,z])=>((x!-a[0])*tz-(z!-a[1])*tx)*sign);
    if(id.includes(".deck|")){expect(Math.min(...depths)).toBeLessThan(.001);expect(Math.max(...depths)).toBeGreaterThan(.30);}
    if(id.includes(".glazing")){expect(Math.max(...depths)).toBeLessThan(.207);expect(Math.min(...depths)).toBeGreaterThan(.13);}
   }
   expect([...seen].sort((a,b)=>a-b)).toEqual([...no5SouthEvidence.confirmedStackEdges]);
   counts.push(parts.reduce((n,[,v])=>n+v.length/3,0));
  }
  expect(counts[0]).toBeGreaterThan(counts[1]!);expect(counts[1]).toBeGreaterThan(counts[2]!);
 });
 it("keeps all eight mapped exterior entry placements, historic roof, and other elevations unchanged",()=>{
  for(const lod of ["near","mid","far"] as const){
   const a=model(lod,"archive"),b=model(lod,"panorama");
   expect(a.facts.anchoredDoors).toBe(8);expect(b.facts.anchoredDoors).toBe(8);
   expect(b.facts.archiveRoofMaxM).toBe(15);expect(b.facts.renderedRoofMaxM).toBe(15);
   expect(points(a.geo,/\.sc5\./)).toHaveLength(0);
   const core=/\.(?:roof|base)$|\.entry\.|\.wall\.0\.(?:3[6-9]|[4-6]\d|7[01])\./;
   expect(points(a.geo,core)).toEqual(points(b.geo,core));
  }
 });
});
