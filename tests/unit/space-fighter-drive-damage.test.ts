import { expect, it, vi } from "vitest";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import type { GalleryEmissionControl, GalleryMesh } from "@scenurgy/asset-sdk";
import { buildFlight, type FlightExhaust } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { EmissionBank } from "../../apps/client/gallery/rendering/emission-bank";
import { bindMechanisms } from "../../apps/client/gallery/interactions/partition";
import { driveLenses } from "../../apps/client/games/space/drive-smoke/lens";
import { driveSocket, failedDriveMask } from "../../apps/client/games/space/drive-smoke/policy";
import { fighterDriveSmoke } from "../../apps/client/games/space/drive-smoke/view";
import { claimVapor, vaporPerCraft, vaporVelocity } from "../../apps/client/games/space/drive-smoke/vapor";

const origin={x:0,y:0,z:0};
const pose={id:"wing-1",integrity:0.14,disabled:false,
  rotation:{x:0,y:0,z:0,w:1},position:origin,velocity:origin,speed:15};
const exhaust=(x:number):FlightExhaust=>({position:[x,1,-12],direction:[0,0,-1],radius:1,rgb:0xff8040});

it("fails a stable selected aperture without killing healthy engines or touching capitals", async () => {
  const craft = await buildFlight("x-wing",{lod:"far",geometry:"eco"});
  const a=[exhaust(-4),exhaust(-1),exhaust(3),exhaust(5)];
  const b=[a[2]!,a[1]!,a[3]!,a[0]!];
  const failing=(r:readonly FlightExhaust[],integrity:number)=>{
    const mask=failedDriveMask(craft.profile,{...pose,integrity},r,36);
    return r.filter((_,i)=>mask&(1<<i)).map(x=>x.position[0]).sort();
  };
  expect(failing(a,0.24)).toHaveLength(1);
  expect(failing(a,0.14)).toHaveLength(2);
  expect(failing(a,0.14)).toEqual(failing(b,0.14));
  for(const integrity of [0,0.36,0.6,1,NaN])expect(failing(a,integrity)).toHaveLength(0);
  expect(failedDriveMask(craft.profile,{...pose,shield:0},a,36)).toBe(0);
  expect(failedDriveMask(craft.profile,{...pose,disabled:true},a,36)).toBe(0);
  expect(failedDriveMask(craft.profile,pose,a,36,true)).toBe(0);
  const socket=driveSocket({position:{x:8000,y:50,z:6000}, rotation:{x:0,y:Math.SQRT1_2,z:0,w:Math.SQRT1_2}},
    exhaust(3),[1,0,-10]);
  expect(socket.origin.x).toBeCloseTo(7997.88,7);
  expect(socket.origin.y).toBe(51);
  expect(socket.origin.z).toBeCloseTo(5998,7);
  expect(socket.direction.x).toBeCloseTo(-1,7);
});

it("splits slotless legacy nozzles without inventing authored emission slots", () => {
  // A runtime part path may contain a slash and colon, unlike a LocalId.
  const part = "legacy:drives/nozzles";
  const source: GalleryMesh = {
    part, material:"glass", color:[1,0.5,0.2], emission:2,
    positions:Float32Array.of(-4.2,0.8,-12,-3.8,0.8,-12,-4,1.2,-12,
       3.8,0.8,-12,4.2,0.8,-12,4,1.2,-12),
    indices:Uint16Array.of(0,1,2,3,4,5),
  };
  const control: GalleryEmissionControl = {id:"nozzles",kind:"emission",
    label:"Drives",initial:1,durationTicks:1,parts:[part],materials:["glass"]};
  const outlets = [exhaust(-4),exhaust(4)];
  const cut = driveLenses(source,control,outlets);
  expect(cut.map(d=>d.outlet)).toEqual([0,1]);
  expect(cut.map(d=>d.mesh.indices.length)).toEqual([3,3]);
  const bank=new EmissionBank();
  bank.install([control]);
  for(const {mesh} of cut){
    expect(mesh.part).toBe(part);
    expect(mesh.surfaces).toBeUndefined();
    expect(bank.forMesh(mesh)).toBe(control);
  }
  const restricted: GalleryEmissionControl = {...control,
    ratings:[{material:"glass",emission:2,slots:["unmapped-drive-stock"]}]};
  expect(driveLenses(source,restricted,outlets.slice())).toEqual([{mesh:source}]);
});

