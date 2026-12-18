import {createHash} from "node:crypto";
import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import {houseTwoSouth} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/two-south";
import {no2LongEvidence as evidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/two-south-observed-walls";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/two-south.json";
type Lod="near"|"mid"|"far";
type Mode="archive"|"panorama";
const model=(lod:Lod,mode:Mode)=>{const s=new Survey(lod),facts=houseTwoSouth.place(s,mode);return {facts,geo:s.model().meshes};};
type Geo=ReturnType<typeof model>["geo"];
const edgeOf=(x:string)=>Number(x.match(/\.wall\.0\.(\d+)\./)?.[1]??"-1");
const edited=new Set<number>([...evidence.east,...evidence.west]);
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
describe("Kondratovo long No.2 | opposite street and court facades",()=>{
 it("adds shallow west gallery bands and two court stacks, but no window on the observed blind gable",()=>{
  expect(new Set(evidence.eastStations).size).toBe(5);expect(new Set(evidence.westStations).size).toBe(3);
  const counts:number[]=[];
  for(const lod of ["near","mid","far"] as const){
   const {geo}=model(lod,"panorama"),parts=points(geo,id=>id.includes(".sc2.")),stack=parts.filter(([id])=>/\.sc2\.(?:west\.band|court\.loggia)/.test(id));
   expect(new Set(parts.map(([id])=>edgeOf(id)))).toEqual(edited);
   expect(stack.filter(([id])=>id.includes(".ledge|")&&edgeOf(id)===7)).toHaveLength(8);
   expect(stack.filter(([id])=>id.includes(".ledge|")&&edgeOf(id)===15)).toHaveLength(19);
   const blank=points(geo,id=>edgeOf(id)===evidence.blindGable);
   expect(blank.some(([p])=>p.includes(".sc2.gable.strip|"))).toBe(true);
   expect(blank.some(([p])=>/window|pane|glaz|balcony|loggia/i.test(p.split("|")[0]!))).toBe(false);
   for(const [id,vs] of stack){
    const edge=edgeOf(id),a=ring[edge]!,b=ring[(edge+1)%ring.length]!,l=Math.hypot(b[0]-a[0],b[1]-a[1]),tx=(b[0]-a[0])/l,tz=(b[1]-a[1])/l;
    const depth=vs.map(([x,,z])=>((x!-a[0])*tz-(z!-a[1])*tx)*sign);
    const along=vs.map(([x,,z])=>(x!-a[0])*tx+(z!-a[1])*tz);
    expect(Math.min(...along)).toBeGreaterThan(.19);expect(Math.max(...along)).toBeLessThan(l-.15);
    expect(Math.min(...depth)).toBeGreaterThan(-.00016);expect(Math.max(...depth)).toBeLessThan(edge===7?.277:.201);
    if(id.includes(".ledge|"))expect(Math.min(...depth)).toBeLessThan(.001);
    if(id.includes(".glass"))expect(Math.max(...depth)).toBeLessThan(edge===7?.20:.155);
   }
   counts.push(stack.reduce((n,[,v])=>n+v.length/3,0));
  }
  expect(counts[0]).toBeGreaterThan(counts[1]!);expect(counts[1]).toBeGreaterThan(counts[2]!);
 });
 it("keeps all six archived entries, roof, structural base, and the other walls identical",()=>{
  for(const lod of ["near","mid","far"] as const){
   const a=model(lod,"archive"),b=model(lod,"panorama");
   expect(a.facts.anchoredDoors).toBe(6);expect(b.facts.anchoredDoors).toBe(6);
   expect(b.facts.archiveRoofMaxM).toBe(15);expect(b.facts.renderedRoofMaxM).toBe(15);
   expect(points(a.geo,id=>id.includes(".sc2."))).toHaveLength(0);
   const core=(id:string)=>/^kondratovo\.105902963\.105902963\.(?:roof|base)$|\.entry\./.test(id)||(edgeOf(id)>=0&&!edited.has(edgeOf(id)));
   const digest=(g:Geo)=>createHash("sha256").update(JSON.stringify(points(g,core))).digest("hex");
   expect(digest(a.geo)).toBe(digest(b.geo));
  }
 });
});
