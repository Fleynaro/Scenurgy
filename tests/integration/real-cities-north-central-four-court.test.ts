import {describe,expect,it} from "vitest";
import upper from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/archive-inventory.json";
import lower from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthCentralFourCourt as draw,fourBallCourt as court,northCentralFourCourtCells as cells} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/north-central-draft/four-court";
const raw=[upper,lower],run=(sel:readonly {key:string,available:boolean}[]=raw,cell?:string,lod:"near"|"mid"|"far"="near")=>{const s=new Survey(lod);draw(s,sel,cell);return s.model();};
type P=readonly [number,number];type M=ReturnType<typeof run>;
const dist=([x,z]:P,a:number[],b:number[])=>{const xx=a[0]!/100,zz=a[1]!/100,dx=b[0]!/100-xx,dz=b[1]!/100-zz;
 const t=Math.max(0,Math.min(1,((x-xx)*dx+(z-zz)*dz)/(dx*dx+dz*dz)));return Math.hypot(x-xx-dx*t,z-zz-dz*t);};
function inside(p:P,ring:number[][]){let yes=false;const x=p[0]*100,y=p[1]*100;
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [u,v]=ring[i]!,[a,b]=ring[j]!;
 if((v!>y)!==(b!>y)&&x<(a!-u!)*(y-v!)/(b!-v!)+u!)yes=!yes;}return yes;}
function footprint(m:M){let area=0;for(const h of m.meshes)for(let k=0;k<h.indices.length;k+=3){const p=h.positions,i=h.indices[k]!*3,j=h.indices[k+1]!*3,l=h.indices[k+2]!*3;
 area+=Math.abs((p[j]!-p[i]!)*(p[l+2]!-p[i+2]!)-(p[l]!-p[i]!)*(p[j+2]!-p[i+2]!))/2;}return area;}
const D=(r:number[][],pt:P)=>Math.min(...r.slice(1).map((b,i)=>dist(pt,r[i]!,b)));
describe("Kondratovo registered residential arms of 10660544",()=>{
 it("leaves all three archived carriageway centrelines, the houses and the crossing walk completely free",()=>{
  const models=run(),lines=raw.flatMap(t=>t.streets.filter(f=>f.id==="10660544").flatMap(f=>f.lines??[])),
   walk=upper.streets.find(f=>f.id==="14217893")!.lines![0]!,houses=raw.flatMap(t=>t.buildings.flatMap(b=>b.parts.flatMap(p=>p.polys.map(s=>s.rings))));
  let spacing=1e3,houseHits:string[]=[],cross=1e3;
  for(const h of models.meshes)for(const t of h.surfaces??[]){for(let i=t.firstIndex;i<t.firstIndex+t.indexCount;i++){
   const j=h.indices[i]!*3;const v:P=[h.positions[j]!,h.positions[j+2]!];
   if(t.part.indexOf("sport")<0)spacing=Math.min(spacing,...lines.map(s=>D(s,v)));cross=Math.min(cross,D(walk,v));
   if(houses.some(r=>inside(v,r[0]!)&&!r.slice(1).some(l=>inside(v,l))))houseHits.push(t.part);
  }}
  expect(spacing).toBeGreaterThan(2.099);expect(cross).toBeGreaterThan(.79);expect([...new Set(houseHits)]).toEqual([]);
  expect(models.meshes.flatMap(h=>h.surfaces??[]).some(t=>/car-body|centerline|centreline|vehicle|gate|paint/i.test(t.part))).toBe(false);
 });
 it("keeps all ground, kerb faces and the one observed goal identical across GIS and gameplay seams",()=>{
  for(const lod of ["near","mid","far"] as const){
   const full=footprint(run(raw,undefined,lod)),tileSum=raw.map(t=>footprint(run([t],undefined,lod))).reduce((a,b)=>a+b,0),
    gameSum=cells.map(k=>footprint(run(raw,k,lod))).reduce((a,b)=>a+b,0),both=raw.flatMap(t=>cells.map(k=>footprint(run([t],k,lod)))).reduce((a,b)=>a+b,0);
   expect(full).toBeGreaterThan(850);for(const split of [tileSum,gameSum,both])expect(split).toBeCloseTo(full,2);
  }
  expect(run([],cells[0]).meshes).toEqual([]);expect(run(raw,"x2-z0").meshes).toEqual([]);
  const has=(m:M)=>m.meshes.flatMap(h=>h.surfaces??[]).some(t=>t.part==="fourcourt.sport.board");
  expect(has(run([upper],cells[1]))).toBe(true);expect(has(run([lower],cells[1]))).toBe(false);expect(has(run(raw,cells[0]))).toBe(false);
 });
 it("uses the registered gap between real lawns instead of covering archived green or adding paint",()=>{
  const polys=raw.flatMap(t=>t.streets.filter(f=>["3873100","2073400","3873442"].includes(f.id)).flatMap(f=>f.polys??[]));
  for(let u=0;u<=16;u++)for(let v=0;v<=12;v++){
   const q=u/16,p=v/12,r=court,w:P=[0,1].map(i=>(1-q)*(1-p)*r[0]![i]!+q*(1-p)*r[1]![i]!+q*p*r[2]![i]!+(1-q)*p*r[3]![i]!) as unknown as P;
   expect(polys.every(g=>!inside(w,g.rings[0]!))).toBe(true);
  }
 });
});