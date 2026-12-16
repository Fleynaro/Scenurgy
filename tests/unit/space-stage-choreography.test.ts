import {expect,it} from "vitest";
import {Quaternion,Vector3} from "@babylonjs/core/Maths/math.vector";
import {tracks,battleFormation,type Battle,type Part} from "../../apps/client/games/space/battle";
import {wingScene} from "../../apps/client/games/space/stage-choreography";
import {SpaceFlight,flightFormation,type SpaceEvent} from "../../apps/client/games/space/physics";
import {Director} from "../../apps/client/games/space/broadcast/director";
import {cleared,linked} from "../../apps/client/games/space/broadcast/moments";
import { StageFlight, stageTurnRate } from "../../apps/client/games/space/stage-flight";
import {StagePasses} from "../../apps/client/games/space/stage-pass";
import type {Exchange} from "../../apps/client/games/space/battle-clock";

const opts={
  side:-1,width:106,depth:184,bias:11,rise:21,
  laneAspect:.72,turn:1.04,pace:48,phase:.63,shapePhase:1.4,movePhase:3.74,
  drift:.62,step:.12,bank:.9,
} as const;

it("draws distinct smooth closed sweeps with an honest tangent and bounded arcade bank",()=>{
  const forms=new Set<string>();
  for(const family of [0,1,2] as const){
    const curve=wingScene({...opts,family});
    let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,minY=Infinity,maxY=-Infinity;
    let bank=0,least=Infinity,most=0;
    for(let i=0;i<2400;i++){
      const t=i*.05,{position:p,rotation:q,velocity:v}=curve(t);
      const next=curve(t+.0001),prev=curve(t-.0001);
      const dv=next.position.subtract(prev.position).scale(5000);
      if(Vector3.Distance(dv,v)>1e-4)throw Error("Stage tangent differs from its path");
      const angle=2*Math.acos(Math.min(1,Math.abs(Quaternion.Dot(q,next.rotation))));
      if(angle>opts.turn*.0001+1e-7)throw Error("Arcade angle limit exceeded");
      if(Vector3.Dot(Vector3.Forward().applyRotationQuaternion(q),v.normalizeToNew())<.99999999)
        throw Error("Actor is pointed away from its tangent");
      least=Math.min(v.length(),least);most=Math.max(v.length(),most);
      bank=Math.max(bank,Math.abs(q.toEulerAngles().z));
      minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);
      minZ=Math.min(minZ,p.z);maxZ=Math.max(maxZ,p.z);
      minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);
    }
    forms.add([(maxZ-minZ)/(maxX-minX),(maxY-minY)/(maxX-minX)].map(x=>x.toFixed(2)).join(":"));
    expect(least).toBeGreaterThan(9);
    expect(most).toBeLessThanOrEqual(opts.pace);
    expect(most-least).toBeGreaterThan(3);
    expect(bank).toBeGreaterThan(.25);
  }
  expect(forms.size).toBe(3);
});

const part=(ally:boolean,duty:Part["duty"],capital=false):Part=>({
  ally,duty,capital,mark:{x:0,y:.5,z:.2},
});
const parts=[
  part(true,"interceptor"),part(false,"flagship",true),part(true,"carrier",true),
  part(false,"multirole"),part(true,"gunship"),part(false,"bomber"),part(true,"shuttle"),
];
const dt=1/120;
const idle={throttle:0,pitch:0,yaw:0,roll:0,brake:false,boost:false,fire:false};
function arena(seed:number) {
  const match:Battle={seed,parts,scale:1.2,difficulty:"standard",observe:true};
  const bodies=battleFormation(match,parts.map((p,i)=>({
    id:"ship"+i,half:p.capital?[42,28,101]:[4,2,5],center:[0,0,0],
  } as const)),one=>{
    const f=flightFormation([one],seed)[0];
    if(!f)throw Error("Missing stage fixture");
    return f;
  });
  return {match,bodies};
}

it("draws the same nonpilot paths for the same Pilot and Observe cast",()=>{
  const {match,bodies}=arena(239);
  const a=tracks(match,bodies),b=tracks({...match,observe:false},bodies);
  for(let i=1;i<a.length;i++)for(const t of [0,5,17,43])
    expect(a[i]?.(t)).toEqual(b[i]?.(t));
  expect(a[0]?.(1).velocity.length()).toBeGreaterThan(0);
  expect(b[0]?.(1).velocity.length()).toBe(0);
});

