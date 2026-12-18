import {describe,expect,it,vi} from "vitest";
import {Survey,type XYZ} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing,northwestHousing,drawNorthwestHousingOverview} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawKrasavinskayaTurquoiseRoof,krasavinskayaTurquoiseEvidence,paintKrasavinskayaTurquoiseWall} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/observed-krasavinskaya-turquoise-houses";

type Wall=Parameters<typeof paintKrasavinskayaTurquoiseWall>[3];
type P=readonly [number,number];
const area=(a:P,b:P,c:P)=>((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]))/2;
const enu=(a:XYZ):P=>[a[0],a[2]];
const lods=["near","mid","far"] as const;
const ids=Object.keys(krasavinskayaTurquoiseEvidence) as (keyof typeof krasavinskayaTurquoiseEvidence)[];
describe("Krasavinskaya observed hipped house and low gable",()=>{
 it.each(lods)("%s spans each exact signed owner plan without overlapping facets or changing the archive plate",(lod)=>{
  for(const id of ids){
   const q=northwestHousing[id]!,p=krasavinskayaTurquoiseEvidence[id],w=q.walls as unknown as Wall[];
   expect(q.owner).toBe("x9-z15");
   expect(q.source.map(x=>[x[0],x[1]])).toEqual(p.source);
   expect(q.source.every(x=>x[3]===3)).toBe(true);
   const s=new Survey(lod),spy=vi.spyOn(s,"tri");
   expect(drawKrasavinskayaTurquoiseRoof(s,id,w,[0,0])).toBe(true);
   const triangles=spy.mock.calls.filter(t=>t[0].endsWith(".roof")).map(t=>[t[3],t[4],t[5]] as const);
   const cap=q.tops.reduce((a,[,x,z,X,Z,u,v])=>a+Math.abs(area([x!,z!],[X!,Z!],[u!,v!])),0);
   expect(triangles).toHaveLength(id==="1580102954"?16:4);
   const projection=triangles.reduce((count,[a,b,c])=>count+area(enu(a),enu(b),enu(c)),0);
   expect(projection).toBeCloseTo(cap,7);
   expect(triangles.every(([a,b,c])=>area(enu(a),enu(b),enu(c))>0)).toBe(true);
   expect(Math.max(...triangles.flat().map(p=>p[1]))).toBe(p.ridge);
   expect(Math.min(...triangles.flat().map(p=>p[1]))).toBe(3);
   for(const [x,y,z] of triangles.flat()){
    expect(x).toBeGreaterThanOrEqual(q.bounds[0]); expect(x).toBeLessThanOrEqual(q.bounds[2]);
    expect(z).toBeGreaterThanOrEqual(q.bounds[1]); expect(z).toBeLessThanOrEqual(q.bounds[3]);
    expect(y).toBeLessThanOrEqual(p.ridge);
   }
   for(const [, ,x,z,X,Z] of w){
    const same=(a:P,b:P)=>Math.hypot(a[0]-b[0],a[1]-b[1])<1e-8;
    const edge=(a:P,b:P)=>triangles.some(([p,q,r])=>[[p,q],[q,r],[r,p]].some(t=>t[0]&&t[1]&&((same(enu(t[0]),a)&&same(enu(t[1]),b))||(same(enu(t[1]),a)&&same(enu(t[0]),b)))));
    const a:P=[x,z],b:P=[X,Z],m:P=[(x+X)/2,(z+Z)/2];
    expect(edge(a,b)||(edge(a,m)&&edge(m,b))).toBe(true);
   }
  }
 });
 it("matches the two observed material treatments without inventing access or rear windows",()=>{
  for(const id of ids){
   const q=northwestHousing[id]!,p=krasavinskayaTurquoiseEvidence[id],s=new Survey("near");
   for(const [i,w] of (q.walls as unknown as Wall[]).entries()){
    const out=new Survey("near");
    expect(paintKrasavinskayaTurquoiseWall(out,id,i,w,[0,0])).toBe(true);
    const parts=out.model().meshes.flatMap(m=>m.surfaces??[]).map(t=>t.part);
    expect(parts.some(t=>t.endsWith(".observedKrasavinskayaGlass"))).toBe(p.walls.some(x=>x===i));
    expect(parts.some(t=>/door|entrance|path/i.test(t))).toBe(false);
   }
   drawKrasavinskayaTurquoiseRoof(s,id,q.walls as unknown as Wall[],[0,0]);
   expect(s.model().meshes[0]?.material).toBe(id==="1580102954"?"real-cities:weatheredTealRoof":"real-cities:weatheredGreenRoof");
  }
 });
 it("replaces the flat cap once per detailed owner without adding duplicate objects or overview thickness",()=>{
  const s=new Survey("mid"); drawNorthwestHousing(s,"x9-z15");
  const parts=s.model().meshes.flatMap(m=>m.surfaces??[]).map(t=>t.part);
  const ov=new Survey("far");drawNorthwestHousingOverview(ov);
  const overview=ov.model().meshes.flatMap(m=>m.surfaces??[]).map(t=>t.part);
  for(const id of ids){
   expect(parts.filter(t=>t==="kondratovo.krasavinskaya.pitched.b"+id+".roof")).toHaveLength(1);
   expect(parts).not.toContain("kondratovo.archive.northwest.b"+id+".roof");
   expect(overview).toContain("kondratovo.archive.northwest.b"+id+".roof");
   expect(overview).not.toContain("kondratovo.krasavinskaya.pitched.b"+id+".roof");
  }
 });
});