import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawEastCabinLink as draw,eastCabinLinkBounds as bounds,eastCabinLinkCards as cards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/east-cabin-link";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/east-cabin-link/source.generated.json";
import legacy from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/g4625803333.json";
import {owner as blue} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/g4625803333";
const mesh=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>({name:r.part,
 p:Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>[m.positions[i*3]!,m.positions[i*3+1]!,m.positions[i*3+2]!] as const)})));
const contains=(t:number[][],p:number[])=>{
 const sign=t.map(([x,z],i)=>{const [a,b]=t[(i+1)%3]!;return (a!-x!)*(p[1]!-z!)-(b!-z!)*(p[0]!-x!);});
 return sign.every(x=>x>=-.014)||sign.every(x=>x<=.014);
};
describe("east cabin link",()=>{
 it("retains the existing blue-owner plan and palette without drawing it again in the new layer",()=>{
  expect(new Set(cards.map(t=>t.id)).size).toBe(2); expect(Object.keys(bounds).sort()).toEqual(["x8-z8","x9-z8"]);
  const s=new Survey("near");expect(draw(s)).toBe(1);
  expect(mesh(s).some(p=>p.name.includes(".4625803333."))).toBe(false);blue.place(s,"panorama");
  const roof=mesh(s).filter(q=>q.name.includes(".4625803333.")&&q.name.endsWith(".roof")).flatMap(q=>q.p);
  expect(roof).toHaveLength(6);expect(roof.every(([,y])=>y===3)).toBe(true);
  expect(new Set(roof.map(([x,,z])=>String([Math.round(x*100),Math.round(z*100)])))).toEqual(new Set(legacy.parts[0]!.polys[0]!.rings[0]!.map(String)));
  expect(mesh(s).some(p=>p.name.endsWith(".lightOuterLeaf1"))).toBe(true);
 });
 it("does not leave holes in either source corridor or its narrow archived tile seam",()=>{
  const width=Object.values(data.cells).flatMap(d=>d.sourceTrack);
  const ax=Object.values(data.sources).map(a=>a.axis);
  for(const s of ax)for(let j=1;j<s.length;j++){
   const a=s[j-1]!,b=s[j]!;
   for(let i=0;i<8;i++){
    const p=a.map((v,k)=>v+(b[k]!-v)*i/8);expect(width.some(t=>contains(t,p))).toBe(true);
   }
  }
  const [...ends]=Object.values(data.sources).filter(r=>r.id==="19501510");expect(ends).toHaveLength(2);
  expect(width.some(t=>contains(t,[893.45,782.36186]))).toBe(true);
 });
 it("keeps the light cabin roof and reduces repeat geometry across Near, Mid and Far",()=>{
  const counts=[];
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);draw(s);blue.place(s,"panorama");
   const roofs=mesh(s).filter(p=>p.name.includes(".6985070910.")&&p.name.endsWith(".roof")).flatMap(p=>p.p);
   expect(roofs).toHaveLength(6);expect(roofs.every(p=>p[1]===3)).toBe(true);
   counts.push(s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0));
  }
  expect(counts[0]).toBeGreaterThan(counts[1]!);expect(counts[1]).toBeGreaterThan(counts[2]!);
 });
});
