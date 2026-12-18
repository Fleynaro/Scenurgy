import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing,northwestHousing,drawNorthwestHousingOverview} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {krasavinskayaWestPavilionFaces,krasavinskayaWhitePavilion,drawKrasavinskayaWhitePavilion,paintKrasavinskayaWestPavilionFace} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/observed-krasavinskaya-west-pavilion-front";
import {krasavinskayaNorthFacades} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing/krasavinskaya-court-facades";

type Wall=Parameters<typeof paintKrasavinskayaWestPavilionFace>[3];
const lods=["near","mid","far"] as const;
const faces=Object.keys(krasavinskayaWestPavilionFaces);
const groups=new Set(faces.map(k=>k.split(".")[0]!));
const pavilion=krasavinskayaWhitePavilion.id;
describe("Krasavinskaya west fronts and four-corner pale pavilion",()=>{
 it("binds seven untouched residential source planes and one exact pavilion shell",()=>{
  expect(faces).toEqual(["1562720954.7","1562720954.8","1562720955.0","1562720955.2","1562720955.4","1562720955.6","1562720955.8"]);
  const q=northwestHousing[pavilion]!;
  expect(q.owner).toBe("x9-z14");
  expect(q.source).toEqual([["15/21491/9900",326,"4123370382",3]]);
  expect(q.walls).toHaveLength(4);
  for(const key of faces)expect(krasavinskayaNorthFacades[key]).toBeUndefined();
 });
 it.each(lods)("%s keeps loggia treatment within the exact wall and attached normal offset",lod=>{
  for(const key of faces){
   const [id,i]=key.split(".") as [string,string],h=northwestHousing[id]!,w=h.walls[+i] as unknown as Wall;
   const [lo,hi,x,z,X,Z]=w,l=Math.hypot(X-x,Z-z),dx=(X-x)/l,dz=(Z-z)/l;
   const o=[x,z] as const,s=new Survey(lod);
   expect(paintKrasavinskayaWestPavilionFace(s,id,+i,w,o)).toBe(true);
   const p=s.model(),parts=p.meshes.flatMap(m=>m.surfaces??[]).map(t=>t.part);
   expect(parts.some(t=>/door|entrance|path|road/.test(t))).toBe(false);
   for(const m of p.meshes)for(let q=0;q<m.positions.length;q+=3){
    const u=m.positions[q]!,y=m.positions[q+1]!,v=m.positions[q+2]!;
    expect(y).toBeGreaterThanOrEqual(lo);expect(y).toBeLessThanOrEqual(hi);
    expect(u*dx+v*dz).toBeGreaterThan(-1e-5);expect(u*dx+v*dz).toBeLessThan(l+1e-5);
    expect(u*dz-v*dx).toBeGreaterThan(-1e-5);
    expect(u*dz-v*dx).toBeLessThan(lod==="near"?.696:lod==="mid"?.40:.053);
   }
  }
 });
 it.each(lods)("%s uses the existing signed rectangle and a shed rise, never an additional pavilion",lod=>{
  const g=northwestHousing[pavilion]!,s=new Survey(lod),o=[g.bounds[0],g.bounds[1]] as const;
  expect(drawKrasavinskayaWhitePavilion(s,pavilion,g.walls as unknown as Wall[],o)).toBe(true);
  const a=s.model();
  expect(a.meshes.flatMap(m=>m.surfaces??[]).some(t=>t.part.endsWith(".roof"))).toBe(true);
  const roof=a.meshes.find(m=>m.material==="real-cities:weatheredAnthraciteRoof")!;
  expect(Math.max(...roof.positions.filter((_,i)=>i%3===1))).toBeCloseTo(3.56,6);
  for(const [x,z] of g.walls.map(w=>[w[2]!-o[0],w[3]!-o[1]])){
   expect(roof.positions.some((p,i)=>i%3===0&&Math.abs(p-x!)<1e-6&&Math.abs(roof.positions[i+2]!-z!)<1e-6)).toBe(true);
  }
  expect(a.meshes.flatMap(m=>m.surfaces??[]).some(t=>/gate|access|door|fence/.test(t.part))).toBe(false);
 });
 it("keeps historical roofs for residential owners and omits the detailed pavilion in top framing",()=>{
  const s=new Survey("mid"),v=new Survey("far");
  for(const cell of new Set([...groups,pavilion].map(id=>northwestHousing[id]!.owner)))drawNorthwestHousing(s,cell);
  drawNorthwestHousingOverview(v);
  const detailed=s.model().meshes.flatMap(m=>m.surfaces??[]).map(t=>t.part);
  const overview=v.model().meshes.flatMap(m=>m.surfaces??[]).map(t=>t.part);
  for(const id of groups)expect(detailed).toContain("kondratovo.archive.northwest.b"+id+".roof");
  expect(detailed).toContain("kondratovo.krasavinskaya.whitePavilion.b"+pavilion+".roof");
  expect(detailed).not.toContain("kondratovo.archive.northwest.b"+pavilion+".roof");
  expect(overview).toContain("kondratovo.archive.northwest.b"+pavilion+".roof");
 });
});