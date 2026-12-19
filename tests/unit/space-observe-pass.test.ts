import { expect, it } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import type { Battle } from "../../apps/client/games/space/battle";
import { Director } from "../../apps/client/games/space/broadcast/director";
import { CameraRig } from "../../apps/client/games/space/broadcast/framing";
import type { Cue } from "../../apps/client/games/space/broadcast/moments";
import type { SpacePose } from "../../apps/client/games/space/physics";

const plan: Battle = {
  seed:126, observe:true, scale:1, difficulty:"standard",
  parts:Array.from({length:6},(_,i)=>({
    ally:i<3, capital:i%3===0, duty:i%3===0?"carrier":"multirole",
    mark:{x:0,y:0,z:0}, ...(i===4&&{light:{x:1,y:0,z:5}}),
  })),
};
const zero={x:0,y:0,z:0};
function poses():SpacePose[] {
  return plan.parts.map((_,i)=>({
    id:`flight-${i}`, position:{...zero,z:i===4?110:0}, velocity:zero,
    rotation:{...zero,w:1}, integrity:1, speed:0, disabled:false,
  }));
}
const fromSeat=(i:number)=>i===1||i===4;
const fitting=()=>true;
function cue(from:number,to:number,kind:Cue["event"]["kind"]="launch",
  age=0.01, opt={pass:false,id:`flight-${to}`},
):Cue {
  return {age,event:{kind,id:opt.id,position:zero,end:{x:0,y:1,z:8},exchange:{
    from,to,duration:.7,loss:.05,...(opt.pass&&{pass:true}),
  }}};
}
const pass=(from:number,to:number,age=.02,id=`flight-${to}`)=>cue(from,to,"pass",age,{pass:true,id});
function begin(p:SpacePose[]) {
  const d=new Director(plan);
  d.frame(0,p,[],fromSeat,false,fitting);
  d.frame(3,p,[],fromSeat,false,fitting);
  const first=d.frame(4.24,p,[cue(1,4)],fromSeat,false,fitting);
  expect(first.story).toMatchObject({from:1,to:4,started:4.24});
  return {d,first};
}

it("reframes an eligible genuine pass from a short cosmetic insert; ordinary arrivals do not pay for the Clear cut",()=>{
  const p=poses(),{d,first}=begin(p);
  const insert=d.frame(5.35,p,[cue(4,1)],i=>i===4,false,fitting);
  expect(insert.story?.beat).toBe("Flash");
  const yes=pass(4,1);
  const clear=d.frame(5.59,p,[cue(2,4,"hit"),pass(5,2),yes],i=>i===4,false,fitting);
  expect(clear).toMatchObject({angle:"Exchange",subject:1,other:4,sign:first.sign,
    story:{from:1,to:4,started:4.24,beat:"Clear",cleared:{from:4,to:1}}});
  expect(clear.story?.cleared?.at).toBeCloseTo(5.57);
  expect(d.frame(5.69,p,[yes],fromSeat,false,fitting).story?.beat).toBe("Clear");
  expect(d.passReceipts.filter(x=>x.from===4&&x.to===1)).toHaveLength(1);
  expect(d.frame(7.02,p,[],fromSeat,false,fitting).story).toMatchObject({
    from:1,to:4,started:4.24,beat:"Release",
  });
});

it("gives a short seat time to register but only a matching native actor can settle the already-established chapter",()=>{
  const p=poses(),{d,first}=begin(p);
  const seat=d.frame(5.09,p,[cue(1,4)],fromSeat,false,fitting);
  expect(seat.angle).toBe("Cockpit");
  const good=pass(1,4);
  const noise=[pass(2,4),pass(1,4,.02,"flight-5"),pass(1,4,.7),cue(1,4,"hit",.02,{pass:true,id:"flight-4"})];
  expect(d.frame(5.24,p,[good,...noise],fromSeat,false,fitting).story?.beat).toBe("On board");
  const out=d.frame(5.43,p,noise,fromSeat,false,fitting);
  expect(out).toMatchObject({angle:"Exchange",subject:4,other:1,sign:first.sign,
    story:{beat:"Clear",started:4.24,cleared:{from:1,to:4}}});
  expect(out.story?.cleared?.at).toBeCloseTo(5.22);
  expect(d.passReceipts.every(x=>x.at>=5)).toBe(true);
  d.reset();
  expect(d.passReceipts).toHaveLength(0);
});

