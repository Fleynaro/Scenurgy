import { describe, expect, it } from "vitest";
import { geoPoint } from "../../asset-packs/real-cities/perm/kondratovo/coords";
import { Survey } from "../../asset-packs/real-cities/construction/observed-model";
import { houseEight, placeEight } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/houses/number-eight/builder";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/houses/number-eight/source.json";

const roofVertices=(meshes:ReturnType<Survey["model"]>["meshes"])=>meshes.find(m=>m.material==="real-cities:roof")!.positions;
const xz=(positions:Float32Array)=>[...positions].filter((_,i)=>i%3!==1);
const height=(positions:Float32Array)=>positions.filter((_,i)=>i%3===1);
const triangles=(model:ReturnType<typeof houseEight.build>)=>model.meshes.reduce((n,m)=>n+m.indices.length/3,0);

describe("Kondratovo Karl Marx №8 photo-based residential building",()=>{
  it("keeps the unchanged WGS84 outline and entrance in both height modes",()=>{
    const a=new Survey("near"),b=new Survey("near"), fa=placeEight(a,"archive"), fb=placeEight(b,"panorama");
    expect(fa.sourceGroup).toBe("1580612844");expect(source.source.index).toBe(1308);
    const A=roofVertices(a.model().meshes),B=roofVertices(b.model().meshes);
    expect(xz(A)).toEqual(xz(B));
    expect([...new Set(height(A))]).toEqual([15]);expect([...new Set(height(B))]).toEqual([18]);
    const p=geoPoint(source.ring[0]![0]!,source.ring[0]![1]!);
    expect(Array.from(A).some((x,i)=>i%3===0&&Math.abs(x-p[0])<1e-5&&Math.abs(A[i+2]!-p[1])<1e-5)).toBe(true);
    expect(fa.doors).toBe(1);expect(fb.doors).toBe(1);expect(fb.balconies).toBe(4);
    expect(fb.sourceOutlineVertices).toBe(source.ring.length);
  });
  it("keeps material split, visible roof and real balcony at all LOD while reducing triangle count",()=>{
    const models=(["near","mid","far"] as const).map(lod=>houseEight.build({lod,heightMode:"panorama"}));
    const tri=models.map(triangles);
    expect(tri[0]).toBeGreaterThan(tri[1]!); expect(tri[1]).toBeGreaterThan(tri[2]!);
    expect(tri[0]).toBeLessThan(15000); expect(tri[2]).toBeLessThan(3500);
    expect(models.every(m=>m.meshes.every(m=>m.positions.every(Number.isFinite)))).toBe(true);
    for(const model of models){
      const names=model.meshes.flatMap(m=>m.surfaces?.map(s=>String(s.part))??[]);
      expect(names.some(x=>x.includes("yard-brick")&&x.endsWith(".wall"))).toBeTruthy();
      expect(names.some(x=>x.includes("street-tile")&&x.endsWith(".wall"))).toBeTruthy();
      expect(names.filter(x=>x.includes(".balcony.")&&x.endsWith(".panel"))).toHaveLength(4);
      expect(names.some(x=>x.endsWith(".doorLeaf"))).toBeTruthy();
      expect(model.facts?.renderedRoofMaxM).toBe(18);
    }
  });
});
