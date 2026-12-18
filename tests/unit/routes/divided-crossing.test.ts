import assert from "node:assert/strict";
import { it } from "vitest";
import {
  buildInterchange, dividedCrossing, planNetwork, projectInterchange, roadSettings,
} from "@scenurgy/routes-pack/roadway";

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

const edits = { reflectorPitch: 0, crackDensity: 0 };

it("leaves a physical unpaved median and continuous two-lane sockets for different skewed divided routes", () => {
  for(const design of [
    { bearing: 0, skew: 68, splay: 12 },
    { bearing: 37, skew: 57, splay: 11, reach: 65, laneWidth: 3.60 },
    { bearing: -63, skew: 80, splay: 16, reach: 95, laneWidth: 3.05 },
  ]) {
    const g = dividedCrossing(design);
    const plan = planNetwork(g, roadSettings(edits));
    const theta = design.bearing * Math.PI/180;
    let once: Float32Array | undefined;
    for (const lod of [0,1,2] as const) {
      const p = projectInterchange(g, edits, lod);
      assert.equal(p.joins,14);
      assert.equal(p.ports.filter(x=>x.surface==="road").length,6);
      const road = p.meshes.find(x=>x.material==="routes:road")!;
      assert.equal(roadHeight(road,0,0),0,"cross traffic still uses the open central hub");
      const paint = p.meshes.find(x=>x.material==="routes:paint")!;
      const crosswalks = new Set(paint.surfaces!.map(q=>q.part)
        .filter(q=>q.includes(".crossing.")).map(q=>q.split(".crossing.")[0]));
      assert.deepEqual(crosswalks,new Set(["network.link.eastCollector","network.link.westCollector"]),
        "only the two roads with full sidewalks get a marked crossing");
      for(const d of [-.85, -.75, -.63, .63, .75, .85]) {
        const r=(design.reach ?? 72)*d;
        assert.equal(roadHeight(road,Math.sin(theta)*r,Math.cos(theta)*r),undefined,"not a painted median");
      }
      for(const span of plan.spans) {
        const corner=span.from.id==="centre" ? "start" : "end";
        const socket=span.ports.find(q=>q.id===corner && q.surface==="road")!;
        const roadPort=span.ports.find(q=>q.id!==(corner)&&q.surface==="road")!;
        assert.equal(socket.profile?.lanes,2);
        if(span.edge.oneWay) {
          assert(Math.abs(Math.abs(roadPort.forward[0]*Math.sin(theta)+roadPort.forward[2]*Math.cos(theta))-1)<1e-8,
            "the two outer exits align with the same main avenue bearing");
        }
        // Four tire tracks continue from physical approach into the hub.
        for (const x of [-2.30,-.94,.94,2.30]) for (const m of [-.39,-.23,-.05,.05,.23,.39])
          assert.equal(roadHeight(road, socket.center[0]+x*socket.right[0]+m*socket.forward[0],
            socket.center[2]+x*socket.right[2]+m*socket.forward[2]),0,span.edge.id);
      }
      if(once) assert.deepEqual(p.contact,once);
      once=p.contact;
    }
  }
});

it("seals the divided graph as a Roadway asset and rejects unfit inputs",async()=>{
 const out=await buildInterchange(dividedCrossing(),edits,1);
 assert.equal(out.ports.length,14);
 assert(out.stats.triangles>2000);
 for(const bad of [{skew:86},{splay:4},{reach:29},{bearing:NaN},{laneWidth:5.9}])
  assert.throws(()=>dividedCrossing(bad),RangeError);
});