it("holds a framed exterior for a live linked streak but does not label an outcome with no native presentation contract",()=>{
  const p=poses(),{d,first}=begin(p);
  const pending=cue(1,4,"launch",.04,{pass:true,id:"flight-1"});
  const continuing=d.frame(5.28,p,[cue(4,1),pending],fromSeat,false,fitting);
  expect(continuing.angle).toBe(first.angle);
  expect(continuing.story?.beat).toBe(first.story?.beat);
  expect(continuing.streak?.end).toEqual({x:0,y:1,z:8});
  // A later frame sees the exact same event object, not another streak.
  const same=d.frame(5.36,p,[{...pending,age:.13}],fromSeat,false,fitting);
  expect(same.streak).toBe(continuing.streak);
  const valid=pass(1,4);
  expect(d.frame(5.92,p,[valid],fromSeat).story?.beat).not.toBe("Clear");
  expect(d.passReceipts).toMatchObject([{from:1,to:4}]);
  expect(d.frame(5.97,p,[valid],fromSeat,false,fitting).story).toMatchObject({
    beat:"Clear",started:4.24,cleared:{from:1,to:4},
  });
});

it("rejects stale or unrelated passes without forcing an empty cockpit or replacing the scene",()=>{
  const p=poses(),{d,first}=begin(p);
  expect(d.frame(5.22,p,[pass(1,4,.7),pass(1,4,.03,"flight-5"),pass(2,4)],fromSeat,false,fitting)).toBe(first);
  expect(d.passReceipts).toMatchObject([{from:2,to:4}]);
});

it("uses actual two mounted drawings and rejects unreadable distant or degenerate exterior axes",()=>{
  const engine=new NullEngine({renderWidth:1366,renderHeight:768,textureSize:256,deterministicLockstep:false,lockstepMaxSteps:1});
  const scene=new Scene(engine);
  try {
    const camera=new TargetCamera("observer",Vector3.Zero(),scene),p=poses();
    const sizes=p.map(()=>({half:[4,3,7] as const,center:[0,0,0] as const}));
    const mounts=p.map(()=>({lod:"near" as const}));
    const mounted=new CameraRig(camera,sizes,mounts);
    const a=p[1],b=p[4]; if(!a||!b)throw Error("Missing test actors");
    expect(mounted.twoShot(1,4,a,b)).toBe(true);
    expect(mounted.twoShot(1,4,a,{...b,position:{...zero,z:550}})).toBe(false);
    expect(mounted.twoShot(1,4,a,{...b,position:{...zero,y:110}})).toBe(false);
    expect(mounted.twoShot(1,4,a,{...b,disabled:true,integrity:0})).toBe(false);
    expect(new CameraRig(camera,sizes,[]).twoShot(1,4,a,b)).toBe(false);
  } finally {scene.dispose();engine.dispose();}
});

const launchPass=(from=4,to=2,age=.183)=>cue(from,to,"launch",age,{pass:true,id:"flight-"+from});
function finish(open:Cue,age=0,id="flight-2"):Cue {
  const exchange=open.event.exchange;
  if(!exchange) throw Error("Missing test pulse");
  return {age,event:{kind:"pass",position:zero,id,exchange}};
}

it("takes a live exterior from neutral Fleet, settles only its own occurrence and holds through Release",()=>{
  // The real 841 receipts established the clock and pair. This fixture
  // supplies visibility; it cannot assert which pixels a real GPU drew.
  const p=poses(), d=new Director(plan), pulse=launchPass();
  const wide=d.frame(0,p,[],fromSeat,false,fitting);
  expect(d.frame(2.067,p,[],fromSeat,false,fitting)).toBe(wide);
  const shot=d.frame(2.275,p,[pulse],fromSeat,false,fitting);
  expect(shot).toMatchObject({angle:"Wing",subject:4,other:2,
    story:{from:4,to:2,started:2.275,beat:"Crossing"}});
  expect(shot.streak?.born).toBeCloseTo(2.092);
  for(const now of [2.383,2.692])
    expect(d.frame(now,p,[cue(1,4),{...pulse,age:now-2.092}],fromSeat,false,fitting)).toBe(shot);
  // A cloned event with the same slots, a different recipient or a
  // reverse-direction result must never settle the real presentation.
  const falseReceipts=[finish(launchPass()),finish(pulse,0,"flight-1"),pass(2,4,0),pass(1,4,0)];
  expect(d.frame(2.792,p,falseReceipts,fromSeat,false,fitting)).toBe(shot);
  const cleared=d.frame(2.82,p,[finish(pulse,.028)],fromSeat,false,fitting);
  expect(cleared).toMatchObject({angle:"Exchange",subject:2,other:4,sign:shot.sign,
    story:{started:2.275,beat:"Clear",cleared:{from:4,to:2}}});
  expect(cleared.story?.cleared?.at).toBeCloseTo(2.792);
  expect(d.frame(4.25,p,[cue(1,4)],fromSeat,false,fitting)).toMatchObject({
    sign:shot.sign,story:{started:2.275,from:4,to:2,beat:"Release"},
  });
});

