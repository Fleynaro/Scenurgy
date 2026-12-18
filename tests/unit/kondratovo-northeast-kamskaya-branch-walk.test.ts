import {describe,expect,it} from "vitest";
import {Survey,type LOD,type XZ} from "../../asset-packs/real-cities/construction/observed-model";
import {branchArchiveAxis,branchDriveAxis,branchRailRuns,branchWalkEvidence,branchWalkJoin,drawNortheastKamskayaBranchWalk,northeastBranchWalkCells} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/northeast-kamskaya-branch-walk";
import {northeastFrontageRails} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/northeast-kamskaya-frontage";
import {publicTurnKerbPaths} from "../../asset-packs/real-cities/perm/kondratovo/chunks/northeast-public-edges";
import archived from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/archive-inventory.json";

function scan(lod:LOD="near",cell?:string){
 const s=new Survey(lod),n=drawNortheastKamskayaBranchWalk(s,cell),d=s.model();
 return {n,faces:d.meshes.flatMap(m=>(m.surfaces??[]).map(r=>({...r,ix:Array.from(m.indices.subarray(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>
   [m.positions[i*3]!,m.positions[i*3+1]!,m.positions[i*3+2]!] as const)})))};
}
const deck=(d:ReturnType<typeof scan>)=>d.faces.filter(f=>f.part.endsWith(".pavement"));
const measure=(pieces:ReturnType<typeof deck>)=>pieces.flatMap(x=>x.ix).reduce((sum,p,i,z)=>{
 if(i%3!==0)return sum;
 const q=z[i+1]!,r=z[i+2]!;
 return sum+Math.abs((q[0]-p[0])*(r[2]-p[2])-(q[2]-p[2])*(r[0]-p[0]))*.5;
},0);
const pts=(d:ReturnType<typeof scan>,suffix:string)=>d.faces.filter(f=>f.part.includes(suffix)).flatMap(f=>f.ix);
function dist(p:XZ,line:readonly XZ[]){
 let v=Infinity;
 for(let i=1;i<line.length;i++){
  const [a,b]=[line[i-1]!,line[i]!],x=b[0]-a[0],z=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*z)/(x*x+z*z)));
  v=Math.min(v,Math.hypot(p[0]-a[0]-t*x,p[1]-a[1]-t*z));
 }
 return v;
}

describe("source-aligned public branch sidewalk and rail in Kondratovo",()=>{
 it("takes the verified 7678982 center line verbatim and reuses the turn's last curb and post",()=>{
  const existing=archived.streets.find(s=>s.id===branchWalkEvidence.road&&s.kind==="road")!;
  expect(existing.cls).toBe("7");
  expect(existing.lines?.[0]?.map(p=>p.map(x=>x/100))).toEqual(branchArchiveAxis);
  expect(archived.streets.some(s=>s.id===branchWalkEvidence.drive&&s.kind==="road")).toBe(true);
  expect(new Set(branchWalkEvidence.stations).size).toBeGreaterThanOrEqual(5);
  expect(branchWalkJoin).toEqual(publicTurnKerbPaths()[1]!.at(-1));
  expect(branchRailRuns[0]![0]).toMatchObject({
   p:northeastFrontageRails.find(x=>x.id==="southArc")!.stations.at(-1),previous:true,
  });
  const a=scan();
  expect(a.faces.some(f=>f.part.endsWith("section0.post0"))).toBe(false);
  expect(a.faces.some(f=>f.part.endsWith("section0.frame1.top"))).toBe(true);
 });
 it("keeps the documented through access open including the rail gap",()=>{
  const a=scan(),route=pts(a,".kerb"),core=deck(a).flatMap(r=>r.ix);
  expect(measure(deck(a))).toBeGreaterThan(110);
  const overlapMeasure=(set:readonly(readonly[number,number,number])[])=>Math.min(...set
   .filter(p=>p[0]>270.8&&p[1]>.048).map(p=>dist([p[0],p[2]],branchDriveAxis)));
  expect(overlapMeasure([...route,...core])).toBeGreaterThan(2.11);
  const ramp=a.faces.filter(x=>x.part.endsWith(".flushApron"));
  expect(measure(ramp)).toBeGreaterThan(.1);
  expect(measure(ramp)).toBeLessThan(9);
  expect(ramp.every(f=>f.ix.every(p=>Math.abs(p[1]-.0265)<1e-6))).toBe(true);
  expect(Math.min(...branchRailRuns.flatMap(run=>run.map(x=>dist(x.p,branchDriveAxis))))).toBeGreaterThan(5.5);
  expect(branchRailRuns[0]!.at(-1)!.station).toBe(branchWalkEvidence.railBreak[0]);
  expect(branchRailRuns[1]![0]!.station).toBe(branchWalkEvidence.railBreak[1]);
  expect(Math.min(...core.filter(p=>p[0]>271.4).map(p=>dist([p[0],p[2]],branchArchiveAxis)))).toBeGreaterThan(3.35);
 });
 it("clips the deck through three cells, with no double painted area and single ownership of rail spans",()=>{
  expect([...northeastBranchWalkCells].sort()).toEqual(["x2-z1","x3-z1","x3-z2"]);
  const whole=scan(),z=[...northeastBranchWalkCells].map(k=>[k,scan("near",k)] as const);
  expect(z.reduce((n,[,d])=>n+measure(deck(d)),0)).toBeCloseTo(measure(deck(whole)),2);
  expect(z.reduce((n,[,d])=>n+d.n,0)).toBe(whole.n);
  for(const [cell,d] of z){
   const [,x,n]=cell.match(/^x(\d+)-z(\d+)$/u)!;
   for(const p of deck(d).flatMap(f=>f.ix)){
    if(p[0]<96*Number(x)-.0001||p[0]>96*(Number(x)+1)+.0001||p[2]<96*Number(n)-.0001||p[2]>96*(Number(n)+1)+.0001)
      throw Error("Tread crossed a loaded-cell edge");
   }
  }
  expect(scan("near","x2-z2").faces).toHaveLength(0);
  expect(pts(scan("near"),".crossA").length).toBeGreaterThan(0);
  expect(pts(scan("far"),".crossA")).toHaveLength(0);
  expect(pts(scan("far"),".top").length).toBe(pts(scan("near"),".top").length);
 });
});
