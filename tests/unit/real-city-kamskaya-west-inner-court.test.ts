import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKamskayaWestInnerCourt as draw,kamskayaWestInnerCourtCards as cards,kamskayaWestInnerCourtEvidence as evidence,kamskayaWestInnerCourtBounds as bounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/kamskaya-west-inner-court";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/kamskaya-west-inner-court/grounds.generated.json";
const mesh=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>({name:r.part,
 p:Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>[m.positions[i*3]!,m.positions[i*3+1]!,m.positions[i*3+2]!] as const)})));
const contains=(t:number[][],p:number[])=>{
 const sign=t.map(([x,z],i)=>{const [a,b]=t[(i+1)%3]!;return (a!-x!)*(p[1]!-z!)-(b!-z!)*(p[0]!-x!);});
 return sign.every(x=>x>=-.014)||sign.every(x=>x<=.014);
};
describe("Kamskaya western inner court",()=>{
 it("draws independently owned buildings once and joins only their existing tile seams",()=>{
  expect(new Set(cards.map(t=>t.id)).size).toBe(2); expect(bounds["x2-z4"]).toBeDefined();
  const actual=new Survey("near");expect(draw(actual,"x2-z4")).toBe(2);expect(draw(new Survey("near"),"x2-z3")).toBe(0);
  const a=mesh(actual);
  for(const [id,h] of [["105865500",9],["105875579",6]] as const){
   for(const dir of ["east","west"])expect(a.filter(x=>x.name.includes("."+id+"-"+dir+".")&&x.name.endsWith(".roof")).flatMap(x=>x.p).every(p=>p[1]===h)).toBe(true);
   const patch=a.filter(q=>q.name.endsWith(".seam."+id+".top")).flatMap(q=>q.p);
   expect(patch).toHaveLength(6);expect(patch.every(([x,y])=>y===h&&Math.min(Math.abs(x-243.52),Math.abs(x-243.56))<.00002)).toBe(true);
  }
 });
 it("projects all three surveyed entrance points onto their wall edges and preserves road/pedestrian continuity",()=>{
  const s=new Survey("mid");draw(s);
  for(const d of evidence.entrance){
   const pts=mesh(s).filter(q=>q.name.endsWith(".entry"+d.id+".leaf")).flatMap(q=>q.p);
   expect(pts).toHaveLength(6);
   for(const j of [0,2] as const){
    const ext=pts.map(p=>p[j]),mean=(Math.min(...ext)+Math.max(...ext))/2;expect(Math.abs(mean-d.at[j===0?0:1])).toBeLessThan(.21);
   }
  }
  const ground=Object.values(data.cells).flatMap(d=>[...d.road,...("pedestrianLink" in d?d.pedestrianLink??[]:[])]);
  for(const s of Object.values(data.sources))for(let j=1;j<s.axis.length;j++){
   const a=s.axis[j-1]!,b=s.axis[j]!;
   for(let i=1;i<10;i++){
    const p=a.map((v,k)=>v+(b[k]!-v)*i/10);
    if(p[0]!<198.05)continue;expect(ground.some(tri=>contains(tri,p))).toBe(true);
   }
  }
 });
 it("keeps massing and accents with progressively lower LOD decoration",()=>{
  let counts=[];
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);draw(s);
   expect(mesh(s).some(p=>p.name.includes(".salmonPier"))).toBe(true);
   expect(mesh(s).some(p=>p.name.includes(".balcony")&&p.name.endsWith(".fill"))).toBe(true);
   counts.push(s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0));
  }
  expect(counts[0]).toBeGreaterThan(counts[1]!);expect(counts[1]).toBeGreaterThan(counts[2]!);
 });
});
