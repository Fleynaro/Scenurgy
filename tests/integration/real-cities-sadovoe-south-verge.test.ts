import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoeSouthVerge as draw,sadovoeSouthVergeEvidence as K} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-south-verge";
import {drawSadovoeSouthServiceLane as lane} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-south-service-lane";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import raw from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
import streamed from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x-1-z-4.json";
const tile=raw as unknown as AreaTile,parts=streamed.tiles as unknown as AreaTile[];
describe("MapToGame 12000255: surveyed south roadside screen",()=>{
  it.each(["near","mid","far"] as const)("retains native placement with and without streaming (%s)",lod=>{
    const a=new Survey(lod),b=new Survey(lod);
    expect(draw(a,[tile])).toBe(1);expect(draw(b,parts,K.cell)).toBe(1);
    expect(a.model()).toStrictEqual(b.model());
    const mm=a.model().meshes;expect(mm.length).toBeGreaterThan(2);
    for(const m of mm)for(let i=0;i<m.positions.length;i+=3){
      const x=m.positions[i]!,y=m.positions[i+1]!,z=m.positions[i+2]!;
      expect(x).toBeGreaterThan(-68);expect(x).toBeLessThan(-43);
      expect(z).toBeGreaterThan(-364);expect(z).toBeLessThan(-343);
      expect(y).toBeGreaterThanOrEqual(-.001);expect(y).toBeLessThan(12);
      // Signed distance to the archived axis: all of the screen stays off both shoulders.
      expect((2.54*(x+74.63)+53.33*(z+336.67))/Math.hypot(2.54,53.33)).toBeLessThan(-5);
    }
    const before=new Survey(lod),after=new Survey(lod);lane(before,[tile]);lane(after,[tile]);
    const old=after.model().meshes;draw(after,[tile]);
    expect(after.model().meshes.slice(0,old.length)).toStrictEqual(before.model().meshes);
  });
  it("does not invent a green polygon, mast or canopy for another dataset",()=>{
    const s=new Survey("near");expect(draw(s,[tile],K.cell,"archive")).toBe(0);
    expect(draw(s,[tile],"x-2-z-4")).toBe(0);expect(draw(s,[{...tile,available:false}])).toBe(0);
    expect(draw(s,[{...tile,streets:tile.streets.map(v=>v.id===K.road?{...v,lines:[[[0,0],[1,1]]]}:v)}])).toBe(0);
    expect(s.model().meshes).toHaveLength(0);
  });
});