for(const [model,lod] of [
  ["x-wing","near"],["x-wing","mid"],["x-wing","far"],
  ["tie-fighter","near"],["tie-fighter","mid"],["tie-fighter","far"],
] as const) it("actually extinguishes and restores surviving engine paint "+model+" "+lod,async()=>{
  const raw=await buildFlight(model,{lod,geometry:"eco"});
  const outlets=raw.exhausts;
  expect(outlets.length).toBeGreaterThan(0);
  const mask=failedDriveMask(raw.profile,{...pose,integrity:.31},outlets,859);
  expect(mask).toBeGreaterThan(0);
  const sources=bindMechanisms({meshes:raw.model.meshes,emissionControls:raw.engines});
  const bank=new EmissionBank();
  bank.install(raw.engines);
  let named=0;
  const hot:{m:PBRMaterial; outlet:number}[]=[];
  for (const source of sources.meshes){
    const c=bank.forMesh(source);
    if(!c)continue;
    const cut=driveLenses(source,c,outlets);
    expect(cut.reduce((a,d)=>a+d.mesh.indices.length,0)).toBe(source.indices.length);
    for(const d of cut){
      if(d.outlet===undefined)continue;
      const circuit=bank.forMesh(d.mesh);
      if(!circuit)continue;
      const m={albedoColor:new Color3(),emissiveColor:new Color3()} as PBRMaterial;
      bank.attach(circuit,d.mesh,m,d.outlet);
      hot.push({m,outlet:d.outlet});
      named |= 1<<d.outlet;
    }
  }
  console.log("FIGHTER_LENSES",model,lod,outlets.length,named,mask,hot.length);
  expect(named&mask).toBe(mask);
  if(outlets.length>1)expect(named&~mask).toBeGreaterThan(0);
  for(const c of raw.engines)bank.set(c,0.71,mask);
  for(const {m,outlet} of hot){
    const e=m.emissiveColor;
    expect(e.r+e.g+e.b>0).toBe(!(mask&(1<<outlet)));
  }
  for(const c of raw.engines)bank.set(c,0.71);
  expect(hot.every(({m:{emissiveColor:c}})=>c.r+c.g+c.b>0)).toBe(true);
},20000);

it("gives a dark nozzle an outboard curl and an inertial wake without overbooking one craft",()=>{
  const lip={x:2,y:0,z:-4},axis={x:0,y:0,z:-1},radius=.5,phase=0;
  const still=vaporVelocity({position:origin,velocity:origin},lip,axis,radius,phase);
  expect(still.x).toBeGreaterThan(.6);
  expect(still.z).toBeLessThan(-2);
  const fast=vaporVelocity({position:origin,velocity:{x:0,y:0,z:100}},lip,axis,radius,phase);
  expect(fast.x).toBe(still.x);
  expect(fast.z).toBeGreaterThan(60);
  expect(fast.z).toBeLessThan(80); // A freely released cloud trails the actual ship.
  const centred=vaporVelocity({position:origin,velocity:origin},{x:0,y:-4,z:0},{x:0,y:-1,z:0},radius,.26);
  expect(Object.values(centred).every(Number.isFinite)).toBe(true);
  expect(centred.y).toBeLessThan(-2);
  const puffs=Array.from({length:32},(_,n)=>({id:n<vaporPerCraft?"pilot":"npc",age:n<vaporPerCraft?n/10:(n-10)*.10,span:3}));
  expect(claimVapor(puffs,"pilot")).toBe(puffs[vaporPerCraft-1]);
  expect(claimVapor(puffs,"other")).toBe(puffs[31]);
  puffs[31]!.age=-1;
  expect(claimVapor(puffs,"other")).toBe(puffs[31]);
  expect(claimVapor(puffs,"pilot")).toBe(puffs[vaporPerCraft-1]);
});

it("keeps a bounded live plume and cleans up after recovery, loss of mount, and reset",()=>{
  const engine=new NullEngine(), scene=new Scene(engine);
  try {
    const cam=new TargetCamera("flight",new Vector3(0,3,-25),scene);
    const trails=fighterDriveSmoke(scene), e={outlets:[exhaust(-4),exhaust(4)],pose,centre:[0,0,0] as const,power:.7,failed:1};
    let hot=false;
    for(let i=0;i<82;i++){
      trails.frame([e],cam,origin,0.04);
      hot ||= trails.sparks>0;
      expect(trails.active).toBeLessThanOrEqual(32);
    }
    expect(hot).toBe(true);
    expect(trails.active).toBeGreaterThan(3);
    const prior=trails.active;
    trails.frame([e],cam,origin,0);
    expect(trails.active).toBe(prior);
    trails.frame([{...e,failed:0}],cam,origin,0.04);
    expect(trails.active).toBeGreaterThan(0);
    for(let i=0;i<8;i++)trails.frame([],cam,origin,0.16);
    expect(trails.active).toBe(0);
    expect(trails.visible).toBe(0);
    trails.frame([e],cam,origin,0.04);
    expect(trails.active).toBeGreaterThan(0);
    trails.reset();
    expect(trails.active).toBe(0);
    trails.dispose();
  }finally{scene.dispose();engine.dispose();}
});

