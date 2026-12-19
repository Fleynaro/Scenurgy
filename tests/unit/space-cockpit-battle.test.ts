import { it, expect } from "vitest";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { PlayerWake } from "../../apps/client/games/space/instruments/player-wake";
import { hullMarks } from "../../apps/client/games/space/instruments/hull-marks";
import { SpaceFlight, type SpaceEvent } from "../../apps/client/games/space/physics";
import { cockpitTelemetry } from "../../apps/client/games/space/instruments/telemetry";
import type { Battle, Part } from "../../apps/client/games/space/battle";

const mark = { x: 0, y: 0, z: 0 };
const left = { part: "wing.left", point: { x: -2, y: 0, z: 0 } },
  right = { part: "wing.right", point: { x: 2, y: 0, z: 0 } };
const parts: Part[] = [
  { ally: true, capital: false, duty: "multirole", mark, hullMarks: [left, right] },
  { ally: false, capital: false, duty: "interceptor", mark },
  { ally: true, capital: true, duty: "carrier", mark },
  { ally: false, capital: true, duty: "carrier", mark },
];
const battle: Battle = { seed: 83, scale: 1, difficulty: "relaxed", parts };
const bodies = parts.map((_, i) => ({
  id: "cast" + i,
  position: { x: i * 60, y: 0, z: 0 },
  half: { x: 2, y: 1, z: 4 },
}));
const stick = {
  throttle: 0.25,
  roll: 0,
  brake: false,
  boost: false,
  fire: false,
  pitch: 0,
  yaw: 0,
};
it("uses the same registered NPC source, mark and target for launch and hull loss, independent of render polling", () => {
  const events: SpaceEvent[] = [];
  const sim = new SpaceFlight(bodies, (e) => events.push(e), "surfaces", battle);
  const models = parts.map((_, i) => ({ profile: { id: "art" + i } }));
  const hitOwners = new Set<string>();
  let seen = false,
    attack = false,
    behind = false,
    tick = 0;
  for (; tick < 120 * 95 && !sim.verdict; tick++) {
    sim.step(1 / 120, stick);
    if (tick % 8 === 0) {
      const p = sim.sample(),
        data = cockpitTelemetry({
          poses: p,
          ships: models,
          battle,
          selected: -1,
          outletCount: 1,
          failedOutlets: 0,
        });
      const follower = data?.contacts.find((c) => c.pursuing);
      if (follower) {
        seen = true;
        expect(follower.slot).toBe(1);
        if (follower.local.z < 0) behind = true;
      }
      if (data?.threat?.attacking) attack = true;
      const receipt = p[0]?.lastDamage;
      if (receipt?.part) {
        hitOwners.add(receipt.part);
        expect(receipt.local.x).toBeCloseTo(receipt.part === left.part ? -1 : 1, 8);
        expect(Math.abs(receipt.local.y)).toBeLessThan(1e-8);
      }
    }
  }
  expect(events.some((e) => e.exchange?.to === 0 && e.exchange.markIndex !== undefined)).toBe(true);
  expect(hitOwners).toEqual(new Set(["wing.left", "wing.right"]));
  expect(attack).toBe(true);
  expect(seen).toBe(true);
  expect(behind).toBe(true);
  sim.reset();
  expect(
    sim
      .sample()
      .every((p) => !p.lastDamage && p.pursuingSlot === undefined && p.attackingSlot === undefined),
  ).toBe(true);
});
it("only announces a pursuit when a moving human has actual trail history; card continues on old path, not current location", () => {
  const wake = new PlayerWake(),
    own = {
      position: Vector3.Zero(),
      rotation: Quaternion.Identity(),
      velocity: new Vector3(0, 0, 20),
      radius: 3,
      integrity: 1,
    };
  const wing = { ...own },
    actors = [own, wing];
  wake.invite(1, 0, battle, own, wing);
  expect(wake.active(0, actors, false)).toBeUndefined();
  for (let t = 0; t <= 360; t += 12) {
    own.position.set(0, 0, t / 6);
    wake.record(t, own);
  }
  wake.invite(1, 360, { ...battle, observe: true }, own, wing);
  expect(wake.active(360, actors, false)).toBeUndefined();
  wake.invite(1, 360, battle, own, wing);
  expect(wake.active(361, actors, false)).toBe(1);
  own.position.set(400, 200, 1000);
  const p = Vector3.Zero(),
    v = Vector3.Zero();
  wake.stamp(361, p, v, Quaternion.Identity());
  expect(p.z).toBeLessThan(60);
  expect(Math.abs(p.x)).toBeLessThan(15);
  expect(v.z).toBe(20);
  wing.integrity = 0.2;
  expect(wake.active(362, actors, false)).toBeUndefined();
});
it("samples indexed art at launch and keeps distinct provider labels from a shared batch", () => {
  const mesh = {
    part: "shared",
    material: "panel",
    color: [1, 1, 1] as const,
    positions: Float32Array.from([-2, 0, 0, -1.9, 0, 0, -2, 0.1, 0, 2, 0, 0, 1.9, 0, 0, 2, 0.1, 0]),
    indices: Uint16Array.from([0, 1, 2, 3, 4, 5]),
  };
  const m = hullMarks({
    center: [0, 0, 0],
    half: [2, 1, 4],
    meshes: [
      { ...mesh, part: "left", indices: Uint16Array.from([0, 1, 2]) },
      { ...mesh, part: "right", indices: Uint16Array.from([3, 4, 5]) },
    ],
  });
  expect(m.some((x) => x.part === "left" && x.point.x === -2)).toBe(true);
  expect(m.some((x) => x.part === "right" && x.point.x === 2)).toBe(true);
});
