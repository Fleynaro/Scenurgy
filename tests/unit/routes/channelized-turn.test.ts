import assert from "node:assert/strict";
import { it } from "vitest";
import { offerChannelizedTurn, projectInterchange, type RoadNetwork } from "@scenurgy/routes-pack/roadway";


type Mesh = ReturnType<typeof projectInterchange>["meshes"][number];

/** Sample packed top triangles rather than accepting lane/treatment labels. */
function roadHeight(mesh: Mesh, x: number, z: number) {
  const p = mesh.positions;
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const a = 3 * mesh.indices[i]!, b = 3 * mesh.indices[i+1]!, c = 3 * mesh.indices[i+2]!;
    const vx = p[b]! - p[a]!, vz = p[b+2]! - p[a+2]!;
    const wx = p[c]! - p[a]!, wz = p[c+2]! - p[a+2]!;
    const den = vz * wx - vx * wz;
    const u = (z - p[a+2]!) * wx - (x - p[a]!) * wz;
    const v = (x - p[a]!) * vz - (z - p[a+2]!) * vx;
    if (den > 1e-8 && u >= -1e-5 && v >= -1e-5 && u+v <= den+1e-5)
      return p[a+1]! + (u*(p[b+1]!-p[a+1]!) + v*(p[c+1]!-p[a+1]!))/den;
  }
  return undefined;
}

const edits = { crossDepth: 1.5, reflectorPitch: 0, crackDensity: 0 };
const main = { lanes: 4, laneWidth: 3.375, walkLeft: 2, walkRight: 2, shoulder: .25, opposing: .5, crossing: 1 };
const feeder = { lanes: 2, laneWidth: 2.9, walkLeft: 1.75, walkRight: 1.75, shoulder: .25, opposing: .5, crossing: 1 };

function crossing(skewDegrees: number, setback = 23.25, fourArms = false): RoadNetwork {
  const skew = skewDegrees * Math.PI / 180, reach = setback + 2.85;
  const x = reach * Math.sin(skew), z = reach * Math.cos(skew);
  return {
    nodes: [
      { id:"hub", at:[0,0,0], setback, rightTurn:["feed","out"] },
      { id:"north", at:[0,0,reach] },
      { id:"south", at:[0,0,-reach] },
      { id:"east", at:[x,0,z] },
      ...(fourArms ? [{ id:"west", at:[-x,0,-z] as const }] : []),
    ],
    edges: [
      { id:"out", from:"hub", to:"north", section:main },
      { id:"through", from:"hub", to:"south", section:main },
      { id:"feed", from:"hub", to:"east", section:feeder },
      ...(fourArms ? [{ id:"local", from:"hub", to:"west", section:feeder }] : []),
    ],
  };
}

it("cuts out the original asphalt below a physical right-turn island without losing the native joins", () => {
  for (const [degrees,four] of [[85,false],[90,true]] as const) {
    const graph = crossing(degrees,23.25,four);
    const measured = offerChannelizedTurn(graph,edits);
    assert(measured !== undefined && measured >= 3.55);
    for(const lod of [0,1,2] as const) {
      const result = projectInterchange(graph,edits,lod);
      const n = four ? 4 : 3;
      assert.equal(result.ports.length, 3*n);
      assert.equal(result.joins, 3*n);
      const road = result.meshes.find(m=>m.material==="routes:road")!;
      const walk = result.meshes.find(m=>m.material==="routes:walk")!;
      const cap = walk.surfaces!.filter(face=>face.part.endsWith(".slip.island.cap"));
      assert(cap.length > 0);
      assert(result.meshes.some(m=>m.surfaces?.some(face=>face.part.endsWith(".slip.island.kerb"))));
      assert(result.meshes.some(m=>m.surfaces?.some(face=>face.part.endsWith(".slip.guide"))),
        "the separate turning lane is legible without painting over its physical separator");
      for(const face of cap) for(let j=face.firstIndex;j<face.firstIndex+face.indexCount;j+=3) {
        const points=[0,1,2].map(k=>3*walk.indices[j+k]!);
        const x=points.reduce((s,k)=>s+walk.positions[k]!,0)/3;
        const z=points.reduce((s,k)=>s+walk.positions[k+2]!,0)/3;
        assert(Math.abs(roadHeight(walk,x,z)!-.15)<1e-5);
        assert.equal(roadHeight(road,x,z),undefined,"the island must not sit on a phantom road surface");
      }
      assert.equal(roadHeight(road,0,0),0,"the ordinary through crossing remains open");
      if (degrees===90) {
        assert.equal(roadHeight(road,-14,-14),undefined,
          "ordinary outer corners keep a tight native fillet, not the special lane's broad fan");
        assert.equal(roadHeight(road,0,-18),0,"the regular through lanes do not shrink");
        // Independent expected right-turn sweep: a bank tangent to the north
        // four-lane edge (7 m) and the east two-lane edge (3.15 m). The
        // centre of a 15.4 m curb-return arc is that far outward from both.
        const radius=15.4, cx=7+radius, cz=3.15+radius;
        for(let angle=0;angle<=90;angle+=2) for(const offset of [.34,.95,1.8,2.65,3.3]) {
          const t=angle*Math.PI/180, r=radius+offset;
          assert.equal(roadHeight(road,cx-r*Math.cos(t),cz-r*Math.sin(t)),0,
            "the separate turning lane must stay open across its full envelope");
        }
      }
    }
  }
});

it("rejects an unfit corner without making the ordinary junction invalid",()=>{
  assert.equal(offerChannelizedTurn(crossing(90,11),edits),undefined);
  assert.throws(()=>projectInterchange(crossing(90,11),edits,0),RangeError);
  const old=crossing(90,11);
  const nodes=old.nodes.map(({rightTurn:_,...node})=>node);
  const baseline=projectInterchange({...old,nodes},edits,0);
  assert.equal(baseline.joins,9);
});
