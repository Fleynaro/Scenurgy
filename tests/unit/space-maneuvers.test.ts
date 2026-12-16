import { expect, it } from "vitest";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { FlightCamera } from "../../apps/client/games/space/camera";
import { FlightInputs } from "../../apps/client/games/space/controls";
import { SpaceFlight, type SpacePose, type Vec3 } from "../../apps/client/games/space/physics";

const dt = 1/120;
const arc = Math.PI, full = 2*arc;
const vector = ({x,y,z}:Vec3) => new Vector3(x,y,z);
const forward = (p:SpacePose) => {
  const { x,y,z,w } = p.steering ?? p.rotation;
  return new Vector3(2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y)).normalize();
};
function emulate() {
  const input = new FlightInputs();
  const sim = new SpaceFlight([{id:"fictional pilot",position:{x:0,y:0,z:0},half:{x:2,y:1,z:3}}]);
  function pose() {
    const p=sim.sample()[0];
    if (!p || !p.drive) throw Error("Missing Classic pilot");
    return p;
  }
  function tick(ticks = 1) {
    return Array.from({length:ticks},()=>{
      sim.step(dt,input.sample(dt,1.45));
      return pose();
    });
  }
  function move() {
    input.key("KeyW",true);
    tick(85);
    input.key("KeyW",false);
    return pose();
  }
  const tap=()=>{
    input.key("AltLeft",true);
    input.key("AltLeft",false);
  };
  return { input, sim, pose, tick, move, tap };
}

it("uses a genuine single edge for one complete roll, even when instantly released", () => {
  const flight=emulate(), start=flight.move();
  // OS repeat, second Alt held, and a virtual mirror do not invent edges.
  flight.input.key("AltLeft",true);
  flight.input.key("AltLeft",true);
  flight.input.key("AltRight",true);
  flight.input.press("autoRoll",true);
  flight.input.key("AltLeft",false);
  flight.input.key("AltRight",false);
  flight.input.press("autoRoll",false);
  expect(flight.input.sample().trick?.presses).toBe(1);
  const trace=flight.tick(280);
  const spins=trace.filter(i=>i.trick?.kind==="roll");
  expect(spins.length).toBeGreaterThan(130);
  expect(spins.filter(i=>i.trick?.phase===1)).toHaveLength(1);
  expect(spins[0]!.drive?.autoRoll).toBe(true);
  const end=spins.at(-1)!;
  expect(end.bank).toBeCloseTo(full,11);
  expect(end.viewBank).toBe(start.viewBank);
  expect(Vector3.Distance(forward(end),forward(start))).toBeLessThan(1e-10);
  expect(end.speed).toBeCloseTo(start.speed,11);
  expect(end.drive?.charge).toBeCloseTo(1-spins.length*dt/4,11);
  expect(flight.pose().bank).toBe(end.bank);
  expect(flight.pose().trick).toBeUndefined();
  const manual=emulate();
  manual.move();
  manual.input.key("KeyD",true);
  manual.tick(spins.length);
  expect(manual.pose().bank).toBeLessThan(full*.4);
});

it("repeats only complete powered cycles and stops repeating on release", () => {
  const flight=emulate();
  flight.move();
  flight.input.key("AltLeft",true);
  const enough=flight.tick(310);
  expect(enough.filter(i=>i.trick?.phase===1)).toHaveLength(1);
  expect(flight.pose().trick?.kind).toBe("roll");
  expect(flight.pose().bank).toBeGreaterThan(full);
  flight.input.key("AltLeft",false);
  expect(flight.tick(620).filter(i=>i.trick?.phase===1)).toHaveLength(1);
  expect(flight.pose().bank).toBeCloseTo(2*full,10);
  const held=emulate();
  held.move(); held.input.key("AltLeft",true);
  expect(held.tick(750).filter(i=>i.trick?.phase===1)).toHaveLength(2);
  const charge=held.pose().drive?.charge;
  expect(charge).toBeLessThan(.1);
  held.tick(125); // even after a long hold, no automatic recharge/pulse
  expect(held.pose().drive?.charge).toBe(charge);
  expect(held.pose().bank).toBeCloseTo(2*full,10);
});

it("turns back exactly 180° around a travelled and eased curve without a speed step", () => {
  const f=emulate(), start=f.move();
  f.tap();
  expect(f.tick(8).every(i=>!i.trick)).toBe(true);
  const before=f.pose();
  f.input.key("KeyA",true); // choose the other side, never duplicate manual roll
  f.tap();
  const first=f.tick()[0]!;
  f.input.key("KeyA",false);
  const all=[first,...f.tick(266)];
  const turn=all.filter(v=>v.trick?.kind==="reverse");
  expect(turn.length).toBeGreaterThan(240);
  expect(turn.filter(v=>v.trick?.phase===1)).toHaveLength(1);
  expect(all.some(i=>i.trick?.kind==="roll")).toBe(false);
  const final=turn.at(-1)!, mid=turn[Math.floor(turn.length/2)]!;
  expect(Vector3.Dot(forward(start),forward(final))).toBeCloseTo(-1,12);
  expect(Math.abs(Vector3.Dot(forward(start),forward(mid)))).toBeLessThan(.03);
  expect(final.bank).toBeCloseTo(-full,12);
  expect(final.position.x).toBeLessThan(-19);
  expect(mid.position.z).toBeGreaterThan(before.position.z+14);
  const rates:number[]=[];
  for (let i=0;i<turn.length;i++) {
    const p=turn[i]!,prev=turn[i-1]??before;
    expect(p.speed).toBeCloseTo(start.speed,11);
    const travelled=vector(p.position).subtract(vector(prev.position));
    expect(travelled.length()).toBeCloseTo(start.speed * dt,10);
    expect(Vector3.Dot(travelled.normalize(),forward(p))).toBeCloseTo(1,10);
    rates.push(Math.acos(Math.min(1,Math.max(-1,Vector3.Dot(forward(p),forward(prev)))))/dt);
  }
  const peak=Math.max(...rates);
  expect(rates[0]).toBeLessThan(peak*.02);
  expect(rates.at(-1)).toBeLessThan(peak*.02);
  expect(rates[16]).toBeGreaterThan(rates[8]!);
  expect(rates.at(-17)).toBeGreaterThan(rates.at(-9)!);
  expect(Math.max(...rates.slice(1).map((v,i)=>Math.abs(v-rates[i]!)))).toBeLessThan(.07);
  expect(f.pose().trick).toBeUndefined();
});

