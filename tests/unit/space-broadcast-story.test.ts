import { expect, it } from "vitest";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import type { Battle } from "../../apps/client/games/space/battle";
import { Director, type Shot } from "../../apps/client/games/space/broadcast/director";
import { CameraRig } from "../../apps/client/games/space/broadcast/framing";
import type { Cue } from "../../apps/client/games/space/broadcast/moments";
import type { SpacePose } from "../../apps/client/games/space/physics";

// Synthetic inputs to a read-only unit only. The browser scenario runs
// actual game events, never these fixtures or authored actor movements.
const plan: Battle = {
  seed: 126, scale: 1, observe: true, difficulty:"standard",
  parts: Array.from({length:6},(_,i)=>({
    ally:i<3, capital:i%3===0, duty:i%3===0?"carrier":"multirole",
    mark:{x:0,y:0,z:0},
  })),
};
const zero={x:0,y:0,z:0};
function sample(opposite=false):SpacePose[] {
  return plan.parts.map((_,i)=>({
    id:"flight-"+String(i),position:{x:0,y:0,z:i===4?110:0},
    velocity:zero, rotation:opposite && i===4 ? {x:0,y:1,z:0,w:0}:{...zero,w:1},
    speed:0,integrity:1,disabled:false,
  }));
}
function exchange(from:number,to:number,age=0.01):Cue {
  return {age,event:{kind:"launch",position:zero,exchange:{from,to,duration:0.7,loss:0}}};
}
const seat=(i:number)=>i===1 || i===4;
function begin(poses:SpacePose[]) {
  const d=new Director(plan);
  expect(d.frame(0,poses,[],seat).angle).toBe("Fleet");
  expect(d.frame(3,poses,[],seat).angle).toBe("Capital");
  expect(d.frame(4.21,poses,[exchange(1,4,0.68)],seat).story).toBeUndefined();
  const first=d.frame(4.24,poses,[exchange(1,4)],seat);
  expect(first).toMatchObject({subject:1,other:4,story:{started:4.24,from:1,to:4}});
  return {d,first};
}

it("holds an actual pursuit through unrelated traffic; no imaginary rear cockpit or recycled flash",()=>{
  const poses=sample();
  const {d,first}=begin(poses);
  expect(first.story?.beat).toBe("Pursuit");
  const noise=Array.from({length:32},()=>exchange(2,5));
  expect(d.frame(4.85,poses,noise,seat)).toBe(first);
  expect(d.frame(5.1,poses,noise,seat)).toBe(first);
  const cut=d.frame(5.2,poses,[...noise,exchange(4,1)],seat);
  expect(cut).toMatchObject({angle:"Cockpit",subject:1,other:4,story:{started:4.24}});
  expect(d.frame(5.2,poses,[],seat)).toBe(cut);
  const reverse=d.frame(6.31,poses,[exchange(1,4)],seat);
  expect(reverse).toMatchObject({angle:"Exchange",subject:4,other:1,story:{beat:"Reverse"}});
  expect(reverse.sign).toBe(first.sign);
  expect(d.frame(7.98,poses,noise,seat).story?.beat).toBe("Release");
  expect(d.frame(9.3,poses,noise,seat).story?.from).toBe(2);
  expect(d.frame(11.6,poses,noise,seat).story?.beat).toBe("Release");
  expect(d.frame(13,poses,noise,seat).angle).toBe("Fleet");
});

it("cuts only to current opposing windows, exchanges glass safely, and holds a genuine loss",()=>{
  const poses=sample(true);
  const {d}=begin(poses);
  expect(d.frame(5.1,poses,[exchange(1,4)],seat)).toMatchObject({angle:"Cockpit",subject:1});
  expect(d.frame(6.1,poses,[exchange(4,1)],seat)).toMatchObject({angle:"Cockpit",subject:4,other:1});
  const body=poses[4];
  if(!body) throw Error("Missing test occurrence");
  poses[4]={...body,disabled:true,integrity:0};
  const lost=d.frame(6.18,poses,[{age:0.03,event:{kind:"disabled",position:body.position,id:body.id}}],seat);
  expect(lost).toMatchObject({subject:1,other:-1,story:{beat:"Loss",burst:body.position}});
  expect(d.frame(7.1,poses,[exchange(2,5)],seat)).toBe(lost);
  expect(d.frame(7.9,poses,[],seat).angle).toBe("Fleet");
  d.reset();
  expect(d.frame(0,poses,[],seat).story).toBeUndefined();
});

