import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { expect, it } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PhysicsShapeMesh } from "@babylonjs/core/Physics/v2/physicsShape";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import Havok from "@babylonjs/havok";
import { parseDurableId, type Vec3 } from "@scenurgy/contracts";
import { createGroundedTraversal } from "../../../apps/client/physics/traversal";
import { lowerRouteAtlas } from "./mb2-sdestroyer-route-audit";
import { groundedCapsuleProfile } from "../../../apps/client/player/grounded-view";
import { buildDressedLevel } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/dressing";
import { surveyedLayout, sockets } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/layout";

it("walks both directions of the original main gates on actual static MB2 contact", async () => {
  const wasmPath=join(dirname(createRequire(import.meta.url).resolve("@babylonjs/havok")),"HavokPhysics.wasm");
  const native=await Havok({wasmBinary:new Uint8Array(await readFile(wasmPath)).buffer});
  const engine=new NullEngine(),scene=new Scene(engine);
  const frame=parseDurableId("walk:sdestroyer",""), owner=parseDurableId("walk:sdestroyer-ground","");
  const layout=surveyedLayout(), contacts=buildDressedLevel(1,layout).contact;
  const actor={height:1.8,radius:.35,stepMetres:.13,maxGrade:.5,skinMetres:.02,groundSearchMetres:.3,endpointError:.0005};
  expect(layout.gates).toHaveLength(13);
  expect(layout.thresholdBevels?.map((b)=>b.id)).toEqual([
    "structure.gate.d0165.threshold.west","structure.gate.d0165.threshold.east",
    "structure.gate.d0167.threshold.west","structure.gate.d0167.threshold.east",
  ]);
  expect(layout.thresholdBevels?.every((b)=>Math.abs(b.width-2.4)<1e-10 && b.run===.25 && Math.abs(b.rise)===.05)).toBe(true);
  let walker:ReturnType<typeof createGroundedTraversal>|undefined;
  let shape:PhysicsShapeMesh|undefined;
  let body:PhysicsBody|undefined;
  try {
    scene.useRightHandedSystem=true;
    if(!scene.enablePhysics(Vector3.Zero(),new HavokPlugin(false,native))) throw Error("Real Havok initialization failed");
    const mesh=new Mesh("exact-mb2-ground-contact",scene);
    mesh.setVerticesData(VertexBuffer.PositionKind,contacts,false,3);
    mesh.setIndices(Uint32Array.from({length:contacts.length/3},(_,i)=>i));
    mesh.computeWorldMatrix(true);
    shape=new PhysicsShapeMesh(mesh,scene);
    body=new PhysicsBody(mesh,PhysicsMotionType.STATIC,false,scene);
    body.shape=shape;
    const owners=new Map([[body,owner]]);
    let tick=1;
    const current=()=>({frame,epoch:1,tick,owners,covered:{min:[-70,-20,-90],max:[70,80,90]} as const});
    walker=createGroundedTraversal(scene,current,actor);
    const failed:{gate:string,sign:number,kind:string,reason:string,at?:Vec3}[]=[];
    const walked:string[]=[];
    // The survey collision is stationary. Animated leaves are not silently
    // claimed to be open in a real running level; this is open-stock clearance.
    for(const gate of layout.gates) for(const sign of [-1,1] as const) {
      const near=sockets(gate,sign).at, far=sockets(gate,sign===1?-1:1).at;
      const start=[near[0],near[1]+1.03,near[2]] as [number,number,number];
      start[gate.axis] += sign*.62;
      const goal=far[gate.axis]-sign*.62;
      ++tick;
      const placed=walker.reset(current(),start);
      if(placed.kind!=="Placed"){
        failed.push({gate:gate.id,sign,kind:placed.kind,reason:"reason" in placed?placed.reason:"could not place",at:start});
        continue;
      }
      for(let i=0;i<32;i++){
        const at=walker.snapshot()!.centre, delta=goal-at[gate.axis];
        if(Math.abs(delta)<.001){walked.push(gate.id+":"+sign);break}
        const u=Math.max(-1,Math.min(1,delta/actor.stepMetres));
        ++tick;
        const moved=walker.step(current(),gate.axis===0?[u,0]:[0,u]);
        if(moved.kind==="Moved"||moved.kind==="Idle")continue;
        failed.push({gate:gate.id,sign,kind:moved.kind,reason:"reason" in moved?moved.reason:"step not accepted",at});
        break;
      }
    }
    expect(failed,JSON.stringify(failed)).toEqual([]);
    expect(walked).toHaveLength(26);
  }finally{
    walker?.dispose();body?.dispose();shape?.dispose();scene.dispose();engine.dispose();
  }
}, 18000);