// The mount is sampled at the *end* of a presentation step. Inspect the
// actual uniform stream, not just an emitter count: a plume can be alive
// even while its newest sprite is buried inside or ahead of the fighter.
for (const [model, lod] of [
  ["x-wing", "near"],
  ["tie-fighter", "far"],
] as const) it("releases vapor at the current rotating " + model + " outlet before advection", async () => {
  const raw = await buildFlight(model, { lod, geometry: "eco" });
  const engine = new NullEngine(), scene = new Scene(engine);
  const arrays = vi.spyOn(ShaderMaterial.prototype, "setArray4");
  try {
    const cam = new TargetCamera("flight", new Vector3(0, 3, -25), scene);
    const trails = fighterDriveSmoke(scene);
    const field = arrays.mock.calls.find(([key]) => key === "field")?.[1];
    const flow = arrays.mock.calls.find(([key]) => key === "flow")?.[1];
    if (!field || !flow) throw Error("Fighter vapor did not bind the position and flow streams");
    const anchor = { x: 8100, y: -2800, z: 3900 };
    const moving = {
      ...pose, id: model + "-moving", position: anchor, integrity: .31,
      velocity: { x: 100, y: 0, z: 0 }, speed: 100,
      rotation: { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 },
    };
    const failed = failedDriveMask(raw.profile, moving, raw.exhausts, 859);
    const outlet = raw.exhausts.find((_, i) => failed & (1 << i));
    if (!outlet) throw Error("Expected one real failed aperture");
    const f = { outlets: raw.exhausts, pose: moving, centre: raw.center, power: .7, failed };
    const { origin: lip, direction } = driveSocket(moving, outlet, raw.center);
    // Compare smooth play, a slow frame and a stall beyond the visual cap.
    for (const dt of [1 / 120, 1 / 60, 1 / 30, .125, .35]) {
      trails.reset();
      trails.frame([f], cam, anchor, dt);
      expect(trails.active).toBe(1);
      expect(field.slice(0, 3)).toEqual([lip.x - anchor.x, lip.y - anchor.y, lip.z - anchor.z]);

      // Capture the released puff's speed from its assigned, stable noise seed.
      // Moving the origin and pausing must not advance, emit or teleport it.
      const seed = flow[3];
      if (seed === undefined) throw Error("Unseeded vapor");
      const v = vaporVelocity(moving, lip, direction, outlet.radius, seed);
      const next = { ...anchor, x: anchor.x + 4 };
      const frame = { ...f, pose: { ...moving, position: next } };
      trails.frame([frame], cam, next, .04);
      expect(trails.active).toBe(1);
      expect(field[0]).toBeCloseTo(lip.x - next.x + v.x * .04, 8);
      const paused = field.slice();
      trails.frame([frame], cam, next, 0);
      expect(field).toEqual(paused);

      // At the next scheduled release the mount has turned. The old puff
      // coasts independently; only the new one sees the current orientation.
      const pivot = { ...next, z: next.z + 12 };
      const turned = { ...moving, position: pivot, rotation: pose.rotation,
        velocity: { x: 0, y: 0, z: 100 } };
      const current = driveSocket(turned, outlet, raw.center).origin;
      trails.frame([{ ...f, pose: turned }], cam, pivot, .12);
      expect(trails.active).toBe(2);
      expect(field.slice(4, 7)).toEqual([current.x - pivot.x, current.y - pivot.y, current.z - pivot.z]);
      expect(field[0]).toBeCloseTo(lip.x - pivot.x + v.x * .16, 8);
      expect(field[1]).toBeCloseTo(lip.y - pivot.y + v.y * .16, 8);
      expect(field[2]).toBeCloseTo(lip.z - pivot.z + v.z * .16, 8);
    }
    trails.dispose();
  } finally {
    arrays.mockRestore();
    scene.dispose();
    engine.dispose();
  }
}, 20000);
