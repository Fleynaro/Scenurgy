import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing,northwestHousing} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {krasavinskayaNorthFacades,paintKrasavinskayaCourtFace} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing/krasavinskaya-court-facades";
type Wall=Parameters<typeof paintKrasavinskayaCourtFace>[3];
const lods=["near","mid","far"] as const;
const tris=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("Krasavinskaya north source planes",()=>{
 it("selects only the two new owners and stays integrated in distinct streamed cells",()=>{
  expect(Object.keys(krasavinskayaNorthFacades)).toEqual(["1562720955.30","1562720955.31","4186446853.1"]);
  for(const [id,cell,heights] of [["1562720955","x9-z12",[21,21,21]],["4186446853","x10-z13",[3]]] as const){
   const g=northwestHousing[id]!;expect(g.owner).toBe(cell);expect(g.source.map(p=>p[3])).toEqual(heights);
   const s=new Survey("near");drawNorthwestHousing(s,cell);
   expect(s.model().meshes.flatMap(m=>m.surfaces??[]).some(r=>r.part.includes("kondratovo.krasavinskaya.b"+id+"."))).toBe(true);
  }
  const s=new Survey("near"),res=northwestHousing["1562720955"]!;
  for(const i of [16,18,33])expect(paintKrasavinskayaCourtFace(s,"1562720955",i,res.walls[i] as unknown as Wall)).toBe(false);
 });
 it.each(lods)("%s draws original unsigned area once without moving the signed plane",(lod)=>{
  for(const key of Object.keys(krasavinskayaNorthFacades)){
   const [id,i]=key.split(".") as [string,string],w=northwestHousing[id]!.walls[+i] as unknown as Wall;
   const [lo,hi,x,z,X,Z]=w,l=Math.hypot(X-x,Z-z),dx=(X-x)/l,dz=(Z-z)/l;
   const s=new Survey(lod),rects:{a:number;b:number;y:number;Y:number}[]=[];
   expect(paintKrasavinskayaCourtFace(s,id,+i,w)).toBe(true);
   for(const m of s.model().meshes)for(let k=0;k<m.positions.length;k+=18){
    const u:number[]=[],vs:number[]=[];
    for(let j=k;j<k+18;j+=3){
     const e=m.positions[j]!-x,n=m.positions[j+2]!-z;
     u.push(e*dx+n*dz);vs.push(m.positions[j+1]!);
     expect(Math.abs(e*dz-n*dx)).toBeLessThan(.00012);
    }
    const a=Math.min(...u),b=Math.max(...u),y=Math.min(...vs),Y=Math.max(...vs);
    expect(a).toBeGreaterThan(-.00012);expect(b).toBeLessThan(l+.00012);
    expect(y).toBeGreaterThanOrEqual(lo);expect(Y).toBeLessThanOrEqual(hi);
    rects.push({a,b,y,Y});
   }
   expect(rects.reduce((sum,r)=>sum+(r.b-r.a)*(r.Y-r.y),0)).toBeCloseTo(l*(hi-lo),2);
   for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){
    const a=rects[i]!,b=rects[j]!;
    if(Math.min(a.Y,b.Y)-Math.max(a.y,b.y)>.0001)expect(Math.min(a.b,b.b)-Math.max(a.a,b.a)).toBeLessThan(.00015);
   }
  }
 });
 it("keeps the blue door and two distinct louvres at every LOD, with bounded geometry",()=>{
  const counts:number[]=[];
  for(const lod of lods){
   const s=new Survey(lod);paintKrasavinskayaCourtFace(s,"4186446853",1,northwestHousing["4186446853"]!.walls[1] as unknown as Wall);
   counts.push(tris(s));const types=s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.partType));
   expect(types).toContain("real-cities:krasavinskayaNorthServiceDoor");
   expect(types).toContain("real-cities:krasavinskayaNorthUtilityLouvre");
  }
  expect(counts[0]).toBeGreaterThan(counts[1]!);expect(counts[1]).toBeGreaterThan(counts[2]!);expect(counts[0]).toBeLessThan(200);
 });
});
