import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing,northwestHousing,drawNorthwestHousingOverview} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {krasavinskayaCourtReturnEvidence,paintKrasavinskayaCourtReturn} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/observed-krasavinskaya-court-returns";
import {upperStroiteleyFrontages} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/stroiteley-upper-frontages";

type Wall=Parameters<typeof paintKrasavinskayaCourtReturn>[3];
const lods=["near","mid","far"] as const;
const evidence=Object.keys(krasavinskayaCourtReturnEvidence);
function lookup(k:string){
 const [id,index]=k.split(".") as [string,string],p=northwestHousing[id]!,w=p.walls[+index] as unknown as Wall;
 return {id,index:+index,p,w};
}
describe("Krasavinskaya court returns on signed archive planes",()=>{
 it("binds fourteen surfaces and leaves previous authored walls, roof, and origins intact",()=>{
  expect(evidence).toHaveLength(14);
  expect([...new Set(evidence.map(x=>lookup(x).id))]).toEqual(["3445054035","3512143415","3549781745"]);
  for(const k of evidence){
   const {id,index,p,w}=lookup(k);
   expect(w).toHaveLength(6);
   expect(upperStroiteleyFrontages[id]?.walls[index]).toBeUndefined();
   if(id==="3549781745")expect([14,15,16,22,49]).not.toContain(index);
   expect(p.source.some(a=>a[3]===w[1])).toBe(true);
  }
  expect(paintKrasavinskayaCourtReturn(new Survey("near"),"3549781745",15,northwestHousing["3549781745"]!.walls[15] as unknown as Wall,[0,0])).toBe(false);
  const ov=new Survey("far");drawNorthwestHousingOverview(ov);
  expect(ov.model().meshes.flatMap(m=>m.surfaces??[]).some(a=>a.part.includes(".courtReturn."))).toBe(false);
 });
 it.each(lods)("%s keeps treatment attached to the signed depth and heights, no extra access",lod=>{
  for(const k of evidence){
   const {id,index,w}=lookup(k),[lo,hi,x,z,X,Z]=w,o=[x,z] as const;
   const d=new Survey(lod);expect(paintKrasavinskayaCourtReturn(d,id,index,w,o)).toBe(true);
   const p=d.model(),l=Math.hypot(X-x,Z-z),dx=(X-x)/l,dz=(Z-z)/l;
   const parts=p.meshes.flatMap(m=>m.surfaces??[]).map(t=>t.part);
   expect(parts.some(t=>/door|road|entry|entrance|path|roof/i.test(t))).toBe(false);
   for(const m of p.meshes)for(let i=0;i<m.positions.length;i+=3){
    const u=m.positions[i]!,y=m.positions[i+1]!,v=m.positions[i+2]!;
    expect(y).toBeGreaterThanOrEqual(lo);
    expect(y).toBeLessThanOrEqual(hi);
    expect(u*dx+v*dz).toBeGreaterThanOrEqual(-1e-5);
    expect(u*dx+v*dz).toBeLessThanOrEqual(l+1e-5);
    expect(u*dz-v*dx).toBeGreaterThanOrEqual(-1e-5);
    expect(u*dz-v*dx).toBeLessThan(lod==="near"?.34:lod==="mid"?.20:.052);
   }
  }
 });
 it("shows distinct mural, silver glazing and open apricot bays, with lower distant complexity",()=>{
  const sizes:number[]=[];
  for(const lod of lods){
   const d=new Survey(lod);
   for(const k of evidence){
    const {id,index,w}=lookup(k);paintKrasavinskayaCourtReturn(d,id,index,w,[0,0]);
   }
   const model=d.model(),parts=model.meshes.flatMap(m=>m.surfaces??[]).map(t=>t.part);
   expect(parts.some(t=>t.endsWith(".color"))).toBe(true);
   expect(parts.some(t=>t.endsWith(".apricotSlab"))).toBe(true);
   expect(parts.some(t=>t.endsWith(".recessedGlazedRibbon"))).toBe(true);
   sizes.push(model.meshes.reduce((sum,m)=>sum+m.indices.length/3,0));
  }
  expect(sizes[0]).toBeGreaterThan(sizes[1]!);
  expect(sizes[1]).toBeGreaterThan(sizes[2]!);
 });
 it("keeps all three source roofs but removes alternate generic walls on the new observed slots",()=>{
  const d=new Survey("mid"), ids=[...new Set(evidence.map(k=>lookup(k).id))],
   cells=[...new Set(ids.map(id=>northwestHousing[id]!.owner))];
  for(const cell of cells)drawNorthwestHousing(d,cell);
  const parts=d.model().meshes.flatMap(m=>m.surfaces??[]).map(t=>t.part);
  for(const id of ids)expect(parts).toContain("kondratovo.archive.northwest.b"+id+".roof");
  for(const key of evidence){
   const {id,index}=lookup(key);
   expect(parts.some(t=>t.startsWith("kondratovo.krasavinskaya.courtReturn.b"+id+".w"+index+"."))).toBe(true);
   expect(parts.some(t=>t.startsWith("kondratovo.archive.northwest.b"+id+".wall."+index+"."))).toBe(false);
  }
 });
});