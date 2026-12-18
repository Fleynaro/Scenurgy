import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNortheastMulyankaCrossing as draw,mulyankaCrossingEvidence as ref} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-crossing";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/source.json";
describe("signed northeast Mulyanka crossing",()=>{
 it("ties the east source end to the surveyed footway without changing any road IDs",()=>{
  expect(ref.signedRoad).toBe("20345640");
  expect(source.axes.filter(a=>a.src.id===ref.signedPath).some(a=>a.points.some(p=>Math.hypot(p[0]!-ref.east[0],p[1]!-ref.east[1])<.000015))).toBe(true);
 });
 it("renders seven paint-only markings in one cell with the 1:1 centreline and no geometry beyond its signed endpoints",()=>{
  expect(draw(new Survey("near"),"x11-z14")).toBe(0);
  const a=new Survey("near");expect(draw(a,"x11-z13")).toBe(7);
  const {west:w,east:e}=ref,dx=e[0]-w[0],dz=e[1]-w[1],l=Math.hypot(dx,dz);
  let faces=0;
  for(const m of a.model().meshes){
   faces+=m.indices.length/3;
   for(let p=0;p<m.positions.length;p+=3){
    const x=m.positions[p]!-w[0],z=m.positions[p+2]!-w[1];
    expect((x*dx+z*dz)/l).toBeGreaterThanOrEqual(2.18);
    expect((x*dx+z*dz)/l).toBeLessThanOrEqual(l);
    expect(m.positions[p+1]).toBeCloseTo(.039);
   }
  }
  expect(faces).toBe(14);
 });
});