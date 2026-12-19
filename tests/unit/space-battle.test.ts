import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { expect, it } from "vitest";
import {
  battleFormation,
  battleLimit,
  acting,
  tracks,
  type Battle,
  type Duty,
  type Part,
} from "../../apps/client/games/space/battle";
import {
  SpaceFlight,
  flightFormation,
  type SpaceEvent,
} from "../../apps/client/games/space/physics";

import { StageFlight, stageTurnRate } from "../../apps/client/games/space/stage-flight";
import { StageLanes, laneTicks } from "../../apps/client/games/space/battle-lanes";

const controls = {
  throttle: 0,
  yaw: 0,
  pitch: 0,
  roll: 0,
  brake: false,
  boost: false,
  fire: false,
};
function member(ally: boolean, duty: Duty, capital = false): Part {
  return { ally, duty, capital, mark: { x: 1, y: 1, z: 0 } };
}
function game(seed = 239, count = 4, reserves = false) {
  const parts = [
    member(true, "multirole"),
    member(false, "flagship", true),
    member(true, "carrier", true),
    member(true, "shuttle"),
    member(false, "courier"),
  ];
  for (let i = 0; i < count; i++)
    parts.push(member(false, i % 2 === 0 ? "bomber" : "interceptor"), member(true, "multirole"));
  if (reserves) parts.push(member(false, "frigate", true), member(true, "escort", true));
  const plan: Battle = { parts, seed, scale: 1, difficulty: "standard" };
  const bodies = battleFormation(
    plan,
    parts.map(({ capital }, i) => ({
      id: String(i),
      half: capital ? [42, 32, 105] : [2, 1, 3],
      center: [0, 0, 0],
    })),
    (ship) => {
      const body = flightFormation([ship], seed)[0];
      if (!body) throw Error("No fixture ship");
      return body;
    },
  );
  const events: SpaceEvent[] = [];
  const playerTurns: number[] = [];
  let tick = 0;
  const flight = new SpaceFlight(
    bodies,
    (e) => {
      events.push(e);
      if (e.kind === "launch" && e.exchange?.to === 0) playerTurns.push(tick);
    },
    "surfaces",
    plan,
  );
  let max = 0;
  const play = (n: number) => {
    for (let i = 0; i < n; i++) {
      flight.step(1 / 120, controls);
      max = Math.max(max, flight.pending);
      tick++;
    }
    return flight.sample();
  };
  return { flight, events, play, parts, plan, bodies, playerTurns, max: () => max };
}
it("replays role-based motion, bounded exchanges and both factions including the player", () => {
  const { play, flight, events, parts, max, playerTurns } = game(93, 10, true);
  const first = play(2800);
  expect(first).toHaveLength(battleLimit);
  expect(first[1]?.speed).toBeLessThan(12);
  expect(first[5]?.speed).toBeGreaterThan(12);
  expect(first[0]?.integrity).toBeLessThan(1);
  expect(playerTurns.length).toBeGreaterThan(1);
  for (let i = 1; i < playerTurns.length; i++)
    expect((playerTurns[i] ?? 0) - (playerTurns[i - 1] ?? 0)).toBeGreaterThanOrEqual(108);
  expect(max()).toBeGreaterThan(2);
  expect(max()).toBeLessThanOrEqual(24);
  const bySide = new Set<boolean>();
  for (const e of events)
    if (e.kind === "launch" && e.exchange) {
      const { from, to } = e.exchange;
      expect([3, 4]).not.toContain(from);
      expect(parts[from]?.ally).not.toBe(parts[to]?.ally);
      bySide.add(!!parts[from]?.ally);
    }
  expect(bySide.size).toBe(2);
  expect(events.some((e) => e.kind === "hit" && e.field)).toBe(true);
  const old = events.splice(0);
  flight.reset();
  expect(flight.pending).toBe(0);
  expect(flight.sample()[0]?.integrity).toBe(1);
  expect(play(2800)).toEqual(first);
  expect(events).toEqual(old);
  expect(game(92, 10, true).play(2800)).not.toEqual(first);
  expect(() => game(93, battleLimit)).toThrow();
  expect(acting(member(true, "interceptor")).pace).toBeGreaterThan(
    acting(member(true, "bomber")).pace,
  );
});
it("protects allies, absorbs before hull loss and retires a capital exactly once", () => {
  const { flight, play, events } = game();
  const confirm = (i: number) => {
    flight.confirm(i, new Vector3(4, 5, 8), Vector3.Up());
  };
  confirm(2);
  for (let i = 0; i < 5; i++) confirm(1);
  const sample = play(1);
  expect(sample[2]?.shield).toBe(1);
  expect(sample[1]?.shield).toBeLessThan(1);
  expect(sample[1]?.integrity).toBe(1);
  for (let i = 0; i < 50 && (flight.sample()[1]?.shield ?? 0) > 0; i++) confirm(1);
  expect(flight.sample()[1]?.integrity).toBe(1);
  confirm(1);
  expect(flight.sample()[1]?.integrity).toBeLessThan(1);
  expect(flight.sample()[1]?.integrity).toBeGreaterThan(0.98);
  for (let i = 0; i < 140; i++) confirm(1);
  expect(play(140)[1]?.disabled).toBe(true);
  expect(events.filter((e) => e.kind === "disabled")).toHaveLength(1);
  expect(flight.verdict).toBe("victory");
  expect(flight.pending).toBe(0);
  flight.reset();
  expect(flight.verdict).toBeUndefined();
  expect(flight.sample()[1]?.shield).toBe(1);
});
it("can end without input, stays in a bounded stage, preserves identity and cleanup", () => {
  const { flight, play, events } = game(841, 4);
  const end = play(15000);
  expect(flight.verdict).toBeDefined();
  expect(events.some((e) => e.kind === "disabled")).toBe(true);
  expect(flight.pending).toBe(0);
  for (const [i, s] of end.entries()) {
    expect(s.id).toBe(String(i));
    if (!s.disabled)
      expect(Math.hypot(s.position.x, s.position.y, s.position.z)).toBeLessThan(1800);
  }
});