it("counts pair continuity from actual fixed-clock cues without changing the simulated game",()=>{
  for(const seed of [239,841,859]){
    const {match,bodies}=arena(seed);
    let elapsed=0;
    const history:{event:SpaceEvent;at:number}[]=[];
    const observed=new SpaceFlight(bodies,event=>history.push({event,at:elapsed}),"boxes",match);
    const unseen=new SpaceFlight(bodies,undefined,"boxes",match),edit=new Director(match);
    const chapters=new Map<number,{pair:string;beats:Set<string>;last:number}>();
    for(let k=0;k<120*16;k++){
      elapsed=k*dt;
      observed.step(dt,idle);
      unseen.step(dt,idle);
      if(k%6)continue;
      while(history.length&&elapsed-(history[0]?.at??elapsed)>1.55)history.shift();
      const poses=observed.sample();
      const cues=history.slice(-64).flatMap(({event,at})=>{
        const age=elapsed-at,len=event.kind==="launch"?event.exchange?.duration??.12:event.kind==="disabled"?1.55:.45;
        return age<len?[{event,age}]:[];
      });
      // This numeric fixture has no mounted station. A camera can read
      // presented poses, but there is no way back into the fixed clock.
      const story=edit.frame(elapsed,poses,cues,()=>false,!!observed.verdict).story;
      if(story){
        const pair=story.from+":"+story.to, old=chapters.get(story.started);
        if(old){
          expect(old.pair).toBe(pair);
          old.beats.add(story.beat);old.last=elapsed;
        }else{
          expect(cues.some(({event})=>event.kind==="launch"&&!!event.exchange
            &&linked(story,event.exchange))).toBe(true);
          chapters.set(story.started,{pair,beats:new Set([story.beat]),last:elapsed});
        }
      }
      if(k%120===0)expect(poses).toEqual(unseen.sample());
    }
    expect(observed.sample()).toEqual(unseen.sample());
    const changed=[...chapters].filter(([,c])=>c.beats.size>1);
    expect(changed.length).toBeGreaterThan(0);
    console.log(JSON.stringify({seed,chapters:chapters.size,continued:changed.length,
      longest:Math.max(...changed.map(([at,c])=>c.last-at))}));
  }
});

it("admits at most one rising nonrepeat pass per authored cycle without conferring immunity",()=>{
  const ledger=new StagePasses(), low={serial:0,strength:.20}, high={serial:0,strength:.45};
  expect(ledger.admit(2,0,high,low)).toBe(false);
  expect(ledger.admit(2,0,low,{...high,serial:1})).toBe(false);
  expect(ledger.admit(2,0,undefined,high)).toBe(false);
  expect(ledger.admit(2,0,low,high)).toBe(true);
  expect(ledger.admit(3,1.79,low,high)).toBe(false);
  expect(ledger.admit(3,1.81,low,high)).toBe(true);
  expect(ledger.admit(2,7,low,high)).toBe(false);
  expect(ledger.admit(2,7,{...low,serial:1},{...high,serial:1})).toBe(true);
});

it("resolves natural no-score passes once, with no replay or false hit, on independent seeds",()=>{
  for(const seed of [239,841,859]){
    const {match,bodies}=arena(seed);
    const events:SpaceEvent[]=[], trace:SpaceEvent[]=[];
    const viewed=new SpaceFlight(bodies,e=>{events.push(e);trace.push(e);},"boxes",match);
    const unseen=new SpaceFlight(bodies,undefined,"boxes",match);
    const history:{event:SpaceEvent; at:number}[]=[];
    const director=new Director(match);
    const launches=new Map<Exchange,number>(), complete=new Set<Exchange>();
    let pass=0, hits=0, clear=0, lastPass=-Infinity;
    for(let k=0;k<120*32;k++){
      events.length=0;
      const hp=viewed.sample();
      viewed.step(dt,idle);
      unseen.step(dt,idle);
      const now=viewed.elapsed,next=viewed.sample();
      for(const e of events){
        const cue=e.exchange;
        if(!cue)continue;
        if(e.kind==="launch"){
          launches.set(cue,now);
          if(cue.pass){
            expect(match.parts[cue.from]?.capital).toBe(false);
            expect(match.parts[cue.to]?.capital).toBe(false);
            expect(now-lastPass).toBeGreaterThanOrEqual(1.8-1e-8);
            lastPass=now;
          }
        }
        if(e.kind==="hit" && !e.field)hits++;
        if(e.kind!=="pass")continue;
        pass++;
        expect(cue.pass).toBe(true);
        expect(complete.has(cue)).toBe(false);
        complete.add(cue);
        expect(now-(launches.get(cue)??Infinity)).toBeCloseTo(cue.duration,10);
        expect(e.field).toBeUndefined();
        expect(next[cue.to]?.id).toBe(e.id);
        expect(e.direction).toEqual({x:0,y:0,z:0});
        expect(events.some(hit=>hit.kind==="hit"&&hit.exchange===cue)).toBe(false);
        // Simultaneous ordinary exchanges can still hit that ship; the
        // pass itself must not chip HP once those real debits are counted.
        const other=events.filter(x=>x.kind==="hit" && x.id===e.id)
          .reduce((sum,x)=>sum+(x.exchange?.loss??0),0);
        expect(next[cue.to]?.integrity).toBeCloseTo(Math.max(0,(hp[cue.to]?.integrity??0)-other),9);
        expect(cleared(cue,now,[{event:e,age:0}],now-.05)?.event).toBe(e);
        expect(cleared({from:6,to:cue.to},now,[{event:e,age:0}],now-.05)).toBeUndefined();
        expect(cleared(cue,now,[{event:{...e,kind:"hit"},age:0}],now-.05)).toBeUndefined();
      }
      history.push(...events.map(event=>({event,at:now})));
      while(history.length && now-(history[0]?.at??now)>1.55)history.shift();
      if(k%5===0){
        const before=director.shot;
        const shot=director.frame(now,next,history.map(({event,at})=>({event,age:now-at})),()=>false,!!viewed.verdict);
        if(shot!==before && shot.story?.beat==="Clear"){
          clear++;
          expect(history.some(({event,at})=>event.kind==="pass" && event.exchange?.pass
            && !!shot.story && linked(event.exchange,shot.story) && now-at<.35)).toBe(true);
          expect(shot.story.started).toBe(before?.story?.started);
        }
      }
      if(k%120===0)expect(next).toEqual(unseen.sample());
    }
    expect(viewed.sample()).toEqual(unseen.sample());
    expect(pass).toBeGreaterThan(0);
    expect(hits).toBeGreaterThan(pass*4);
    expect(trace.filter(e=>e.kind==="hit").every(e=>!e.exchange?.pass)).toBe(true);
    console.log(JSON.stringify({variant:"arcade-pass",seed,hits,pass,clear}));
  }
});

