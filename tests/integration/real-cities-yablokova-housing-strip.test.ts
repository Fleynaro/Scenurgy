import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawYablokovaHousingStrip as draw,yablokovaHousingCellBounds as bounds,yablokovaHousingStrip as owners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-housing-strip/index";
import {surveyHome} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-housing-strip/survey-home";

const area=(p:readonly(readonly number[])[])=>Math.abs(p.reduce((a,b,i)=>{const n=p[(i+1)%p.length]!;return a+b[0]!*n[1]!-b[1]!*n[0]!;},0))/2;
const count=(s:Survey)=>s.model().meshes.reduce((sum,m)=>sum+m.indices.length/3,0);
describe("Yablokova archived housing strip",()=>{
 it("preserves five independent owners with exact parts, heights, and page refs",()=>{
  expect(owners.map(o=>[o.source.id,o.source.parts.map(p=>p.heightM)])).toEqual([
   ["1562720968",[27]],["1562720972",[21]],["4556209091",[48,36,27,48]],["5650946687",[48]],["6013127916",[48]],
  ]);
  const refs=[];
  for(const {source} of owners)for(const p of source.parts)for(const f of p.fragments){
   refs.push(f.tile+"#"+f.index);expect(f.vectorSha256).toMatch(/^[a-f0-9]{64}$/);
   for(const g of f.polygons)expect(g.top.reduce((a,t)=>a+area(t.map(i=>g.ring[i]!)),0)).toBeCloseTo(area(g.ring),6);
  }
  expect(refs.sort()).toEqual(["15/21491/9901#565","15/21491/9901#844","15/21492/9901#1255","15/21492/9901#1286","15/21492/9901#1287","15/21492/9901#1288","15/21492/9901#1298","15/21492/9901#1301","15/21492/9901#1302"]);
 });
 it("keeps vertices at measured height, with coincident page vertices represented only by their whole-group owner",()=>{
  const combined=new Survey("near");expect(draw(combined)).toBe(5);let cells=0,tri=0;
  for(const [cell,b] of Object.entries(bounds)){
   const d=new Survey("near");cells+=draw(d,cell);tri+=count(d);
   for(const m of d.model().meshes)for(let i=0;i<m.positions.length;i+=3){const x=m.positions[i]!,z=m.positions[i+2]!;
    expect(x).toBeGreaterThanOrEqual(b[0]);expect(x).toBeLessThanOrEqual(b[2]);expect(z).toBeGreaterThanOrEqual(b[1]);expect(z).toBeLessThanOrEqual(b[3]);
   }
  }
  expect(cells).toBe(5);expect(tri).toBe(count(combined));expect(tri).toBeLessThan(1400);
  for(const o of owners){
   const d=new Survey("near");expect(o.place(d,"x100-z100")).toBeUndefined();o.place(d,o.cell);
   const coords=d.model().meshes.flatMap(m=>Array.from(m.positions));
   for(const part of o.source.parts)for(const f of part.fragments)for(const g of f.polygons)for(const [x,z] of g.ring)
    expect(coords.some((v,i)=>i%3===0&&Math.abs(v-x!)<.00014&&coords[i+1]===part.heightM&&Math.abs(coords[i+2]!-z!)<.00014)).toBe(true);
   expect(o.card.build({lod:"near"}).meshes.reduce((a,m)=>a+m.indices.length/3,0)).toBe(count(d));
  }
 });
 it("has no walls at invented archive seams and emits only a flat marker when elevation is absent",()=>{
  const o=owners[0],s=new Survey("far");o.place(s);
  const codes=s.model().meshes.flatMap(m=>(m.surfaces??[]).map(p=>p.part));expect(codes.some(p=>/entrance|driveway|road|person|vehicle/i.test(p))).toBe(false);
  const wallCount=o.source.parts.flatMap(p=>p.fragments.flatMap(f=>f.physicalWallRuns)).reduce((n,r)=>n+r.length-1,0);
  expect(codes.filter(p=>p.includes(".wall.")).length).toBe(wallCount);
  const unsupported=surveyHome({...o.source,parts:o.source.parts.map(p=>({...p,heightM:null}))}),d=new Survey("near");unsupported.place(d);
  for(const m of d.model().meshes)for(let i=1;i<m.positions.length;i+=3)expect(m.positions[i]).toBeCloseTo(.013,6);
 });
});