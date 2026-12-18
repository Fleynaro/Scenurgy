import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import {houseTwelveSouth} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/twelve-south";
import {no12CourtEvidence as evidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/twelve-south-observed-court";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/twelve-south.json";
type Lod="near"|"mid"|"far";
type Mode="archive"|"panorama";
const model=(lod:Lod,mode:Mode)=>{const s=new Survey(lod),facts=houseTwelveSouth.place(s,mode);return {facts,geo:s.model().meshes};};
type Geo=ReturnType<typeof model>["geo"];
const edgeOf=(x:string)=>Number(x.match(/\.wall\.0\.(\d+)\./)?.[1]??"-1");
const edited=new Set<number>(evidence.edges);
function points(ms:Geo,accept:(key:string)=>boolean) {
 const by=new Map<string,number[][]>();
 for(const m of ms)for(const r of m.surfaces??[]){if(!accept(r.part))continue;const key=r.part+"|"+m.material,buf=by.get(key)??[];
  for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++){const k=m.indices[i]!*3;buf.push(Array.from(m.positions.slice(k,k+3)));}
  by.set(key,buf);
 }
 return [...by].sort(([a],[b])=>a.localeCompare(b));
}
const ring=source.parts[0]!.rings[0]!.map(p=>sourcePoint(source.anchorTile[1]!,p[0]!/source.units,p[1]!/source.units,source.anchorTile[0]!));
const sign=Math.sign(ring.reduce((s,a,i)=>{const b=ring[(i+1)%ring.length]!;return s+a[0]*b[1]-a[1]*b[0];},0));
describe("Kondratovo No.12 | measured inner corner and blind gable",()=>{
 it("restores both courtyard sides and the non-windowed gable, without importing a uniform running strip of balconies",()=>{
  expect(new Set(evidence.stations).size).toBe(10);expect(evidence.blankEdge).toBe(47);
  const lobes:number[]=[];
  for(const lod of ["near","mid","far"] as const){
   const {geo}=model(lod,"panorama"),parts=points(geo,id=>id.includes(".sc12.")),stack=parts.filter(([id])=>id.includes(".sc12.loggia."));
   expect(new Set(parts.map(([id])=>edgeOf(id)))).toEqual(edited);
   expect(new Set(stack.map(([id])=>edgeOf(id)))).toEqual(new Set([34,41]));
   expect(stack.filter(([id])=>id.includes(".ledger|"))).toHaveLength(12);
   const blank=points(geo,id=>edgeOf(id)===evidence.blankEdge);
   expect(blank.some(([p])=>p.includes(".sc12.brick.facing|"))).toBe(true);
   expect(blank.some(([p])=>/window|pane|glaz|balcony|loggia/i.test(p.split("|")[0]!))).toBe(false);
   for(const [id,vs] of stack){
    const edge=edgeOf(id),a=ring[edge]!,b=ring[(edge+1)%ring.length]!,l=Math.hypot(b[0]-a[0],b[1]-a[1]),tx=(b[0]-a[0])/l,tz=(b[1]-a[1])/l;
    const depth=vs.map(([x,,z])=>((x!-a[0])*tz-(z!-a[1])*tx)*sign);
    const along=vs.map(([x,,z])=>(x!-a[0])*tx+(z!-a[1])*tz);
    expect(Math.min(...along)).toBeGreaterThan(.09);expect(Math.max(...along)).toBeLessThan(l-.08);
    expect(Math.min(...depth)).toBeGreaterThan(-.00012);expect(Math.max(...depth)).toBeLessThan(.263);
    if(id.includes(".ledger|")){expect(Math.min(...depth)).toBeLessThan(.001);expect(Math.max(...depth)).toBeGreaterThan(.25);}
    if(id.includes(".glass.")){expect(Math.min(...depth)).toBeGreaterThan(.13);expect(Math.max(...depth)).toBeLessThan(.17);}
   }
   lobes.push(stack.reduce((n,[,v])=>n+v.length/3,0));
  }
  expect(lobes[0]).toBeGreaterThan(lobes[1]!);expect(lobes[1]).toBeGreaterThan(lobes[2]!);
 });
 it("keeps all six archived entries, roof, structural base, and the other walls identical",()=>{
  for(const lod of ["near","mid","far"] as const){
   const a=model(lod,"archive"),b=model(lod,"panorama");
   expect(a.facts.anchoredDoors).toBe(6);expect(b.facts.anchoredDoors).toBe(6);
   expect(b.facts.archiveRoofMaxM).toBe(15);expect(b.facts.renderedRoofMaxM).toBe(15);
   expect(points(a.geo,id=>id.includes(".sc12."))).toHaveLength(0);
   const core=(id:string)=>/\.(?:roof|base)$|\.entry\./.test(id)||(edgeOf(id)>=0&&!edited.has(edgeOf(id)));
   expect(points(a.geo,core)).toEqual(points(b.geo,core));
  }
 });
});
