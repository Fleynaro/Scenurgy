import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing,northwestHousing} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {krasavinskayaCourtFacades,paintKrasavinskayaCourtFace} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing/krasavinskaya-court-facades";

type Wall=readonly [number,number,number,number,number,number];
const lods=["near","mid","far"] as const;
const types=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]).map(r=>r.partType);
describe("Krasavinskaya observed exterior faces",()=>{
 it("binds two unique archive owners and only those signed walls",()=>{
  expect(Object.keys(krasavinskayaCourtFacades)).toEqual(["1562720969.0","1562720969.8","4186446703.2"]);
  for(const [id,cell,height] of [["1562720969","x10-z12",27],["4186446703","x9-z12",3]] as const){
   const g=northwestHousing[id]!;
   expect(g.owner).toBe(cell);expect(g.source.map(p=>p[3])).toEqual([height]);
   const s=new Survey("near");drawNorthwestHousing(s,cell);
   expect(s.model().meshes.flatMap(m=>m.surfaces??[]).filter(r=>r.part.includes("krasavinskaya.b"+id+".")).length).toBeGreaterThan(0);
   const other=new Survey("near"),hidden=id==="1562720969"?4:1;expect(paintKrasavinskayaCourtFace(other,id,hidden,g.walls[hidden] as unknown as Wall)).toBe(false);
  }
 });
 it.each(lods)("%s exactly partitions captured faces once, on source plane and inward limits",(lod)=>{
  for(const key of Object.keys(krasavinskayaCourtFacades)){
   const [id,index]=key.split(".") as [string,string],w=northwestHousing[id]!.walls[+index] as unknown as Wall;
   const [lo,hi,x,z,X,Z]=w,l=Math.hypot(X-x,Z-z),dx=(X-x)/l,dz=(Z-z)/l;
   const s=new Survey(lod);expect(paintKrasavinskayaCourtFace(s,id,+index,w)).toBe(true);
   const rects:{a:number;b:number;y:number;Y:number}[]=[];
   for(const mesh of s.model().meshes){
    const p=mesh.positions;
    for(let i=0;i<p.length;i+=18){
     const u:number[]=[],vs:number[]=[];
     for(let j=i;j<i+18;j+=3){
      const U=(p[j]!-x)*dx+(p[j+2]!-z)*dz,V=p[j+1]!;
      expect(Math.abs((p[j]!-x)*dz-(p[j+2]!-z)*dx)).toBeLessThan(.0001);
      expect(U).toBeGreaterThanOrEqual(-.0001);expect(U).toBeLessThanOrEqual(l+.0001);
      expect(V).toBeGreaterThanOrEqual(lo);expect(V).toBeLessThanOrEqual(hi);
      u.push(U);vs.push(V);
     }
     rects.push({a:Math.min(...u),b:Math.max(...u),y:Math.min(...vs),Y:Math.max(...vs)});
    }
   }
   expect(rects.reduce((sum,r)=>sum+(r.b-r.a)*(r.Y-r.y),0)).toBeCloseTo(l*(hi-lo),2);
   for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){
    const a=rects[i]!,b=rects[j]!;
    if(Math.min(a.Y,b.Y)-Math.max(a.y,b.y)>.0001)expect(Math.min(a.b,b.b)-Math.max(a.a,b.a)).toBeLessThan(.00015);
   }
  }
 });
 it("shows confirmed colors and lowers detail for streamed distance and whole-district fallback",()=>{
  const w=northwestHousing["1562720969"]!.walls[0] as unknown as Wall;
  const render=(s:Survey)=>{paintKrasavinskayaCourtFace(s,"1562720969",0,w);return s;};
  const near=render(new Survey("near")),mid=render(new Survey("mid")),far=render(new Survey("far")),full=render(new Survey("near","near",true));
  const tris=(s:Survey)=>s.model().meshes.reduce((sum,m)=>sum+m.indices.length/3,0);
  for(const s of [near,mid,far])expect(types(s)).toContain("real-cities:krasavinskayaGreenUpperPanel");
  expect(types(near)).toContain("real-cities:krasavinskayaVestibuleGlazing");
  expect(types(far)).not.toContain("real-cities:krasavinskayaMullion");
  expect(tris(near)).toBeGreaterThan(tris(mid));expect(tris(mid)).toBeGreaterThan(tris(far));expect(tris(full)).toBe(tris(far));
  const util=new Survey("near");paintKrasavinskayaCourtFace(util,"4186446703",2,northwestHousing["4186446703"]!.walls[2] as unknown as Wall);
  const blue=util.model().meshes.find(m=>m.material==="real-cities:blue")!;
  expect(blue.indices.length).toBe(12);
 });
});
