import {createHash} from "node:crypto";
import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import {houseNineSouth} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/nine-south";
import {nineGableReview as roof,no9StreetEvidence as evidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/nine-south-observed-street";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/nine-south.json";
type Lod="near"|"mid"|"far";
type Mode="archive"|"panorama";
const model=(lod:Lod,mode:Mode)=>{const s=new Survey(lod),facts=houseNineSouth.place(s,mode);return {facts,geo:s.model().meshes};};
type Geo=ReturnType<typeof model>["geo"];
const edgeOf=(x:string)=>Number(x.match(/\.wall\.0\.(\d+)\./)?.[1]??"-1");
function points(ms:Geo,accept:(key:string)=>boolean) {
 const by=new Map<string,number[][]>();
 for(const m of ms)for(const r of m.surfaces??[]){if(!accept(r.part))continue;const key=r.part+"|"+m.material,buf=by.get(key)??[];
  for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++){const k=m.indices[i]!*3;buf.push(Array.from(m.positions.slice(k,k+3)));}
  by.set(key,buf);
 }
 return [...by].sort(([a],[b])=>a.localeCompare(b));
}
const ring=source.parts[0]!.rings[0]!.map(p=>sourcePoint(source.anchorTile[1]!,p[0]!/source.units,p[1]!/source.units,source.anchorTile[0]!));
const [du,dn]=roof.across,u=(x:number,z:number)=>du*x+dn*z,vals=ring.map(([x,z])=>u(x,z)),lo=Math.min(...vals),hi=Math.max(...vals);
const cap=(x:number,z:number)=>roof.ridgeM-(roof.ridgeM-roof.eaveM)*Math.min(1,Math.abs((u(x,z)-(hi+lo)/2)/((hi-lo)/2)));
const area=(t:readonly number[][])=>t.reduce((n,[x,,z],i)=>{const b=t[(i+1)%t.length]!;return n+x!*b[2]!-z!*b[0]!;},0)*.5;
function roofArea(a:readonly [string,number[][]][]) {let n=0;for(const [,v] of a)for(let i=0;i<v.length;i+=3)n+=Math.abs(area(v.slice(i,i+3)));return n;}
function digest(m:Geo,accept:(id:string)=>boolean){return createHash("sha256").update(JSON.stringify(points(m,accept))).digest("hex");}
describe("Kondratovo No.9 | south and north gables and the original mapped entrance",()=>{
 it("uses the observed roof in panorama mode but retains the original 12m extrusion and exact roof/ground plan",()=>{
  expect(new Set(roof.stationIds).size).toBe(3);expect(new Set(evidence.stations).size).toBe(5);
  for(const lod of ["near","mid","far"] as const){
   const a=model(lod,"archive"),b=model(lod,"panorama"),isRoof=(id:string)=>id.endsWith(".roof"),
    ar=points(a.geo,isRoof),br=points(b.geo,isRoof),ys=br.flatMap(([,v])=>v.map(q=>q[1]!));
   expect(a.facts.renderedRoofMaxM).toBe(12);expect(b.facts.archiveRoofMaxM).toBe(12);expect(b.facts.renderedRoofMaxM).toBe(21.55);
   expect(ar.every(([,v])=>v.every(y=>y[1]===12))).toBe(true);
   expect(Math.max(...ys)).toBeCloseTo(21.55,3);expect(Math.min(...ys)).toBeGreaterThan(16.19);
   expect(roofArea(ar)).toBeCloseTo(roofArea(br),2);
   expect(a.facts.anchoredDoors).toBe(1);expect(b.facts.anchoredDoors).toBe(1);
   const still=(id:string)=>id.endsWith(".base")||id.includes(".entry.");
   expect(digest(a.geo,still)).toBe(digest(b.geo,still));
  }
 });
 it("places the two photographed glazed stacks and white gable spines only on their true walls",()=>{
  let hiCount=0,loCount=0;
  for(const lod of ["near","mid","far"] as const){
   const a=model(lod,"archive"),b=model(lod,"panorama");
   expect(points(a.geo,id=>id.includes(".sc9."))).toHaveLength(0);
   const p=points(b.geo,id=>id.includes(".sc9.")),bands=p.filter(([id])=>id.includes(".sc9.endLoggia."));
   expect(new Set(p.map(([id])=>edgeOf(id)))).toEqual(new Set([4,6]));
   for(const e of [4,6])expect(bands.filter(([id])=>id.includes(".casing|")&&edgeOf(id)===e).length).toBeGreaterThanOrEqual(5);
   expect(bands.filter(([id])=>id.endsWith("|real-cities:darkBlue"))).toHaveLength(1);
   const spine=p.filter(([id])=>id.includes(".sc9.paleGableSpine"));
   expect(new Set(spine.map(([id])=>edgeOf(id)))).toEqual(new Set([4,6]));
   for(const [,vs] of spine)for(const [x,y,z] of vs)expect(y!).toBeLessThan(cap(x!,z!)+.003);
   const count=bands.reduce((n,[,v])=>n+v.length/3,0);
   if(lod==="near")hiCount=count;if(lod==="far")loCount=count;
  }
  expect(hiCount).toBeGreaterThan(loCount);
 });
});