// A full repeated animation, not a dot product of a pose with the velocity
// synthesized from that same pose. Measure travel from successive positions.
it("eases the drawn nose into each bend, leans into the arc and levels on the straight", () => {
  const tuning = { thrust: 74, speedLimit: 160, turnRate: 1.65, mass: 2, emission: { period: .25 } };
  for (const sign of [-1, 1]) {
    const wing = new StageFlight(), body = Quaternion.RotationYawPitchRoll(sign * 2.8, 0, 0);
    const v = Vector3.Zero(), spin = Vector3.Zero(), p = Vector3.Zero();
    const prev = Quaternion.Identity(), last = Vector3.Zero();
    const checks = [24, 60, 120].map(hz => ({
      stride: 120 / hz, at: p.clone(), face: body.clone(), maxAngle: 0,
    }));
    let maxChange = 0, peak = 0;
    for (let tick = 1; tick <= 900; tick++) {
      const t = tick * dt;
      // Cross ±π, change the curve's sign and settle. Deliberately leave
      // the old animation's free bank key on even after that last corner.
      const bend = Math.max(0, 2 - Math.abs(t - 3));
      const yaw = sign * (2.8 + bend * .62);
      const tangent = new Vector3(Math.sin(yaw), 0, Math.cos(yaw)).scaleInPlace(48);
      prev.copyFrom(body);
      wing.step(Vector3.Zero(), tangent, Quaternion.RotationYawPitchRoll(yaw, 0, .39 * sign),
        body, v, spin, tuning, false, dt);
      v.scaleAndAddToRef(dt, p);

      const change = body.multiply(prev.conjugate());
      const turn = new Vector3(change.x, change.y, change.z).scaleInPlace(2 / dt);
      maxChange = Math.max(maxChange, Vector3.Distance(last, turn) / dt);
      last.copyFrom(turn);
      peak = Math.max(peak, turn.length());
      if (tick === 300) expect(sign * body.toEulerAngles().z).toBeLessThan(-.10);
      if (tick === 540) expect(sign * body.toEulerAngles().z).toBeGreaterThan(.10);
      for (const check of checks) {
        if (tick % check.stride) continue;
        const axis = Vector3.Forward().applyRotationQuaternion(Quaternion.Slerp(check.face, body, .5).normalize());
        const travel = p.subtract(check.at);
        if (travel.length() > 2 * check.stride * dt) {
          const angle = Math.atan2(Vector3.Cross(axis, travel).length(), Vector3.Dot(axis, travel));
          check.maxAngle = Math.max(check.maxAngle, angle);
        }
        check.at.copyFrom(p);
        check.face.copyFrom(body);
      }
    }
    expect(peak).toBeGreaterThan(.5);
    expect(peak).toBeLessThanOrEqual(stageTurnRate(tuning.turnRate, false));
    expect(maxChange).toBeLessThan(5);
    expect(Math.abs(body.toEulerAngles().z)).toBeLessThan(.01);
    for (const { maxAngle } of checks) expect(maxAngle).toBeLessThan(.008);
  }
});