it("never waits on an obscured or absent station; no chatter or early new pair",()=>{
  const poses=sample(true);
  const {d}=begin(poses);
  const old=d.frame(5.18,poses,[exchange(1,4)],seat);
  expect(old.angle).toBe("Cockpit");
  expect(d.frame(5.33,poses,[exchange(5,2)],()=>false).story?.beat).toBe("Release");
  const noSeat=begin(poses).d;
  expect(noSeat.frame(5.32,poses,[exchange(1,4)],()=>false).story?.beat).toBe("Reverse");
  expect(noSeat.frame(6.99,poses,[],()=>false,true).angle).toBe("Fleet");
});

it("fits both real silhouettes and drifting streak from a fixed birth, matching screen order across the reverse",()=>{
  for(const [renderWidth,renderHeight] of [[400,870],[1450,768]] as const) {
    const engine=new NullEngine({renderWidth,renderHeight,textureSize:256,deterministicLockstep:false,lockstepMaxSteps:1});
    const scene=new Scene(engine);
    try {
      scene.useRightHandedSystem=true;
      const poses=sample();
      const camera=new TargetCamera("tv",Vector3.Zero(),scene);
      const ships=poses.map(()=>({half:[4,3,7] as const,center:[0,0,0] as const}));
      const mounts=poses.map((_,i)=>seat(i)?{lod:"near" as const,cabin:{eye:[0,1,1] as const,inside:()=>{}}}:{lod:"far" as const});
      const rig=new CameraRig(camera,ships,mounts);
      expect(rig.cabin(1,poses[1],poses[4])).toBe(true);
      expect(rig.cabin(4,poses[4],poses[1])).toBe(false);
      const origin={x:2383,y:-5,z:607};
      const start={x:46,y:-15,z:-24};
      let order=0;
      for(const [i,beat] of (["Pursuit","Reverse","Release"] as const).entries()){
        const shot:Shot={angle:"Exchange",sign:-1,at:1+i,duration:1.2,subject:1,other:4,
          story:{beat,started:1,from:1,to:4},streak:{start,born:1+i,duration:0.7,to:4}};
        rig.frame(shot,shot.at+0.35,poses,origin);
        const vp=camera.getViewMatrix(true).multiply(camera.getProjectionMatrix(true));
        const project=(x:number,y:number,z:number)=>{
          const v=Vector3.TransformCoordinates(new Vector3(x-origin.x,y-origin.y,z-origin.z),vp);
          expect(Math.abs(v.x)).toBeLessThan(0.9);
          expect(Math.abs(v.y)).toBeLessThan(0.76);
          expect(Math.abs(v.z)).toBeLessThan(1);
          return v.x;
        };
        for(const z of [0,110]) for(let corner=0;corner<8;corner++)
          project(corner&1?4:-4,corner&2?3:-3,z+(corner&4?7:-7));
        project(23,-7.5,43);
        const dx=project(0,0,110)-project(0,0,0);
        expect(Math.abs(dx)).toBeGreaterThan(0.32);
        if(!order) order=Math.sign(dx);
        expect(Math.sign(dx)).toBe(order);
      }
    } finally {scene.dispose(); engine.dispose();}
  }
});
it("only inserts a close surface flash on an existing socket and releases a separating, damaged pair",()=>{
  const poses=sample();
  const local={...plan,parts:plan.parts.map((p,i)=>i===4?{...p,light:{x:1,y:0,z:5}}:p)};
  const d=new Director(local);
  d.frame(0,poses,[],seat);
  d.frame(3,poses,[],seat);
  d.frame(4.21,poses,[exchange(1,4)],seat);
  // Only 4 has an available cabin; its partner is behind it.
  const flash=d.frame(5.35,poses,[exchange(4,1)],i=>i===4);
  expect(flash).toMatchObject({angle:"Exchange",subject:4,story:{beat:"Flash"}});
  expect(flash.duration).toBeLessThan(1);
  const leaving=poses[4];
  if(!leaving) throw Error("missing subject");
  poses[4]={...leaving,integrity:0.2,velocity:{x:0,y:0,z:32}};
  expect(d.frame(5.99,poses,[],seat).story?.beat).toBe("Breakaway");
});

