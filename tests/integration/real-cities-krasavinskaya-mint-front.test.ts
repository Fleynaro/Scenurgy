import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing,northwestHousing} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {observedKrasavinskayaMintWall,paintKrasavinskayaMintFront} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing/krasavinskaya-mint-front";
type Wall=Parameters<typeof paintKrasavinskayaMintFront>[3];
const {id,wall}=observedKrasavinskayaMintWall;
const source=northwestHousing[id]!,w=source.walls[wall] as unknown as Wall;
const lods=["near","mid","far"] as const;
const tris=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("Krasavinskaya mint elevation",()=>{
 it("binds only the source northeastern plane within its established owner",()=>{
  expect(source.owner).toBe("x9-z13");expect(source.source.map(s=>s[3])).toEqual([27,27]);
  expect(w).toEqual([0,27,928.266,1281.253,893.351,1326.66]);
  expect(paintKrasavinskayaMintFront(new Survey("near"),id,0,w)).toBe(false);
  expect(paintKrasavinskayaMintFront(new Survey("near"),id,9,w)).toBe(false);
  const a=new Survey("near");drawNorthwestHousing(a,source.owner);
  const ids=a.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));
  expect(ids.some(s=>s.includes("kondratovo.krasavinskaya.mint.b"+id))).toBe(true);
  expect(ids.some(s=>s.includes("kondratovo.stroiteley.branch.b"+id))).toBe(true);
 });
 it.each(lods)("%s spans its full archived wall exactly, without changing owner bounds",(lod)=>{
  const s=new Survey(lod),[lo,hi,x,z,X,Z]=w,l=Math.hypot(X-x,Z-z),dx=(X-x)/l,dz=(Z-z)/l;
  const [a,b,A,B]=source.bounds;
  expect(paintKrasavinskayaMintFront(s,id,wall,w)).toBe(true);
  let area=0,depth=0;
  for(const m of s.model().meshes)for(let k=0;k<m.positions.length;k+=9){
   const u:number[]=[],vs:number[]=[];
   for(let j=k;j<k+9;j+=3){
    const x0=m.positions[j]!,z0=m.positions[j+2]!,e=x0-x,n=z0-z,y=m.positions[j+1]!;
    u.push(e*dx+n*dz);vs.push(y);depth=Math.max(depth,e*dz-n*dx);
    expect(y).toBeGreaterThanOrEqual(lo);expect(y).toBeLessThanOrEqual(hi);
    expect(x0).toBeGreaterThan(a-.0002);expect(x0).toBeLessThan(A+.0002);
    expect(z0).toBeGreaterThan(b-.0002);expect(z0).toBeLessThan(B+.0002);
   }
   area+=Math.abs((u[1]!-u[0]!)*(vs[2]!-vs[0]!)-(u[2]!-u[0]!)*(vs[1]!-vs[0]!))*.5;
  }
  expect(area).toBeCloseTo(l*(hi-lo),2);
  expect(depth).toBeCloseTo(lod==="near"?.32:lod==="mid"?.18:0,3);
 });
 it("aligns two visual recesses to mapped approach ends without adding approaches",()=>{
  const s=new Survey("near");paintKrasavinskayaMintFront(s,id,wall,w);
  const m=s.model().meshes.find(mesh=>mesh.material==="real-cities:shopCharcoal")!;
  const [,,x,z,X,Z]=w,l=Math.hypot(X-x,Z-z);
  const projections:Array<[number,number]>=[[Infinity,-Infinity],[Infinity,-Infinity]];
  for(let i=0;i<m.positions.length;i+=3){
   const u=((m.positions[i]!-x)*(X-x)+(m.positions[i+2]!-z)*(Z-z))/l;
   const band=projections[u<22?0:1]!;band[0]=Math.min(band[0],u);band[1]=Math.max(band[1],u);
  }
  expect((projections[0]![0]+projections[0]![1])/2).toBeCloseTo(16.786,3);
  expect((projections[1]![0]+projections[1]![1])/2).toBeCloseTo(27.195,3);
  expect(s.model().meshes.flatMap(mesh=>mesh.surfaces??[]).some(a=>a.partType?.includes("Footway"))).toBe(false);
 });
 it("keeps all material evidence while reducing streamed and whole-district detail",()=>{
  const slides=lods.map(lod=>{const s=new Survey(lod);paintKrasavinskayaMintFront(s,id,wall,w);return s;});
  expect(tris(slides[0]!)).toBeGreaterThan(tris(slides[1]!));expect(tris(slides[1]!)).toBeGreaterThan(tris(slides[2]!));
  for(const s of slides)expect(s.model().meshes.map(m=>m.material)).toContain("real-cities:civicGreen");
  const whole=new Survey("near","near",true);paintKrasavinskayaMintFront(whole,id,wall,w);
  expect(tris(whole)).toBe(tris(slides[2]!));
 });
});
