import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNortheastPublicEdges as draw,northeastPublicEdges as sites,northeastPublicEdgeCells as cells,northeastUnpaintedReviewedAxes} from "../../asset-packs/real-cities/perm/kondratovo/chunks/northeast-public-edges";
import south from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x2-z1.json";
import north from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x2-z2.json";
import kiosk1 from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x3-z-1.json";
import kiosk2 from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x3-z0.json";
const source=[...south.tiles,...north.tiles,...kiosk1.tiles,...kiosk2.tiles].flatMap(t=>t.streets as unknown as {id:string;kind:string;cls:string;lines?:number[][][]}[]);
function nearest(axis:readonly(readonly number[])[],x:number,z:number){
 let min=Infinity;
 for(let i=1;i<axis.length;i++){
  const p=axis[i-1]!,q=axis[i]!,a=p[0]!,b=p[1]!,dx=q[0]!-a,dz=q[1]!-b;
  const u=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)));
  if(Number.isFinite(u))min=Math.min(min,Math.hypot(x-a-dx*u,z-b-dz*u));
 }
 return min;
}
function vertices(d:Survey,find="",cb?:(part:string,x:number,y:number,n:number)=>void){
 let area=0,num=0;
 for(const m of d.model().meshes)for(const r of m.surfaces??[]){
  if(!r.part.includes(find))continue;
  const p=m.positions,k=m.indices;
  for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
   const a=k[i]!*3,b=k[i+1]!*3,c=k[i+2]!*3;
   num+=3;
   area+=.5*Math.abs((p[b]!-p[a]!)*(p[c+2]!-p[a+2]!)-(p[b+2]!-p[a+2]!)*(p[c]!-p[a]!));
   for(const at of [a,b,c])cb?.(r.part,p[at]!,p[at+1]!,p[at+2]!);
  }
 }
 return {area,num};
}
describe("NE public position-preserving junction detailing",()=>{
 it("ties every pin and width to an actual archived road and uses independent observations",()=>{
  for(const s of sites){
   expect(s.witnesses.length).toBeGreaterThanOrEqual(2);
   for(const f of s.roads){
    const t=source.filter(x=>x.id===f.id&&x.kind==="road");expect(t.length).toBeGreaterThan(0);
    expect(f.halfWidthM).toBe(t[0]!.cls==="6"?3.7:t[0]!.cls==="7"?3.25:2.1);
    const lines=t.flatMap(r=>(r.lines??[]).map(l=>l.map(p=>[p[0]!/100,p[1]!/100])));
    for(const [x,z] of f.path)expect(Math.min(...lines.map(l=>nearest(l,x,z)))).toBeLessThan(.008);
   }
  }
 });
 it("keeps all raised walking corners out of through-traffic; uses only a feathered skirt at the pavilion",()=>{
  const d=new Survey("near");draw(d);
  for(const s of sites){
   const {area,num}=vertices(d,s.id,(part,x,y,z)=>{
    const lane=Math.min(...s.roads.map(r=>nearest(r.path,x,z)-r.halfWidthM));
    if(part.endsWith(".kerb")||part.endsWith(".paving"))expect(lane).toBeGreaterThan(.014);
    else expect(y).toBeLessThanOrEqual(.034);
   });
   expect(num).toBeGreaterThan(40);expect(area).toBeGreaterThan(10);
  }
  expect(vertices(d,"kioskWornApron.edge0.kerb").num).toBe(0);
  expect(vertices(d,"kioskWornApron.edge0.gravel").num).toBeGreaterThan(18);
 });
 it("connects both rounded aprons to the already paved inside junction and identifies only the observed unpainted axis",()=>{
  const d=new Survey("near");draw(d);
  for(const s of sites.filter(q=>q.material==="asphalt")){
   let originHits=0;
   vertices(d,s.id,(part,x,_y,z)=>{
    if(part.endsWith(".asphalt")&&Math.hypot(x-s.inside[0],z-s.inside[1])<.00015)originHits++;
   });
   expect(originHits).toBeGreaterThan(12);
  }
  expect([...northeastUnpaintedReviewedAxes]).toEqual(["734605"]);
  expect(source.some(x=>x.id==="734605"&&x.kind==="crossing")).toBe(true);
 });
 it("only emits in four owner cells and conserves constructed surface area at ENU Z=0",()=>{
  for(const lod of ["near","mid","far"] as const){
   const whole=new Survey(lod),other=new Survey(lod);draw(whole,undefined);expect(draw(other,"x4-z0")).toBe(0);
   let a=0;
   for(const cell of cells){
    const d=new Survey(lod),m=/x(-?\d+)-z(-?\d+)/.exec(cell)!;draw(d,cell);
    const lo=96*Number(m[1]),bot=96*Number(m[2]);
    const v=vertices(d,"",(_,x,_y,n)=>{expect(x).toBeGreaterThanOrEqual(lo-.0001);expect(x).toBeLessThanOrEqual(lo+96.0001);
      expect(n).toBeGreaterThanOrEqual(bot-.0001);expect(n).toBeLessThanOrEqual(bot+96.0001);});
    expect(v.num).toBeGreaterThan(0);a+=v.area;
   }
   expect(a).toBeCloseTo(vertices(whole).area,2);
  }
 });
});
