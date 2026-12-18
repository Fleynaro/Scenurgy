import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawLowerVodoprovodnayaCourt as draw,lowerVodoprovodnayaCourtBounds as bounds,lowerVodoprovodnayaCourtEvidence as evidence,lowerVodoprovodnayaCourtCards as cards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-vodoprovodnaya-court";
import northSource from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-vodoprovodnaya-court/g1724529380.json";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-vodoprovodnaya-court/court.generated.json";
const names=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(p=>p.part));
const max=(s:Survey)=>Math.max(...s.model().meshes.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1)));
const tris=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
const dot=(a:number[],b:number[],p:number[])=>(b[0]!-a[0]!)*(p[1]!-a[1]!)-(b[1]!-a[1]!)*(p[0]!-a[0]!);
const covered=([a,b,c]:number[][],p:number[],eps=0)=>{
 const d=[dot(a!,b!,p),dot(b!,c!,p),dot(c!,a!,p)];return d.every(x=>x>=-eps)||d.every(x=>x<=eps);
};
describe("Lower Vodoprovodnaya court, exact archive geometry",()=>{
 it("streams each building in the correct cell with an unaltered top and useful Near/Mid/Far",()=>{
  expect(Object.keys(bounds).sort()).toEqual(["x2-z2","x2-z3","x3-z2","x3-z3"]);
  expect(new Set(cards.map(p=>p.id)).size).toBe(3);
  for(const [cell,h,key] of [["x2-z3",27,"northLoggiaGlass"],["x3-z2",27,"longEasternLoggiaGlass"],["x3-z3",3,"identifiedPaleLeaf"]] as const){
   const budgets=[];
   for(const lod of ["near","mid","far"] as const){
    const p=new Survey(lod),a=new Survey(lod);draw(p,cell);draw(a,cell,"archive");
    expect(max(p)).toBeCloseTo(h,4);expect(max(a)).toBeCloseTo(h,4);
    expect(names(p).some(n=>n.includes(key))).toBe(true);expect(names(a).some(n=>n.includes(key))).toBe(false);
    budgets.push(tris(p));
   }
   expect(budgets[0]!).toBeGreaterThan(budgets[1]!);expect(budgets[1]!).toBeGreaterThan(budgets[2]!);
  }
 });
 it("keeps all four known anchor positions without treating unseen entries as surveyed ramps",()=>{
  expect(Object.keys(evidence.entrances).sort()).toEqual(["2052172","2052173","2052176","2052177"]);
  const s=new Survey("mid");draw(s);
  for(const id of Object.keys(evidence.entrances))expect(names(s).filter(k=>k.endsWith("mappedCourtEntry"+id+".leaf"))).toHaveLength(1);
  expect(names(s).filter(k=>k.endsWith(".landing"))).toHaveLength(2);
  // A shallow rail crosses neither door nor walking gap.
  const ring=northSource.parts[0]!.polys[0]!.rings[0]!,m=s.model().meshes;
  for(const id of ["2052172","2052173"] as const){
   const {edge,alongM}=evidence.entrances[id],a=ring[edge]!,b=ring[(edge+1)%ring.length]!,dx=b[0]!-a[0]!,dz=b[1]!-a[1]!,L=Math.hypot(dx,dz);
   const railRange=m.flatMap(q=>(q.surfaces??[]).filter(k=>k.part.includes("mappedCourtEntry"+id+".sideRail")).map(k=>{
    const v=Array.from(q.indices.slice(k.firstIndex,k.firstIndex+k.indexCount)).map(i=>
     ((q.positions[i*3]!-a[0]!/100)*dx+(q.positions[i*3+2]!-a[1]!/100)*dz)/L);
    return [Math.min(...v),Math.max(...v)];
   }));
   expect(railRange).toHaveLength(2);
   expect(railRange.every(([lo,hi])=>hi!<alongM-.80||lo!>alongM+.80)).toBe(true);
  }
  expect(evidence.approximateApproachM2).toBeGreaterThan(15);expect(evidence.green.id).toBe("4708296");
  expect(draw(new Survey("near"),"x1-z2")).toBe(0);
 });
 it("keeps the original source axis inside the joined road footprint over each tile",()=>{
  const geometry=Object.values(data.cells).flatMap(d=>d.road);
  for(const line of Object.values(data.roadSources)){
   for(let j=1;j<line.axis.length;j++){
    const a=line.axis[j-1]!,b=line.axis[j]!;
    for(let i=0;i<=10;i++){
     const t=i/10,p=[a[0]!+t*(b[0]!-a[0]!),a[1]!+t*(b[1]!-a[1]!)];
     expect(geometry.some(v=>covered(v,p,.020))).toBe(true);
    }
   }
  }
 });
});