it("peels a damaged wing actor into a wider beat, then lets it rejoin without healing", () => {
  const { plan, bodies } = game(133, 2);
  const pristine = new StageLanes(plan, bodies);
  const alternate = new StageLanes(plan, bodies);
  const states = bodies.map(() => ({ integrity: 1 }));
  const injured = states[5];
  if (!injured) throw Error("No wing actor");
  function indexAt(director: StageLanes, at: number, i: number) {
    const origin = Vector3.Zero();
    director.sample(i, at + laneTicks - 1, origin, Vector3.Zero(), Quaternion.Identity());
    // The authored point changes without exposing the reserved tier index.
    return [origin.x, origin.y, origin.z];
  }
  for (let i = 0; i <= 540; i += laneTicks) {
    if (i === 120) injured.integrity = 0.35;
    alternate.advance(i, states);
    pristine.advance(
      i,
      bodies.map(() => ({ integrity: 1 })),
    );
    if (i === 0) expect(indexAt(alternate, i, 5)).toEqual(indexAt(pristine, i, 5));
    if (i === 240) {
      expect(alternate.withdrawn(5)).toBe(true);
      expect(indexAt(alternate, i, 5)).not.toEqual(indexAt(pristine, i, 5));
    }
  }
  expect(alternate.withdrawn(5)).toBe(false);
  expect(injured.integrity).toBe(0.35);
});

