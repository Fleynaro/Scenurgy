import{describe,expect,it}from"vitest";
import{relativeHeight,trianglesAt,planeHeight,terrainEvidence}from"../../asset-packs/real-cities/perm/kondratovo/terrain/field";
import{drape,onFoundation}from"../../asset-packs/real-cities/perm/kondratovo/terrain/drape";
import{Survey}from"../../asset-packs/real-cities/construction/observed-model";
import{shopFiveOneHip}from"../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/shop-five-one-hip";
import type{GalleryMesh}from"@scenurgy/asset-sdk";
describe("Real coarse relief • opt-in diagnostics, not source-façade rewriting",()=>{
 it("uses 1-arcsec original samples, shared edge continuity, relative origin and no extrapolation",()=>{
 expect(terrainEvidence.datum).toBeNull();expect(terrainEvidence.units).toBeNull();expect(terrainEvidence.rows).toBe(29);
 expect(relativeHeight(0,0)).toBe(0);expect(relativeHeight(10000,10000)).toBeUndefined();
 for(let r=4;r<25;r+=4)for(let c=5;c<43;c+=5){const [a,b]=trianglesAt(c,r);const x=(a![1][0]+a![2][0])/2,z=(a![1][2]+a![2][2])/2;
 expect(planeHeight(a!,x,z)).toBeCloseTo(planeHeight(b!,x,z),9);expect(relativeHeight(x,z)!).toBeCloseTo(planeHeight(a!,x,z),8);}
 });
 it("drapes the entire length of a public road, including interior centres, while preserving actual paint offsets",()=>{
 const input:GalleryMesh={part:"physical-road-test",material:"road",color:[.4,.4,.4],positions:new Float32Array([100,.027,-150,225,.027,-169,239,.027,-159]),indices:new Uint16Array([0,1,2])};
 const out=drape(input,[98,-190,241,-145])!;expect(out.indices.length).toBeGreaterThan(12);
 for(let i=0;i<out.positions.length;i+=3)expect(out.positions[i+1]!-relativeHeight(out.positions[i]!,out.positions[i+2]!)!).toBeCloseTo(.027,4);
 for(let k=0;k<out.indices.length;k+=3){const idx=[out.indices[k]!,out.indices[k+1]!,out.indices[k+2]!],sum=(a:number)=>idx.reduce((s,i)=>s+out.positions[3*i+a]!,0)/3;expect(sum(1)-relativeHeight(sum(0),sum(2))!).toBeCloseTo(.027,4);}
 });
 it("preserves the horizontal real public building and its photographed ridge exactly over a local ground translation",()=>{
 const d=new Survey("mid");shopFiveOneHip.place(d,"panorama");const h=relativeHeight(150,-162)!;for(const m of d.model().meshes){const q=onFoundation(m,h);expect(q.indices).toBe(m.indices);expect(q.surfaces).toBe(m.surfaces);
 for(let i=0;i<m.positions.length;i+=3){expect(q.positions[i]).toBe(m.positions[i]);expect(q.positions[i+2]).toBe(m.positions[i+2]);expect(q.positions[i+1]!-m.positions[i+1]!).toBeCloseTo(h,5);}}
 });
});