import {describe,expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import streamed from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x-1-z-4.json";
import raw from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
import {drawSadovoeSouthServiceLane as draw,sadovoeSouthServiceLaneEvidence as evidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-south-service-lane";
import type {AreaTile,CM} from "../../asset-packs/real-cities/perm/kondratovo/area/types";

// JSON modules preserve the archived input but cannot express fixed-length tuples.
const tile=raw as unknown as AreaTile,source=tile.streets.find(v=>v.id===evidence.road)!;
const gameTile=(streamed.tiles as unknown as AreaTile[]).find(t=>t.key===evidence.sourceTile)!;
const exact=(lines:readonly (readonly CM[])[]):AreaTile=>({...tile,streets:[{...source,lines}]});
const fragment=exact([[[-7463,-33667],[-2721,-33893]]]);
/** @param lod Native preview tier. @param t Validated tile. @param cell Optional
 * streamed owner. @returns Renderer buffers with checkable geometry. */
function run(lod:LOD,t:AreaTile,cell?:string){
  const s=new Survey(lod),facts=draw(s,[t],cell);return {facts,model:s.model()};
}
describe("Kondratovo worn public service road on source line 12000255",()=>{
  it.each(["near","mid","far"] as const)("draws only within the existing platform and physical owner in %s",lod=>{
    const f=run(lod,tile),cut=run(lod,fragment,evidence.cell);
    expect(f).toStrictEqual(cut);
    expect(f).toStrictEqual(run(lod,gameTile,evidence.cell));
    expect(f.facts.southServiceLaneRoad).toBe(1);
    expect(f.facts.southServiceLaneAreaM2).toBeGreaterThan(206);
    expect(f.facts.southServiceLaneAreaM2).toBeLessThan(269);
    let reprojectionMax=0;
    for(const m of f.model.meshes)for(let i=0;i<m.positions.length;i+=3){
      const x=m.positions[i]!,z=m.positions[i+2]!,y=m.positions[i+1]!;
      const E=x+74.63,N=z+336.67,d=Math.abs((2.54*E+53.33*N)/Math.hypot(2.54,53.33));
      reprojectionMax=Math.max(d,reprojectionMax);
      expect(x).toBeGreaterThan(-96);expect(x).toBeLessThan(-29);
      expect(z).toBeGreaterThan(-384);expect(z).toBeLessThan(-288);
      expect(y).toBeGreaterThan(.025);expect(y).toBeLessThan(.05);
    }
    expect(reprojectionMax).toBeLessThan(evidence.archiveWidthM/2);
    expect(run(lod,tile,"x0-z-4").model.meshes).toHaveLength(0);
  });
  it("does not paint an Archive frame, another road, a relocated line or a missing centre section",()=>{
    const empty=new Survey("near");
    expect(draw(empty,[tile],evidence.cell,"archive").southServiceLaneRoad).toBe(0);
    expect(draw(empty,[exact([[[-7463,-33627],[-2130,-33881]]])]).southServiceLaneRoad).toBe(0);
    expect(draw(empty,[exact([[[-7463,-33667],[-6900,-33694]],[[-3550,-33853],[-2130,-33921]]])]).southServiceLaneRoad).toBe(0);
    expect(draw(empty,[{...tile,available:false}]).southServiceLaneRoad).toBe(0);
    expect(draw(empty,[{...tile,streets:[{...source,id:evidence.nearbyPavedAccess}]}]).southServiceLaneRoad).toBe(0);
    expect(empty.model().meshes).toHaveLength(0);
  });
  it("does not mutate source coats or the junction owner when generating near/far",()=>{
    const old=archiveDistrict([tile],new Set(),false,undefined,false);
    const near=run("near",tile),far=run("far",tile);
    const again=archiveDistrict([tile],new Set(),false,undefined,false);
    expect(again).toStrictEqual(old);
    expect(near.facts.southServiceLaneWearPatches).toBe(7);
    expect(far.facts.southServiceLaneWearPatches).toBe(4);
    expect(near.model.meshes.reduce((sum,m)=>sum+m.indices.length/3,0)).toBeLessThan(104);
    expect(far.model.meshes.reduce((sum,m)=>sum+m.indices.length/3,0)).toBeLessThan(44);
  });
});
