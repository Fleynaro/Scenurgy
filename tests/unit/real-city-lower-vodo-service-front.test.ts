import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawLowerVodoprovodnayaServiceFront as draw,lowerVodoprovodnayaServiceFrontCards as cards,lowerVodoprovodnayaServiceFrontEvidence as geo,lowerVodoprovodnayaServiceFrontBounds as bounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-vodoprovodnaya-service-front";
import red from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-vodoprovodnaya-service-front/g6457019532.source.json";
import ochre from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-vodoprovodnaya-service-front/g6457155362.source.json";
const geometry=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>({
 name:r.part,p:Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).map(j=>[m.positions[3*j]!,m.positions[3*j+1]!,m.positions[3*j+2]!])
})));
describe("lower Vodoprovodnaya service frontage",()=>{
 it("owns both exact cm footprints only once and keeps archive roof heights",()=>{
  expect(cards).toHaveLength(2); expect(Object.keys(bounds)).toEqual(["x6-z5"]);
  const s=new Survey("near");expect(draw(s,"x6-z5")).toBe(2);expect(draw(new Survey("near"),"x6-z6")).toBe(0);
  const a=geometry(s);
  for(const src of [red,ochre]){
   const roof=a.filter(q=>q.name.includes("."+src.id+".")&&q.name.endsWith(".roof")).flatMap(q=>q.p);
   expect(roof).toHaveLength(6);expect(roof.every(([,y])=>y===3)).toBe(true);
   const p=new Set(roof.map(([x,,z])=>String([Math.round(x!*100),Math.round(z!*100)])));
   expect(p).toEqual(new Set(src.parts[0]!.polys[0]!.rings[0]!.map(q=>String(q))));
  }
 });
 it("uses a connected three-segment source approach, separated from the footway rail",()=>{
  const s=new Survey("near");draw(s,undefined,false);
  const a=geometry(s),p=a.filter(q=>q.name.includes("18979912"));expect(p).toHaveLength(3);
  for(let i=1;i<3;i++) expect(p[i-1]!.p.filter(v=>p[i]!.p.some(q=>String(q)===String(v))).length).toBeGreaterThanOrEqual(2);
  for(const [x,z] of geo.driveway.axis)expect(p.some(q=>q.p.some((v,i)=> q.p.some((w,j)=>i!==j&&Math.hypot((v[0]!+w[0]!)/2-x,(v[2]!+w[2]!)/2-z)<.001)))).toBe(true);
  const {origin:a0,through:b0,widthM}=geo.existingWalk,dx=b0[0]-a0[0],dz=b0[1]-a0[1],L=Math.hypot(dx,dz);
  const lines=a.filter(q=>q.name.includes(".guard.")).flatMap(q=>q.p);
  expect(Math.min(...lines.map(([x,,z])=>((x!-a0[0])*dz-(z!-a0[1])*dx)/L))).toBeGreaterThan(widthM/2+.5);
  expect(Math.min(...lines.map(([x,,z])=>((x!-a0[0])*dx+(z!-a0[1])*dz)/L))).toBeGreaterThan(10);
 });
 it("retains the big accents across LOD and reduces only small seams and guard braces",()=>{
  const outputs=[];
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);draw(s);
   expect(geometry(s).some(q=>q.name.endsWith(".redBand"))).toBe(true);
   outputs.push(s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0));
  }
  expect(outputs[0]).toBeGreaterThan(outputs[1]!);expect(outputs[1]).toBeGreaterThan(outputs[2]!);
 });
});
