import {describe,expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {house as metal,approachMetalFaces,approachMetalWitnesses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/6984138200";
import {house as warm,observedWarmRoofFace,warmRoofWitnesses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/3905079350";
import {house as unaligned} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/3555532275";

function shape(owner:typeof metal,lod:LOD="near",mode:"archive"|"panorama"="panorama"){
 const d=new Survey(lod),facts=owner.place(d,mode);
 return {facts,surfaces:d.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>({
  ...r,ink:m.material,points:Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>
   [m.positions[i*3]!,m.positions[i*3+1]!,m.positions[i*3+2]!] as const),
 })))};
}
const shell=(d:ReturnType<typeof shape>)=>Object.fromEntries(d.surfaces.filter(x=>/\.(roof|masonry)$/.test(x.part))
 .map(x=>[x.part,x.points]));
const detail=(d:ReturnType<typeof shape>)=>d.surfaces.filter(x=>/\.(approach|warmCanopy)/.test(x.part));
describe("separate low observed Kamskaya exteriors",()=>{
 it("binds observations to their own immutable source edges and leaves the irresolvable nearby owner draft",()=>{
  expect(new Set(approachMetalWitnesses).size).toBe(3);
  expect(new Set(warmRoofWitnesses).size).toBe(3);
  expect(metal.source.id).toBe("6984138200");
  expect(warm.source.id).toBe("3905079350");
  expect(approachMetalFaces.map(x=>x.edge)).toEqual([0,2,3]);
  expect(observedWarmRoofFace.edge).toBe(3);
  for(const [owner,fronts] of [[metal,approachMetalFaces],[warm,[observedWarmRoofFace]]] as const){
   for(const front of fronts){
    expect(front.part).toBe(owner.source.id);
    expect(owner.source.parts[0]!.polys[0]!.rings[0]!.length).toBeGreaterThan(front.edge);
   }
  }
  expect(unaligned.spec.fronts).toBeUndefined();
  expect(detail(shape(unaligned))).toHaveLength(0);
 });
 it("preserves the source wall and roof vertices through both modes and uses simpler Far geometry",()=>{
  for(const owner of [metal,warm]){
   const near=shape(owner),n=detail(near),f=detail(shape(owner,"far"));
   expect(n.reduce((a,x)=>a+x.indexCount/3,0)).toBeLessThan(250);
   expect(f.reduce((a,x)=>a+x.indexCount/3,0)).toBeLessThan(n.reduce((a,x)=>a+x.indexCount/3,0)/3);
   expect(f.length).toBeGreaterThan(0);
   for(const lod of ["near","mid","far"] as const){
    const archived=shape(owner,lod,"archive"),actual=shape(owner,lod);
    expect(detail(archived)).toHaveLength(0);
    expect(shell(actual)).toEqual(shell(archived));
    expect(actual.facts).toEqual({windows:0,doors:0,unknown:0});
    expect(Math.max(...actual.surfaces.flatMap(x=>x.points.map(p=>p[1])))).toBe(3);
   }
  }
 });
 it("anchors relief back into its own wall, not detached on the verge or spanning another edge",()=>{
  for(const owner of [metal,warm]){
   const actual=shape(owner),ring=owner.source.parts[0]!.polys[0]!.rings[0]!;
   const signedArea=ring.reduce((s,[x,z],i)=>{
    const [a,b]=ring[(i+1)%ring.length]!;
    return s+x*b-z*a;
   },0);
   for(const feature of detail(actual)){
    const index=Number(feature.part.match(/\.w0\.(\d+)\./)?.[1]);
    expect(Number.isInteger(index)).toBe(true);
    const [x,z]=ring[index]!,[a,b]=ring[(index+1)%ring.length]!,len=Math.hypot(a-x,b-z);
    const [tx,tz]=[(a-x)/len,(b-z)/len],out=[tz*Math.sign(signedArea),-tx*Math.sign(signedArea)] as const;
    const offsets=feature.points.map(([e,_,n])=>(e-x/100)*out[0]+(n-z/100)*out[1]);
    const axes=feature.points.map(([e,_,n])=>(e-x/100)*tx+(n-z/100)*tz);
    expect(Math.min(...axes)).toBeGreaterThan(-.001);
    expect(Math.max(...axes)).toBeLessThan(len/100+.001);
    expect(Math.min(...offsets)).toBeLessThan(0);
    expect(Math.max(...offsets)).toBeLessThan(.112);
   }
  }
 });
});