it("holds a less crowded presentation at full cast on unrelated seeds", () => {
  let bare = 0,
    arranged = 0;
  for (const seed of [31, 329, 1061]) {
    const { plan, bodies } = game(seed, 10, true);
    const curves = tracks(plan, bodies);
    const director = new StageLanes(plan, bodies);
    const actors = bodies.map(() => ({ integrity: 1 }));
    const positions = bodies.map(({ position: p }) => new Vector3(p.x, p.y, p.z));
    const wings = plan.parts.flatMap((part, i) => (i && !part.capital ? [i] : []));
    const tangent = Vector3.Zero(), q = Quaternion.Identity();
    function crowd(poses: Vector3[]) {
      let close = 0;
      for (const [offset, i] of wings.entries())
        for (let j = offset + 1; j < wings.length; j++) {
          const a = poses[i],
            b = poses[wings[j] ?? 0];
          if (
            a &&
            b &&
            Math.abs(a.x - b.x) < 18 &&
            Math.abs(a.y - b.y) < 18 &&
            Math.abs(a.z - b.z) < 18
          )
            close++;
        }
      return close;
    }
    for (let tick = 0; tick < 2160; tick++) {
      director.advance(tick, actors);
      for (const i of wings) {
        const p = positions[i];
        if (!p) throw Error("No wing pose");
        director.sample(i, tick, p, tangent, q);
      }
      if (tick % laneTicks === laneTicks - 1) {
        const t = (tick + 1) / 120;
        bare += crowd(curves.map((curve) => curve(t).position));
        arranged += crowd(positions);
      }
    }
  }
  expect(bare).toBeGreaterThan(0);
  expect(arranged).toBeLessThan(bare);
});

/** Head-axis/velocity error is in radians: atan2 does not hide tiny side
 * slip from quantization in acos when the vectors already nearly coincide. */
function skid(v: Vector3, q: Quaternion) {
  const nose = Vector3.Forward().applyRotationQuaternion(q);
  return Math.atan2(Vector3.Cross(nose, v).length(), Vector3.Dot(nose, v));
}

it("flies complete heavy and wing loops without ordinary sideways motion", () => {
  for (const seed of [93, 841]) {
    const { plan, bodies } = game(seed, 2);
    const heavyTuning = { thrust: 14, speedLimit: 42, turnRate: 0.31, mass: 60, emission: { period: 1 } };
    const wingTuning = { thrust: 70, speedLimit: 235, turnRate: 1.35, mass: 1, emission: { period: 0.2 } };
    const cast = bodies.map((b, i) => ({ ...b, profile: plan.parts[i]?.capital ? heavyTuning : wingTuning }));
    const lanes = new StageLanes(plan, cast);
    const alive = bodies.map(() => ({ integrity: 1 }));
    const key = Vector3.Zero(), tangent = Vector3.Zero(), draft = Quaternion.Identity();
    const actors = [1, 6].map((i) => {
      const body = bodies[i];
      if (!body?.rotation) throw Error("No loop body");
      const { x, y, z, w } = body.rotation;
      const tuning = i === 1 ? heavyTuning : wingTuning;
      return {
        i, tuning, start: new Vector3(body.position.x, body.position.y, body.position.z),
        q: new Quaternion(x, y, z, w), v: Vector3.Zero(), spin: Vector3.Zero(),
        pilot: new StageFlight(), turn: 0, offPath: 0, span: 0, worstSkid: 0, min: Infinity, max: 0,
      };
    }).map((ship) => ({ ...ship, p: ship.start.clone() }));
    const dt = 1 / 120;
    // Curved heavy trajectories can take over four minutes. Keep scores
    // intact so even the slower, sharper variants complete a full loop.
    for (let tick = 0; tick < 120 * 345; tick++) {
      lanes.advance(tick, alive);
      const injured = alive[6];
      if (tick === 300 && injured) injured.integrity = 0.35; // curved wing tier withdrawal
      for (const a of actors) {
        lanes.sample(a.i, tick, key, tangent, draft);
        const q = a.q.clone();
        const speed = a.v.length();
        const point = key.subtract(a.p);
        a.pilot.step(point, tangent, draft, a.q, a.v, a.spin, a.tuning, a.i === 1, dt);
        const next = a.v.length();
        // Integrate at the same fixed rate as SpaceFlight with empty contacts.
        const angle = 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(q, a.q))));
        const signedYaw = Vector3.Cross(
          Vector3.Forward().applyRotationQuaternion(q), Vector3.Forward().applyRotationQuaternion(a.q),
        );
        a.turn += Math.atan2(signedYaw.y, 1 - angle * angle / 2);
        a.v.scaleAndAddToRef(dt, a.p);
        if (tick % 10 === 0) {
          a.span = Math.max(a.span, Vector3.Distance(a.p, a.start));
          if (tick > 1200) {
            a.offPath = Math.max(a.offPath, point.length());
            a.min = Math.min(a.min, next);
          }
          a.max = Math.max(a.max, next);
        }
        const turnLimit = stageTurnRate(a.tuning.turnRate, a.i === 1);
        if (angle > (turnLimit + 1e-5) * dt || Math.abs(next - speed) > a.tuning.thrust * dt)
          throw Error(`Unbounded change at ${seed}/${a.i}/${tick}, angle ${angle}`);
        if (next > 2) a.worstSkid = Math.max(a.worstSkid, skid(a.v, a.q));
      }
    }
    const [heavy, wing] = actors;
    expect(heavy?.span).toBeGreaterThan(100);
    expect(wing?.span).toBeGreaterThan(100);
    for (const a of [heavy, wing]) {
      if (!a) throw Error("Missing tested craft");
      expect(a.worstSkid).toBeLessThan(1e-8);
      expect(Math.abs(a.turn)).toBeGreaterThan(2 * Math.PI);
      expect(a.offPath).toBeLessThan(a.i === 1 ? 28 : 48);
      expect(a.min).toBeGreaterThan(a.i === 1 ? 1.1 : 9);
      expect(a.max).toBeLessThan(a.i === 1 ? 12.8 : a.tuning.speedLimit);
    }
  }
});

