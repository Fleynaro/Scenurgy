import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawWestMulyankaNeighborhood as draw,westMulyankaNeighborhoodCellBounds as owners,westMulyankaNeighborhoodSource as src,westMulyankaNeighborhoodMetrics as m} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-neighborhood";

describe("West Mulyanka source neighborhood access",()=>{
 it("tracks the four exact internal joins and leaves the Yablokova spine outside this owner",()=>{
  const [main,a,b]=src.roads.map(r=>r.lines[0]!);
  expect(a).toEqual([main![4],main![20]]);
  expect([b![0],b!.at(-1)]).toEqual([main![22],main![2]]);
  expect(src.paths[0]!.lines[0]!.at(-1)).toEqual(src.paths[1]!.lines[0]![2]);
  expect(src.excludedSpineContact.node).toEqual(main![0]);
  expect([...src.roads,...src.paths].every(r=>!src.untouched.includes(r.id))).toBe(true);
  expect(m.roadM).toBeCloseTo(557.276,2);
  expect(m.walkM).toBeCloseTo(155.224,2);
  expect(m.nearestBetweenM).toBeGreaterThan(6.4);
 });
 it.each(["near","mid","far"] as const)("keeps both components inside the same source footprint in all cells (%s)",lod=>{
  const full=new Survey(lod),n=draw(full);
  expect(n).toBeGreaterThan(65);
  expect(n).toBeLessThan(160);
  const pts=full.model().meshes.flatMap(g=>Array.from(g.positions));
  const read:Record<string,number[]>={};let counter=0;
  let road=0,walk=0;
  for(const [id,b] of Object.entries(owners)){
   const tile=new Survey(lod);counter+=draw(tile,id);
   for(const g of tile.model().meshes){
    const q=read[g.material]??[];q.push(...g.positions);read[g.material]=q;
    const v=g.positions;
    for(let i=0;i<v.length;i+=9){
     const x=v[i]!,z=v[i+2]!,a=v[i+3]!-x,c=v[i+5]!-z,d=v[i+6]!-x,f=v[i+8]!-z;
     const area=Math.abs(a*f-c*d)/2;
     if(g.material.endsWith("vergeDirtTread"))road+=area;else walk+=area;
     for(let j=0;j<9;j+=3){
      expect(v[i+j]!).toBeGreaterThanOrEqual(b[0]!-.0002);
      expect(v[i+j+2]!).toBeGreaterThanOrEqual(b[1]!-.0002);
      expect(v[i+j]!).toBeLessThanOrEqual(b[2]!+.0002);
      expect(v[i+j+2]!).toBeLessThanOrEqual(b[3]!+.0002);
     }
    }
   }
  }
  expect(full.model().meshes.flatMap(g=>read[g.material]??[])).toEqual(pts);
  expect(counter).toBe(n);
  expect(Math.abs(road-m.roadArea)).toBeLessThan(.25);
  expect(Math.abs(walk-m.walkArea)).toBeLessThan(.1);
  const empty=new Survey(lod);
  expect(draw(empty,"x9-z7")).toBe(0);
  expect(empty.model().meshes).toHaveLength(0);
 });
});
