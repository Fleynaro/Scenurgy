import {describe,expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import {northHousingCards,northHousingSourceIds,drawNorthHousing} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/houses-block-north";
import {westHousingCards,westHousingSourceIds,drawWestHousing} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses-block-west";
import eightA from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/eight-a.json";
import eightB from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/eight-b.json";
import twentyTwo from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/twenty-two.json";
import eightWest from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/eight-west.json";
import twentyWest from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/twenty-west.json";

const owners=[eightA,eightB,twentyTwo,eightWest,twentyWest];
describe("Kondratovo western additions: source footprint before façade interpretation",()=>{
  it("gives every real owner a separate fixed card regardless of similar addresses",()=>{
    const cards=[...northHousingCards,...westHousingCards];
    const groups:readonly string[]=[...northHousingSourceIds,...westHousingSourceIds];
    expect(new Set(groups).size).toBe(5);
    expect(groups).toEqual(owners.map(owner=>owner.group));
    expect(new Set(groups).has("1580612844")).toBe(false); // API agent's northern owner
    expect(cards.map(card=>card.id)).toEqual(owners.map(owner=>owner.id));
    expect(new Set(owners.flatMap(owner=>owner.doors.map(door=>door.source[2]))).size).toBe(19);
    const named=cards.map(card=>card.build({lod:"near"}));
    expect(named.map(m=>m.facts?.sourceGroup)).toEqual(groups);
    const details=named.map(model=>model.meshes.flatMap(mesh=>mesh.surfaces??[]).map(range=>range.part));
    expect(details[0]!.some(p=>p.includes(".whiteCourse."))).toBe(true);
    expect(details[1]!.some(p=>p.includes(".redUpperCourse."))).toBe(true);
    expect(details[2]!.some(p=>p.includes(".patch."))).toBe(true);
    expect(details[3]!.some(p=>p.includes(".patch."))).toBe(false);
    expect(named.every(m=>Number(m.facts?.facadeObservations)>=2)).toBe(true);
  });
  it("preserves all fifteen roofs' original XYZ vertices, archive height, and phase across LOD",()=>{
    const expected=new Map<string,Set<string>>();
    for(const owner of owners)for(const part of owner.parts){
      expected.set("kondratovo."+owner.group+"."+part.id+".roof",new Set(part.rings.flat().map(p=>{
        const [x,z]=sourcePoint(owner.anchorTile[1]!,p[0]!/owner.units,p[1]!/owner.units,owner.anchorTile[0]!);
        return [Math.fround(x),Math.fround(part.height),Math.fround(z)].join(",");})));
    }
    const triangleCounts:number[]=[];
    for(const lod of ["near","mid","far"] as const satisfies readonly LOD[]){
      const d=new Survey(lod),north=drawNorthHousing(d,"archive"),west=drawWestHousing(d,"archive");
      expect(north.northVolumes+west.westVolumes).toBe(15);
      // Three extra perspectives each for the opposing ends, plus five independent
      // stations covering No. 20's west loggias / two eastern skyline caps.
      expect(north.northFacadeStations+west.westFacadeStations).toBe(14+3+3+5);
      let triangles=0;const actual=new Map<string,Set<string>>();
      for(const m of d.model().meshes){
        expect(m.positions.every(Number.isFinite)).toBe(true);
        expect(m.surfaces?.reduce((acc,r)=>acc+r.indexCount,0)).toBe(m.indices.length);
        triangles+=m.indices.length/3;
        for(const range of m.surfaces??[]){
          if(!range.part.endsWith(".roof"))continue;
          const out=actual.get(range.part)??new Set<string>();
          for(let k=range.firstIndex;k<range.firstIndex+range.indexCount;k++){
            const i=3*m.indices[k]!;out.add([m.positions[i]!,m.positions[i+1]!,m.positions[i+2]!].join(","));
          }
          actual.set(range.part,out);
        }
      }
      expect(actual.size).toBe(expected.size);
      for(const [key,realized] of actual){
        expect(realized.size).toBeGreaterThan(2);
        expect([...realized].every(p=>expected.get(key)?.has(p))).toBe(true);
      }
      triangleCounts.push(triangles);
    }
    expect(triangleCounts[0]!).toBeGreaterThan(triangleCounts[1]!);
    expect(triangleCounts[1]!).toBeGreaterThan(triangleCounts[2]!);
  });
});
