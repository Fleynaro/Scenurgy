import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import Havok from "@babylonjs/havok";
import { expect, it } from "vitest";
import { activateStaticContacts } from "../../../apps/client/physics/static-contacts";
import { staticContactLimits } from "../../../apps/client/physics/static-contacts/source";
import { createGroundedTraversal } from "../../../apps/client/physics/traversal";
import { groundedCapsuleProfile } from "../../../apps/client/player/grounded-view";
import { buildDressedLevel } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/dressing";
import { surveyedLayout } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/layout";
import { preparePrivateWalkthrough } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/walkthrough";
import { lowerRouteAtlas } from "./mb2-sdestroyer-route-audit";

/** NullEngine removes GPU work only. This still opens the native WASM
 * Havok world and the same tracked body registry as the player scene.
 * @param visit Scoped test of authoritative native ownership and motion. */
async function inNativeScene(visit:(scene:Scene,physics:PhysicsEngine)=>Promise<void>) {
  const wasm=join(dirname(createRequire(import.meta.url).resolve("@babylonjs/havok")),"HavokPhysics.wasm");
  const native=await Havok({wasmBinary:new Uint8Array(await readFile(wasm)).buffer});
  const engine=new NullEngine(),scene=new Scene(engine);
  try{
    scene.useRightHandedSystem=true;
    if(!scene.enablePhysics(Vector3.Zero(),new HavokPlugin(false,native)))
      throw new Error("MB2 walkthrough Havok initialization failed");
    const physics=scene.getPhysicsEngine();
    if(!(physics instanceof PhysicsEngine))throw new Error("Expected owned native physics scene");
    await visit(scene,physics);
  }finally{scene.dispose();engine.dispose()}
}

/** Byte comparator for the original contact stream (preserves signs and
 * Float32 winding; kinematic correctness is checked in a separate test). */
const bytes=(a:ArrayBufferView)=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);

it("prepares exact owned MB2 contact stock without modifying the projection or binding moving leaves",async()=>{
  const mid=await preparePrivateWalkthrough(1),near=await preparePrivateWalkthrough(0);
  const old=buildDressedLevel(1);
  // Excluding the two movable visual leaf groups does not manufacture
  // a walkable contact or modify the input version of the original map.
  expect(bytes(mid.contact).equals(bytes(old.contact))).toBe(true);
  expect(mid.ports).toEqual(old.ports);
  expect(mid.ports).toHaveLength(26);
  expect(mid.model.mechanisms).toBeUndefined();
  // The stationary console also uses gate-leaf paint: check the owning
  // moving parts, not the material shared by unrelated static surfaces.
  const movingLeaves = [...(surveyedLayout().rigged ?? [])]
    .flatMap(id=>[id+".leaf.left",id+".leaf.right"]);
  expect(movingLeaves).toHaveLength(4);
  for (const id of movingLeaves) {
    expect(old.meshes.some(m=>m.part===id)).toBe(true);
    expect(mid.model.meshes.some(m=>m.part===id)).toBe(false);
  }
  expect(mid.model.meshes.some(m=>m.material.endsWith("-gate-leaf"))).toBe(true);
  expect(mid.grant.pins).toEqual(near.grant.pins);
  const inflated=Buffer.concat(mid.candidates.map(c=>bytes(c.collision.positions)));
  expect(inflated.equals(bytes(old.contact))).toBe(true);
  expect(new Set(mid.candidates.map(c=>c.owner)).size).toBe(mid.candidates.length);
  expect(mid.candidates.some(c=>c.owner.startsWith("walk:mb2-cargo-"))).toBe(true);
  expect(mid.candidates.filter(c=>c.owner.startsWith("walk:mb2-shell-")).length).toBeGreaterThan(1);
  expect(mid.candidates.length).toBeLessThanOrEqual(staticContactLimits.bodies);
  for(const [i,c] of mid.candidates.entries()) {
    expect(c.owner).toBe(mid.grant.pins[i]?.owner);
    expect(c.collision.positions.length).toBeLessThanOrEqual(staticContactLimits.elementsPerBuffer);
    expect(c.collision.positions.length%9).toBe(0);
    expect(c.collision.indices.every((n,i)=>n===i)).toBe(true);
  }
  expect(mid.candidates.reduce((n,c)=>n+c.collision.positions.byteLength+c.collision.indices.byteLength,0))
    .toBeLessThanOrEqual(staticContactLimits.totalBytes);
});