it("turns through a suddenly reversed stage cue, and keeps impulse recovery finite", () => {
  const ship = new StageFlight();
  const rotation = Quaternion.Identity(), velocity = Vector3.Zero(), spin = Vector3.Zero();
  const point = Vector3.Zero(), ahead = new Vector3(0, 0, 30), backwards = ahead.negate();
  const profile = { thrust: 60, turnRate: 1.8, speedLimit: 170, mass: 1, emission: { period: 0.2 } };
  const steer = (tangent: Vector3) =>
    ship.step(point, tangent, Quaternion.Identity(), rotation, velocity, spin, profile, false, 1 / 120);
  for (let i = 0; i < 240; i++) steer(ahead);
  expect(velocity.z).toBeGreaterThan(28);
  let minimum = Infinity;
  for (let i = 0; i < 700; i++) {
    steer(backwards);
    minimum = Math.min(minimum, velocity.length());
    if (velocity.length() > 2) expect(skid(velocity, rotation)).toBeLessThan(1e-8);
  }
  expect(minimum).toBeLessThan(3);
  expect(velocity.z).toBeLessThan(-29);
  const axis = Vector3.Forward().applyRotationQuaternion(rotation);
  velocity.x += 20; // Synthetic output of the existing swept contact solver.
  spin.y = 0.15;
  ship.contact(velocity, axis);
  steer(backwards);
  expect(velocity.x).toBeGreaterThan(19);
  expect(spin.y).toBeGreaterThan(0.14);
  expect(ship.aligned).toBe(false);
  for (let i = 0; i < 540; i++) steer(backwards);
  expect(spin.length()).toBe(0);
  expect(ship.aligned).toBe(true);
  expect(skid(velocity, rotation)).toBeLessThan(1e-8);
});

it("uses hull-aligned nonzero stage velocity even between integrated ticks", () => {
  const { play, flight } = game(117, 2);
  let samples = 0;
  for (let i = 0; i < 480; i += 10) {
    play(10);
    for (const t of [0.2, 0.53, 1])
      for (const pose of flight.sample(t).slice(1)) {
        if (pose.speed < 2 || pose.disabled) continue;
        const v = new Vector3(pose.velocity.x, pose.velocity.y, pose.velocity.z);
        const q = new Quaternion(pose.rotation.x, pose.rotation.y, pose.rotation.z, pose.rotation.w);
        expect(skid(v, q)).toBeLessThan(1e-8);
        samples++;
      }
  }
  expect(samples).toBeGreaterThan(300);
});

