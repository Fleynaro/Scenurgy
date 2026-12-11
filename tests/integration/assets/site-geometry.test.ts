import {describe, expect, it} from "vitest";
import {buildSiteGeometry,sitePartAtFace,siteStock,siteSurfaceBehavior} from "@scenurgy/settlement-pack";
import type {SiteBatch,SiteForm,SiteGeometry,SitePlacement,SitePlan,SitePoint} from "@scenurgy/settlement-pack";

const still={y:0,water:false,road:false,bridge:false,vegetation:0,rock:0,excluded:false};
/** Build a measured single-stock fixture in arbitrary metre scales. */
function isolated(form:SiteForm,variant:number,cellSize=2):SitePlan{
 const stock=siteStock.find(o=>o.form===form);if(!stock)throw Error("Missing stock");
 const style={period:[.10,.49,.89][variant%3]??0,richness:.23+.30*(variant%3),hue:variant*27};
 const item:SitePlacement={id:"renamed-object",form,width:stock.width,depth:stock.depth,floors:stock.floors,entrance:stock.entrance,support:stock.water?"water":"land",at:[3,3],turn:variant%2?1:0,y:0,style};
 return {size:7,cellSize,seed:8137+variant,style,placed:[item],tiles:Array.from({length:49},()=>({...still,water:stock.water})),rivers:[],lakes:[]};
}
/** @param batch - Actual transfer. @param index - Vertex address. @returns Independently decoded world point. */
function point(batch:SiteBatch,index:number):SitePoint {
 const at=(n:number)=>batch.positions[3*index+n]??NaN;
 return [at(0),at(1),at(2)];
}
/** Count traced horizontal intersections for one owner, independently of reported bounds/ports.
 * @param g - Actual final draws. @param x - World ray X. @param y - World ray Y.
 * @returns +Z intersections, excluding any horizontal plane. */
function zHits(g:SiteGeometry,x:number,y:number):number[]{
 const hits:number[]=[];
 for(const b of g.batches)for(const range of b.parts){
   if(range.owner===null)continue;
   for(let face=range.firstFace;face<range.firstFace+range.faceCount;face++){
    const vertex=(j:number)=>point(b,b.indices[3*face+j]??-1);
    const a=vertex(0),u=vertex(1),v=vertex(2);
    const ux=u[0]-a[0],uy=u[1]-a[1],vx=v[0]-a[0],vy=v[1]-a[1],det=ux*vy-uy*vx;
    if(Math.abs(det)<1e-8)continue;
    const s=((x-a[0])*vy-(y-a[1])*vx)/det,t=(ux*(y-a[1])-uy*(x-a[0]))/det;
    if(s>=0&&t>=0&&s+t<=1)hits.push(a[2]+s*(u[2]-a[2])+t*(v[2]-a[2]));
   }
 }
 return hits;
}

describe("measured site stock geometry",()=>{
 it("reads footprints, bounds, normals and every attributed index across all forms, three production styles and both LODs",()=>{
  for(const stock of siteStock)for(let variant=0;variant<3;variant++)for(const detail of ["near","far"] as const){
    const plan=isolated(stock.form,variant),g=buildSiteGeometry(plan,detail),o=g.owners[0],placed=plan.placed[0];
    if(!o||!placed)throw Error("No emitted stock");
    const halfX=(placed.turn?placed.depth:placed.width)*plan.cellSize/2, halfZ=(placed.turn?placed.width:placed.depth)*plan.cellSize/2;
    const actualMin=[Infinity,Infinity,Infinity],actualMax=[-Infinity,-Infinity,-Infinity];
    for(const b of g.batches){
      let count=0;
      for(const part of b.parts){
        if(part.firstFace!==count||sitePartAtFace(b,count)!==part)throw Error("Broken triangle coverage");
        count+=part.faceCount;
        if(part.owner!==placed.id)continue;
        for(let i=part.firstFace*3;i<count*3;i++){
          const index=b.indices[i]??-1,p=point(b,index);
          for(const j of [0,1,2] as const){actualMin[j]=Math.min(actualMin[j]??Infinity,p[j]);actualMax[j]=Math.max(actualMax[j]??-Infinity,p[j]);}
          const norm=Math.hypot(b.normals[3*index]??NaN,b.normals[3*index+1]??NaN,b.normals[3*index+2]??NaN);
          if(Math.abs(norm-1)>1e-4||!Number.isFinite(norm)||!p.every(Number.isFinite))throw Error("Non-finite stock vertex or normal");
        }
      }
      expect(count*3).toBe(b.indices.length);expect(sitePartAtFace(b,count)).toBeUndefined();
    }
    for(const i of [0,1,2] as const){
     expect(actualMin[i],stock.form).toBeCloseTo(o.bounds.min[i],5);expect(actualMax[i],stock.form).toBeCloseTo(o.bounds.max[i],5);
    }
    expect(Math.max(Math.abs(o.bounds.min[0]),Math.abs(o.bounds.max[0])),stock.form).toBeLessThanOrEqual(halfX+.0001);
    expect(Math.max(Math.abs(o.bounds.min[2]),Math.abs(o.bounds.max[2])),stock.form).toBeLessThanOrEqual(halfZ+.0001);
  }
 });
 it("changes roof construction with the scoped period and drops work at far detail",()=>{
  const old=isolated("house",0,4),modern=isolated("house",1,4);
  const a=buildSiteGeometry(old),b=buildSiteGeometry(modern),far=buildSiteGeometry(old,"far");
  const has=(g:SiteGeometry,id:string)=>g.batches.some(batch=>batch.parts.some(p=>p.part===id));
  expect(has(a,"ridge")).toBe(true);expect(has(b,"clerestory")).toBe(true);expect(has(b,"ridge")).toBe(false);
  expect(a.batches.reduce((n,s)=>n+s.indices.length,0)).toBeGreaterThan(far.batches.reduce((n,s)=>n+s.indices.length,0));
  expect(a.owners.map(o=>o.id)).toEqual(far.owners.map(o=>o.id));
  expect(buildSiteGeometry(old).batches[0]?.positions).toEqual(a.batches[0]?.positions);
 });
 it("measures the actual clear front door and solid adjacent walls",()=>{
   const g=buildSiteGeometry(isolated("house",0,4));
   const through=zHits(g,.015,1.38),beside=zHits(g,1.5,1.38);
   expect(through.some(z=>z<0)).toBe(true);
   expect(through.some(z=>z>3)).toBe(false);
   expect(beside.some(z=>z>3)).toBe(true);
   expect(siteSurfaceBehavior("glass","glazing")).toEqual({solid:true,opaque:false});
   expect(siteSurfaceBehavior("water","shallows").solid).toBe(false);
   expect(siteSurfaceBehavior("stone","threshold").solid).toBe(true);
 });
 it("subdivides terrain and stock without duplicate faces, owner IDs or boundary gaps",()=>{
   const p=isolated("tower",2),all=buildSiteGeometry(p),parts=[buildSiteGeometry(p,"near",0,3),buildSiteGeometry(p,"near",3,7)];
   expect(parts.flatMap(g=>g.owners)).toEqual(all.owners);
   for(const batch of all.batches){
     expect(parts.flatMap(g=>g.batches).filter(b=>b.material===batch.material).reduce((n,b)=>n+b.indices.length,0)).toBe(batch.indices.length);
   }
   expect(parts.map(g=>[g.coverage.firstRow,g.coverage.endRow])).toEqual([[0,3],[3,7]]);
   expect(()=>buildSiteGeometry(p,"far",4,8)).toThrow(RangeError);
 });
});