it("rejects a partial or altered MB2 collision claim, then retires the adopted native bodies",async()=>{
  const sceneData=await preparePrivateWalkthrough(1),{grant,candidates}=sceneData;
  const stamp={frame:grant.frame,epoch:grant.epoch,tick:grant.tick};
  await inNativeScene(async(scene,physics)=>{
    await expect(activateStaticContacts(scene,grant,candidates.slice(1),()=>stamp))
      .rejects.toThrow("complete bounded solid set");
    expect(physics.getBodies()).toHaveLength(0);
    const altered=candidates.map(a=>a.owner.startsWith("walk:mb2-cargo-")?{
      ...a, collision:{...a.collision,positions:a.collision.positions.map((x,i)=>i===0?x+.02:x)},
    }:a);
    await expect(activateStaticContacts(scene,grant,altered,()=>stamp)).rejects.toThrow("retained pin");
    expect(physics.getBodies()).toHaveLength(0);
    expect(scene.transformNodes).toHaveLength(0);
    const owned=await activateStaticContacts(scene,grant,candidates,()=>stamp);
    if(owned.kind!=="Activated")throw new Error("MB2 exact grant was not adopted");
    expect(owned.triangles).toBe(sceneData.contact.length/9);
    expect(new Set(physics.getBodies().map(b=>owned.current().owners.get(b))))
      .toEqual(new Set(grant.pins.map(p=>p.owner)));
    owned.dispose();
    owned.dispose();
    expect(physics.getBodies()).toHaveLength(0);
    expect(owned.current().covered).toBeUndefined();
  });
},18000);

it("walks multiple MB2 sectors on a single adopted native contact lease and refuses a retired stamp",async()=>{
  const prepared=await preparePrivateWalkthrough(1),{grant,candidates,contact}=prepared;
  const actor=groundedCapsuleProfile;
  const atlas=lowerRouteAtlas(contact,actor.radius+actor.skinMetres+.05);
  const signed=([
    ["d0270",-1],["d0270",1],["d0276",1],["d0276",-1],
    ["d0157",1],["d0157",-1],["d0159",1],["d0159",-1],
    ["d0165",1],["d0165",-1],["d0175",-1],["d0175",1],
    ["d0155",-1],["d0155",1],
  ] as const).map(([id,sign])=>{
    const point=atlas.mouths.find(m=>m.gate.endsWith(id)&&m.sign===sign)?.point;
    const gate=surveyedLayout().gates.find(g=>g.id.endsWith(id));
    if(!point||!gate)throw new Error("Unavailable MB2 approach "+id+":"+sign);
    return {id,sign,point,gate};
  });
  const first=signed[0]!,last=signed.at(-1)!;
  await inNativeScene(async(scene,physics)=>{
    let tick:number=grant.tick,epoch:number=grant.epoch;
    const current=()=>({frame:grant.frame,epoch,tick});
    const lease=await activateStaticContacts(scene,grant,candidates,current);
    if(lease.kind!=="Activated")throw new Error("Incomplete owned MB2 static scene");
    const walker=createGroundedTraversal(scene,lease.current,actor);
    let distance=0,crossed=0;
    try{
      const placed=walker.reset(current(),[first.point[0],1.03,first.point[1]]);
      expect(placed.kind).toBe("Placed");
      for(let i=1;i<signed.length;i++){
        const from=signed[i-1]!,to=signed[i]!;
        const route=atlas.itinerary(from.point,to.point);
        expect(route.length,from.id+" to "+to.id).toBeGreaterThan(0);
        if(from.id===to.id){
          expect(route.length,"direct passage "+to.id).toBeLessThan(12);
          const axis=to.gate.axis===0?0:1, centre=to.gate.at[to.gate.axis];
          expect((from.point[axis]-centre)*from.sign).toBeGreaterThan(0);
          expect((to.point[axis]-centre)*to.sign).toBeGreaterThan(0);
        }
        for(const [x,z] of route){
          for(let sub=0;sub<8;sub++){
            const [u,,v]=walker.snapshot()!.centre;
            const dx=x-u,dz=z-v,d=Math.hypot(dx,dz);
            if(d<.001)break;
            const ratio=1/Math.max(actor.stepMetres,d);
            tick++;
            const moved=walker.step(current(),[dx*ratio,dz*ratio]);
            if(moved.kind!=="Moved")throw new Error(JSON.stringify({
              route:from.id+":"+from.sign+" to "+to.id+":"+to.sign,
              at:[u,v],wanted:[x,z],distance,moved,
            }));
            expect(moved.pose.support.startsWith("walk:mb2-shell-")).toBe(true);
            const [X,,Z]=moved.pose.centre;
            const stride=Math.hypot(X-u,Z-v);
            expect(stride).toBeLessThanOrEqual(actor.stepMetres+1e-6);
            distance+=stride;
          }
          const [u,,v]=walker.snapshot()!.centre;
          expect(Math.hypot(x-u,z-v),"continuous walking, no skipped step").toBeLessThan(.001);
        }
        crossed+=Number(from.id===to.id);
      }
      const accepted=walker.snapshot()!;
      expect(Math.hypot(accepted.centre[0]-last.point[0],accepted.centre[2]-last.point[1])).toBeLessThan(.001);
      expect(distance).toBeGreaterThan(120);
      expect(crossed).toBe(7);
      console.info("Private MB2 owned native walk:",distance.toFixed(2),"m;",crossed,"gates;",tick-grant.tick,
        "strides;",lease.bodies,"assigned bodies;",lease.triangles,"static triangles");
      epoch++;
      expect(lease.current().covered).toBeUndefined();
      expect(walker.step(current(),[1,0])).toEqual({kind:"Incomplete",reason:"stale"});
      expect(walker.snapshot()).toBe(accepted);
    }finally{walker.dispose();lease.dispose()}
    expect(physics.getBodies()).toHaveLength(0);
  });
},22000);