it("continues through three original gates and the dressed lower deck without respawning", async () => {
  const wasmPath=join(dirname(createRequire(import.meta.url).resolve("@babylonjs/havok")),"HavokPhysics.wasm");
  const native=await Havok({wasmBinary:new Uint8Array(await readFile(wasmPath)).buffer});
  const engine=new NullEngine(),scene=new Scene(engine);
  const frame=parseDurableId("walk:sdestroyer",""), owner=parseDurableId("walk:sdestroyer-ground","");
  const layout=surveyedLayout(), contacts=buildDressedLevel(1,layout).contact;
  const actor=groundedCapsuleProfile;
  let walker:ReturnType<typeof createGroundedTraversal>|undefined;
  let shape:PhysicsShapeMesh|undefined;
  let body:PhysicsBody|undefined;
  try {
    scene.useRightHandedSystem=true;
    if(!scene.enablePhysics(Vector3.Zero(),new HavokPlugin(false,native))) throw Error("Real Havok initialization failed");
    const mesh=new Mesh("exact-mb2-ground-contact",scene);
    mesh.setVerticesData(VertexBuffer.PositionKind,contacts,false,3);
    mesh.setIndices(Uint32Array.from({length:contacts.length/3},(_,i)=>i));
    mesh.computeWorldMatrix(true);
    shape=new PhysicsShapeMesh(mesh,scene);
    body=new PhysicsBody(mesh,PhysicsMotionType.STATIC,false,scene);
    body.shape=shape;
    const owners=new Map([[body,owner]]);
    let tick=1;
    const current=()=>({frame,epoch:1,tick,owners,covered:{min:[-70,-20,-90],max:[70,80,90]} as const});
    walker=createGroundedTraversal(scene,current,actor);
    const atlas=lowerRouteAtlas(contacts,actor.radius+actor.skinMetres+.05);
    const signed=["d0159","d0165","d0175"].flatMap(id=>[-1,1].map(sign=>{
      const point=atlas.mouths.find(m=>m.gate.endsWith(id)&&m.sign===sign)?.point;
      if(!point) throw Error("No conservative mouth: "+id+":"+sign);
      return {id,sign,point};
    }));
    const first=signed[0]!;
    if(walker.reset(current(),[first.point[0],1.03,first.point[1]]).kind!=="Placed")
      throw Error("Could not spawn in original lower deck");
    let distance=0;
    for(let i=1;i<signed.length;i++) {
      const from=signed[i-1]!,to=signed[i]!;
      const route=atlas.itinerary(from.point,to.point);
      expect(route.length,from.id+"→"+to.id).toBeGreaterThan(0);
      if(from.id===to.id) expect(route.length,"gate "+to.id+" uses direct opening").toBeLessThan(12);
      for(const [x,z] of route) {
        for(let sub=0;sub<8;sub++){
          const [u,,v]=walker.snapshot()!.centre;
          const dx=x-u,dz=z-v,d=Math.hypot(dx,dz);
          if(d<.001)break;
          const ratio=1/Math.max(actor.stepMetres,d);
          ++tick;
          const motion=walker.step(current(),[dx*ratio,dz*ratio]);
          if(motion.kind!=="Moved") throw Error(JSON.stringify({
            phase:from.id+":"+from.sign+"→"+to.id+":"+to.sign,
            wanted:[x,z],at:[u,v],motion,
          }));
          const [X,,Z]=walker.snapshot()!.centre;
          distance+=Math.hypot(X-u,Z-v);
        }
        const [u,,v]=walker.snapshot()!.centre;
        expect(Math.hypot(x-u,z-v),"teleport or short stride").toBeLessThan(.001);
      }
    }
    expect(distance).toBeGreaterThan(20);
    console.info("Signed dressed lower-deck route:", distance.toFixed(2), "m,", tick-1, "native increments");
    const last=signed.at(-1)!;
    const [x,,z]=walker.snapshot()!.centre;
    expect(Math.hypot(x-last.point[0],z-last.point[1])).toBeLessThan(.001);
  }finally{
    walker?.dispose();body?.dispose();shape?.dispose();scene.dispose();engine.dispose();
  }
}, 18000);