it("takes both real reaction angles in the same chapter, never an unrelated or stale hit",()=>{
  const poses=sample();
  const body=poses[4];
  if(!body)throw Error("missing subject");
  poses[4]={...body,position:{x:100,y:0,z:0}};
  const {d,first}=begin(poses);
  const flash=(from:number,to:number,age=0.12,id="flight-"+String(to)):Cue=>({
    event:{kind:"hit",id,position:{x:100,y:2,z:5},exchange:{from,to,duration:0.7,loss:0.1}},
    age,
  });
  const unrelated=[flash(2,4),flash(1,4,0.32),flash(1,4,0.04,"flight-5")];
  expect(d.frame(5.04,poses,unrelated,seat)).toBe(first);
  const cut=d.frame(5.09,poses,[flash(1,4)],seat);
  expect(cut).toMatchObject({angle:"Cockpit",subject:4,other:1,story:{started:4.24,reaction:{z:5}}});
  expect(d.frame(5.62,poses,[flash(4,1)],seat)).toBe(cut);
  const reply=d.frame(6.02,poses,[flash(4,1)],seat);
  expect(reply).toMatchObject({angle:"Cockpit",subject:1,other:4,story:{started:4.24,reaction:{z:5}}});
  expect(d.frame(6.55,poses,[],()=>false).story?.beat).toBe("Release");
  const f=begin(poses).d;
  expect(f.frame(5.5,poses,[flash(1,4)],i=>i===1).story?.beat).toBe("Reverse");
});

it("glances through the actual forward canopy without moving the pilot or turning to face astern",()=>{
  const engine=new NullEngine({renderWidth:1440,renderHeight:810,textureSize:256,deterministicLockstep:false,lockstepMaxSteps:1});
  const scene=new Scene(engine);
  try {
    scene.useRightHandedSystem=true;
    const poses=sample();
    const partner=poses[4];
    if(!partner)throw Error("missing partner");
    poses[4]={...partner,position:{x:74,y:10,z:113}};
    const camera=new TargetCamera("tv",Vector3.Zero(),scene);
    const ships=poses.map(()=>({half:[4,3,7] as const,center:[0,0,0] as const}));
    const changes:boolean[]=[];
    const mounts=poses.map((_,i)=>i===1?{lod:"near" as const,
      cabin:{eye:[0,1,1] as const,inside:(value:boolean)=>{changes.push(value);}}}:{lod:"far" as const});
    const rig=new CameraRig(camera,ships,mounts);
    const story={beat:"On board",started:0,from:1,to:4} as const;
    const shot:Shot={angle:"Cockpit",subject:1,other:4,sign:1,at:1,duration:1,story};
    expect(rig.cabin(1,poses[1],poses[4])).toBe(true);
    rig.frame(shot,1.9,poses,zero);
    const vp=camera.getViewMatrix(true).multiply(camera.getProjectionMatrix(true));
    const point=Vector3.TransformCoordinates(new Vector3(74,10,113),vp);
    expect(Math.abs(point.x)).toBeLessThan(0.44);
    const behind={...partner,position:{x:0,y:0,z:-110}};
    poses[4]=behind;
    expect(rig.cabin(1,poses[1],behind)).toBe(false);
    const response={...shot,at:2,story:{...story,reaction:{x:3,y:0,z:-1}}};
    rig.frame(response,2,poses,zero);
    rig.frame(response,2.5,poses,zero);
    expect(camera.position.asArray()).toEqual([0,1,1]);
    expect(Math.abs(camera.rotationQuaternion?.w ?? 0)).toBeGreaterThan(0.99);
    rig.clear();
    expect(changes).toEqual([true,false]);
  } finally {scene.dispose(); engine.dispose();}
});