it("keeps the sideways impulse from an actual swept wing contact on the next fixed tick", () => {
  const { plan, bodies } = game(117, 2);
  const wing = bodies[6];
  if (!wing?.rotation) throw Error("No wing to fly past");
  const q = new Quaternion(wing.rotation.x, wing.rotation.y, wing.rotation.z, wing.rotation.w);
  const side = Vector3.Right().applyRotationQuaternion(q);
  const start = new Vector3(wing.position.x, wing.position.y, wing.position.z).add(side.scale(4.9));
  const speed = side.scale(-22);
  const yaw = Math.atan2(speed.x, speed.z);
  const pitch = Math.atan2(-speed.y, Math.hypot(speed.x, speed.z));
  const pilot = Quaternion.RotationYawPitchRoll(yaw, pitch, 0);
  const events: SpaceEvent[] = [];
  const flight = new SpaceFlight(bodies.map((body, i) => i ? body : {
    ...body,
    position: start,
    velocity: speed,
    rotation: pilot,
    half: { x: 1, y: 1, z: 1 },
  }), (e) => events.push(e), "boxes", plan);
  for (let tick = 0; tick < 60 && !events.some((e) => e.id === wing.id && e.kind === "bump"); tick++)
    flight.step(1 / 120, controls);
  expect(events.some((e) => e.id === wing.id && e.kind === "bump")).toBe(true);
  const sideSpeed = () => {
    const v = flight.sample()[6]?.velocity;
    if (!v) throw Error("Missing post-contact wing");
    return Math.abs(v.x * side.x + v.y * side.y + v.z * side.z);
  };
  const kick = sideSpeed();
  expect(kick).toBeGreaterThan(2);
  flight.step(1 / 120, controls);
  expect(sideSpeed()).toBeGreaterThan(kick * 0.6);
});

it("keeps three seeded capital shapes distinct and reserves separated heavyweight lanes", () => {
  for (const seed of [71, 490, 2622]) {
    const { plan, bodies } = game(seed, 2, true);
    const cast = bodies.flatMap((body, i) => plan.parts[i]?.capital ? [i] : []);
    const curves = tracks(plan, bodies);
    expect(cast).toHaveLength(4);
    const ranges = cast.map((i) => {
      const curve = curves[i], base = bodies[i]?.half;
      if (!curve || !base) throw Error("Missing hull route");
      const hull = Math.hypot(base.x, base.y, base.z);
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      let minZ = Infinity, maxZ = -Infinity;
      for (let t = 0; t < 500; t += 1.25) {
        const { position: p, velocity: v, rotation: q } = curve(t);
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
        minZ = Math.min(minZ, p.z);
        maxZ = Math.max(maxZ, p.z);
        if (v.length() < 0.5 || v.length() > 11.51 || skid(v, q) > 1e-8)
          throw Error(`Unbounded or misaligned authored lane ${seed}/${i}/${t}`);
      }
      // Nearest temporal sample is at most 0.625s away, and the centreline
      // never moves more than 11.5 m/s. Eight metres covers that gap.
      const pad = hull + 8;
      const width = maxX - minX, depth = maxZ - minZ;
      const elevation = maxY - minY;
      return {
        minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad,
        shape: `${(depth / width).toFixed(1)}:${(elevation / width).toFixed(1)}`,
      };
    });
    expect(new Set(ranges.map(({ shape }) => shape)).size).toBeGreaterThanOrEqual(3);
    for (const [i, a] of ranges.entries()) {
      for (const b of ranges.slice(i + 1))
        expect(a.maxX < b.minX || b.maxX < a.minX || a.maxZ < b.minZ || b.maxZ < a.minZ).toBe(true);
    }
  }
});
