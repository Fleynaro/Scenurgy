import { expect, it } from "vitest";
import { openVectorGeneration, pageBounds, type VectorMap } from "@scenurgy/generation-pack";
import { validateMap } from "@scenurgy/generation-pack/authoring";
import { examples } from "../../../apps/client/generation/examples";
import { amusementCourtExamples } from "../../../apps/client/generation/amusement-court-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";

const expected = [
  ["Amusement · Garden fair", 261, 62.57164, { radius: 15.8, cabins: 14, length: 6.4, mirror: false }],
  ["Amusement · Boardwalk fair", 717, 51.26524, { radius: 19.6, cabins: 16, length: 8.4, mirror: true }],
] as const;

/** @param raw - Editable preset map, before the Editor's ordinary export normalization.
 * @returns The same canonical vector document after JSON export and reimport. */
function roundTrip(raw: VectorMap): VectorMap {
  const first = validateMap(raw);
  expect(first.issues).toEqual([]);
  if (!first.map) throw Error("Preset not valid for export");
  const second = validateMap(JSON.parse(JSON.stringify(first.map)));
  expect(second.issues).toEqual([]);
  expect(second.map).toEqual(first.map);
  if (!second.map) throw Error("Exported preset not valid for import");
  return second.map;
}

it("offers both editable examples with exact pins and original surveyed road coordinates", () => {
  expect(amusementCourtExamples.map(e=>e.name)).toEqual(expected.map(e=>e[0]));
  for (const [name, seed, street, params] of expected) {
    const chosen = examples.find(e=>e.name===name);
    if (!chosen) throw Error("Example missing from the actual Editor list");
    expect(chosen.map.seed).toBe(seed);
    const line=chosen.map.features.find(f=>f.id==="avenue");
    if(line?.kind!=="line")throw Error("Editable original street missing");
    expect(line.points).toEqual([{x:5,z:street},{x:123,z:street}]);
    const restored=roundTrip(chosen.map);
    const point=restored.features.find(f=>f.id==="fair");
    expect(point).toEqual({id:"fair",kind:"point",role:"object",at:{x:64,z:30},
      need:{classId:"amusement-court",params,yaw:0}});
    expect(restored.features.find(f=>f.id==="avenue")).toMatchObject({points:[
      {x:5,z:Math.round(street*1000)/1000},{x:123,z:Math.round(street*1000)/1000},
    ]});
  }
});

it("opens both Editor JSON round trips onto an actual receiving sidewalk", async () => {
  for (const preset of amusementCourtExamples) {
    const map=roundTrip(preset.map);
    const page={x:0,z:0};
    const result=await openVectorGeneration(map).page({page,lod:0});
    expect(result.issues).toEqual([]);
    const park=result.instances.filter(i=>i.source==="fair");
    expect(park.filter(i=>i.classId==="observation-wheel")).toHaveLength(1);
    expect(park.filter(i=>i.classId==="ride-entry")).toHaveLength(1);
    const pad=park.find(i=>i.classId==="public-paving");
    const road=result.instances.filter(i=>i.source==="avenue"&&i.classId==="road");
    expect(road.length).toBeGreaterThan(0);
    if(!pad)throw Error("Missing actual receiving apron after Editor import");
    const line=map.features.find(f=>f.id==="avenue");
    if(line?.kind!=="line" || !line.points[0])throw Error("Missing street receiver");
    const kerb=line.points[0].z-5;
    expect(pad.at.z+Number(pad.params?.depth)/2).toBeCloseTo(kerb,7);
    const grid=new SurfaceGrid(pageBounds(page));
    for(const part of [pad,...road])for(const mesh of part.meshes)Array.from(grid.add(part,mesh));
    for(const x of [63,64,65]) {
      for(const dz of [-.1,.1])expect(grid.sample(x,kerb+dz)?.kind).toBe("walk");
      expect(grid.sample(x,line.points[0].z)?.kind).toBe("road");
    }
  }
},18000);