it("respects the context hold, actual mounts, source identity, readable pulse and manual or closing cuts",()=>{
  const p=poses(),d=new Director(plan),open=launchPass();
  const wide=d.frame(0,p,[],fromSeat,false,fitting);
  expect(d.frame(1.89,p,[open],fromSeat,false,fitting)).toBe(wide);
  expect(d.frame(2,p,[open],fromSeat)).toBe(wide);
  expect(d.frame(2.01,p,[open],fromSeat,false,()=>false)).toBe(wide);
  const invalid=[launchPass(0,4),launchPass(4,3),launchPass(1,2),launchPass(4,2,.27),
    launchPass(4,2,NaN),cue(4,2),pass(4,2),{...open,event:{...open.event,id:"flight-5"}},
    {...open,event:{...open.event,end:{...zero,x:NaN}}},
    {...open,event:{...open.event,exchange:{from:4,to:2,duration:.48,pass:true as const,loss:0}}}];
  expect(d.frame(2.18,p,invalid,fromSeat,false,fitting)).toBe(wide);
  d.next();
  expect(d.frame(2.28,p,[open],fromSeat,false,fitting).angle).toBe("Capital");
  expect(d.frame(2.34,p,[open],fromSeat,true,fitting).angle).toBe("Fleet");
});

it("chooses earliest expiry independently of list order and abandons a lost or timed-out pair",()=>{
  for(const reverse of [false,true]) {
    const d=new Director(plan),p=poses(),open=launchPass();
    const pulses=[launchPass(5,1),launchPass(1,4,.02),open];
    d.frame(0,p,[],fromSeat,false,fitting);
    expect(d.frame(2.275,p,reverse?pulses.reverse():pulses,fromSeat,false,fitting).story)
      .toMatchObject({from:4,to:2});
    const lost=reverse ? d.frame(2.792,p,[finish(open)],fromSeat,false,()=>false)
      : d.frame(3,p,[],fromSeat,false,fitting);
    expect(lost.angle).toBe("Fleet");
    expect(d.frame(5,p,[open],fromSeat,false,fitting)).toBe(lost);
    d.reset();
    d.frame(0,p,[],fromSeat,false,fitting);
    expect(d.frame(2.275,p,[open],fromSeat,false,fitting).story).toMatchObject({from:4,to:2});
  }
});

it("does not interrupt a different pair even during a brief Flash insert",()=>{
  const p=poses(),{d}=begin(p),single=(i:number)=>i===4;
  const flash=d.frame(5.3,p,[cue(4,1)],single,false,fitting);
  expect(flash.story).toMatchObject({from:1,to:4,beat:"Flash"});
  const other=launchPass(2,4,.04);
  expect(d.frame(5.38,p,[other],single,false,fitting)).toBe(flash);
  expect(d.frame(5.72,p,[finish(other,0,"flight-4")],single,false,fitting)).toBe(flash);
});

it("keeps ordinary Wing cuts within the mounted two-shot aperture", () => {
  const engine = new NullEngine({
    renderWidth: 1366, renderHeight: 768, textureSize: 256,
    deterministicLockstep: false, lockstepMaxSteps: 1,
  });
  const scene = new Scene(engine);
  try {
    const camera = new TargetCamera("observer", Vector3.Zero(), scene);
    const base = poses();
    const sizes = base.map(() => ({ half: [4, 3, 7] as const, center: [0, 0, 0] as const }));
    const mounts = base.map(() => ({ lod: "near" as const }));
    const rig = new CameraRig(camera, sizes, mounts);
    const location = [0, 0, 0, 0, 550, 110];
    const separated = base.map((p, i) => ({ ...p, position: { ...p.position, z: location[i] ?? 0 } }));
    const fit = base.map((p, i) => i === 5 ? { ...p, position: { ...p.position, z: 110 } } : p);
    const rejected = cue(1, 4), alternate = cue(2, 5);
    const at = (visible: readonly SpacePose[], events: readonly Cue[]) => {
      const director = new Director(plan);
      director.frame(0, visible, [], fromSeat, false, rig.twoShot);
      const context = director.frame(3, visible, [], fromSeat, false, rig.twoShot);
      const shot = director.frame(4.24, visible, events, fromSeat, false, rig.twoShot);
      return { context, shot };
    };
    for (const events of [[rejected, alternate], [alternate, rejected]]) {
      const { shot } = at(separated, events);
      expect(shot.angle).toBe("Wing");
      expect(shot.story).toMatchObject({ from: 2, to: 5 });
    }
    const { context, shot } = at(separated, [rejected]);
    expect(context.angle).toBe("Capital");
    expect(shot).toBe(context);
    expect(at(fit, [rejected, alternate]).shot.story).toMatchObject({ from: 1, to: 4 });
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
