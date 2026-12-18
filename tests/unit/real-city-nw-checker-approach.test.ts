import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestCheckerApproach as draw,northwestCheckerEvidence as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/northwest-checker-approach";
import {geoPoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
const k=Math.PI/180;
function area(s:Survey){
 let n=0;for(const m of s.model().meshes)for(let i=0;i<m.indices.length;i+=3){
 const a=m.indices[i]!*3,b=m.indices[i+1]!*3,c=m.indices[i+2]!*3,p=m.positions;
 n+=Math.abs((p[b]!-p[a]!)*(p[c+2]!-p[a+2]!)-(p[c]!-p[a]!)*(p[b+2]!-p[a+2]!))*.5;
 }return n;
}
describe("NW photographed public road checker paint",()=>{
 it("recovers both approaches from opposite viewpoints within the recorded endpoint uncertainty",()=>{
  expect(new Set(e.stations.map(s=>s.id)).size).toBe(2);
  const sol=e.bands.flat();for(const [i,s] of e.stations.entries()){
   const [x,z]=geoPoint(s.lon,s.lat),f=392/Math.tan(s.hfov*k/2),p=s.pitch*k,a=s.yaw*k;
   for(const [j,[px,py]]of s.paint.entries()){
    const u=(px+.5-392)/f,v=(239.5-py)/f,forward=Math.cos(p)-v*Math.sin(p),down=-Math.sin(p)-v*Math.cos(p),h=e.fitEyeHeightsM[i]!;
    const obs=[x+h*(Math.sin(a)*forward+Math.cos(a)*u)/down,z+h*(Math.cos(a)*forward-Math.sin(a)*u)/down];
    expect(Math.hypot(obs[0]!-sol[j]![0],obs[1]!-sol[j]![1])).toBeLessThan(.65);
   }
  }
 });
 it("splits paint exactly once at 96m and keeps each patch inside the archive asphalt",()=>{
  for(const lod of ["near","mid","far"] as const){
   const whole=new Survey(lod),south=new Survey(lod),north=new Survey(lod),outside=new Survey(lod);
   const full=draw(whole);expect(full).toBeGreaterThan(22);expect(full).toBeLessThanOrEqual(32);
   expect(draw(south,"x-3-z0")).toBeGreaterThan(0);expect(draw(north,"x-3-z1")).toBeGreaterThan(0);expect(draw(outside,"x0-z0")).toBe(0);
   expect(area(whole)).toBeGreaterThan(.9);expect(area(south)+area(north)).toBeCloseTo(area(whole),4);
   for(const [half,ss] of [south,north].entries())for(const m of ss.model().meshes){
    expect(m.surfaces?.every(t=>t.part.startsWith("nw.speedTable3495268."))).toBe(true);
    for(let i=0;i<m.positions.length;i+=3){const x=m.positions[i]!,y=m.positions[i+1]!,z=m.positions[i+2]!;
     expect(y).toBeCloseTo(.033,4);expect(half===0?z<=96.00003:z>=95.99997).toBe(true);
     for(const [j,a]of e.axis.slice(0,-1).entries()){const b=e.axis[j+1]!,dx=b[0]-a[0],dz=b[1]-a[1];
      expect(Math.abs(dx*(z-a[1])-dz*(x-a[0]))/Math.hypot(dx,dz)).toBeLessThan(3.141);}
    }
   }
  }
 });
});
