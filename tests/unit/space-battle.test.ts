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
    director.pose(i, at + laneTicks - 1, origin, Quaternion.Identity(), Vector3.Zero());
    // The vector from a forced displacement differs without exposing the
    // implementation's reserved tier index or internal pose buffers.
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
    const step = Vector3.Zero(),
      q = Quaternion.Identity();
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
        director.pose(i, tick, step, q, p);
        step.scaleAndAddToRef(1 / 120, p);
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