it("protects the committed roll budget from concurrent Shift and admits no free reversal", () => {
  const f=emulate();
  f.move();
  // Spend some charge before the reverse, then hold boost while its own
  // payment is reserved. There should not be enough charge for a second.
  f.input.key("ShiftLeft",true);
  f.tick(370);
  f.input.key("ShiftLeft",false);
  f.tap(); f.tick(8); f.tap(); f.tick(1);
  f.input.key("ShiftLeft",true);
  const trace=f.tick(290);
  expect(trace.filter(i=>i.trick?.phase===1)).toHaveLength(1);
  expect(f.pose().bank).toBeCloseTo(full,11);
  expect(f.pose().drive?.charge).toBe(0);
  const bank=f.pose().bank;
  f.tap(); f.tick(8); f.tap();
  expect(f.tick(350).every(i=>!i.trick)).toBe(true);
  expect(f.pose().bank).toBe(bank);
  expect(f.pose().drive?.charge).toBe(0);
});

it("does not rotate at rest, while braking or from stale free-look/pause edges", () => {
  const f=emulate();
  f.tap(); f.tick(8); f.tap(); f.tick(280);
  expect(f.pose()).toMatchObject({ position:{x:0,y:0,z:0}, bank:0, speed:0 });
  f.move(); f.tap();
  f.input.key("KeyS",true);
  f.input.key("KeyS",false); // even a completed brake tap invalidates a pending trick
  expect(f.tick(300).every(i=>!i.trick)).toBe(true);
  f.input.blockTricks(true); f.tap(); f.tap();
  f.input.blockTricks(false);
  expect(f.tick(300).every(i=>!i.trick)).toBe(true);
  f.tap(); f.tick(8);
  f.input.clear(); f.sim.clearSteering();
  expect(f.tick(300).every(i=>!i.trick)).toBe(true);
  f.tap(); f.tick(8); f.tap(); f.tick(37);
  expect(f.pose().trick?.kind).toBe("reverse");
  f.input.key("Space",true);
  const atBrake=f.tick()[0]!;
  expect(atBrake.trick).toBeUndefined();
  expect(f.tick(300).at(-1)?.bank).toBe(atBrake.bank);
  expect(f.pose().speed).toBe(0);
});

it("reveals the double turn outside, settles back to the selected lens, and honors reduced motion", () => {
  function lens(enabled:boolean) {
    const target={position:Vector3.Zero(),rotationQuaternion:Quaternion.Identity(),
      getEngine:()=>({getAspectRatio:()=>1.8})} as unknown as TargetCamera;
    const live=new FlightCamera(target,[2,1,3],[0,0,0],[0,.44,.55],enabled);
    live.cycle(); // start in the actual first-person lens
    return {live,target};
  }
  const f=emulate(), start=f.move(), normal=lens(true), reduced=lens(false), obstructed=lens(true);
  for(const item of [normal,reduced,obstructed])item.live.frame(start,dt);
  f.tap(); f.tick(8); f.tap();
  let maxMix=0, longest=0, jump=0, leastCentred=1;
  for(const p of f.tick(295)) {
    const before=normal.target.position.clone();
    normal.live.frame(p,dt);
    reduced.live.frame(p,dt);
    obstructed.live.frame(p,dt,false);
    expect(normal.live.name).toBe("Cockpit");
    expect(reduced.live.cinematicMix).toBe(0);
    expect(obstructed.live.cinematicMix).toBe(0);
    jump=Math.max(jump,Vector3.Distance(normal.target.position,before));
    longest=Math.max(longest,normal.target.position.length());
    maxMix=Math.max(maxMix,normal.live.cinematicMix);
    const q=normal.target.rotationQuaternion;
    if (q && normal.live.cinematicMix > .93) {
      const look=Vector3.Forward().applyRotationQuaternion(q);
      leastCentred=Math.min(leastCentred,Vector3.Dot(look,normal.target.position.scale(-1).normalize()));
    }
  }
  expect(maxMix).toBeGreaterThan(.9);
  expect(longest).toBeGreaterThan(8);
  expect(leastCentred).toBeGreaterThan(.75);
  expect(jump).toBeLessThan(1.5);
  for(let i=0;i<150;i++)normal.live.frame(f.pose(),dt);
  expect(normal.live.inCockpit).toBe(true);
  expect(normal.live.cinematicMix).toBeLessThan(.0001);
  expect(Vector3.Distance(normal.target.position,reduced.target.position)).toBeLessThan(.0001);
});
