import { expect, it } from "vitest";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { cockpitTelemetry } from "../../apps/client/games/space/instruments/telemetry";
import {
  SpaceFlight,
  type SpaceInput,
  type SpacePose,
} from "../../apps/client/games/space/physics";
import type { Battle } from "../../apps/client/games/space/battle";

const origin = { x: 0, y: 0, z: 0 },
  half = { x: 2, y: 2, z: 5 };
const ships = [
  { profile: { id: "A-wing" } },
  { profile: { id: "TIE" } },
  { profile: { id: "TIE" } },
];
const bodies = ships.map((_, i) => ({
  id: "instance-" + i,
  position: { ...origin, x: i * 50 },
  half,
}));
const buttons: SpaceInput = {
  throttle: 0.75,
  yaw: -0.31,
  pitch: 0.6,
  roll: 0.25,
  brake: false,
  boost: true,
  fire: true,
};
const battle: Battle = {
  seed: 123,
  scale: 1,
  difficulty: "standard",
  parts: [true, false, true].map((ally) => ({
    ally,
    capital: false,
    duty: "multirole",
    mark: origin,
  })),
};
function feed(poses: readonly SpacePose[], options: { battle?: Battle; selected?: number } = {}) {
  return cockpitTelemetry({
    poses,
    ships,
    selected: 1,
    outletCount: 4,
    failedOutlets: 0b0101,
    ...options,
  });
}
it("reads the admitted fixed tick, actual reserve, active outlets and clears controls on pause", () => {
  const sim = new SpaceFlight(bodies);
  sim.step(1 / 120, buttons);
  const p = sim.sample();
  const hud = feed(p);
  expect(hud?.controls).toEqual({
    throttle: 0.75,
    yaw: -0.31,
    pitch: 0.6,
    roll: 0.25,
    brake: false,
    fire: true,
  });
  expect(hud?.boosting).toBe(true);
  expect(hud?.energy).toBe(p[0]?.drive?.charge);
  expect(hud?.energy).toBeLessThan(1);
  expect(hud?.engines).toEqual({ online: 2, total: 4 });
  expect(hud?.contacts.every((c) => c.relation === "neutral")).toBe(true);
  expect(hud?.threat).toBeUndefined();
  sim.clearSteering();
  expect(feed(sim.sample())?.controls.yaw).toBe(0);
});
it("rotates the radar with the hull, not the camera, retaining distinct occurrence identities and only current enemies", () => {
  const base = new SpaceFlight(bodies).sample();
  const poses = base.map((p, i) =>
    i === 0
      ? { ...p, rotation: { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 } }
      : { ...p, attackingSlot: 0 },
  );
  const hud = feed(poses, { battle, selected: 2 });
  expect(hud?.contacts.map((c) => c.id)).toEqual(["instance-1", "instance-2"]);
  expect(hud?.contacts[0]?.local.z).toBeCloseTo(50);
  expect(hud?.contacts[0]?.local.x).toBeCloseTo(0);
  expect(feed(poses, { battle, selected: -1 })?.target?.id).toBe("instance-1");
  const stern = poses.map((p, i) => (i === 1 ? { ...p, position: { x: -50, y: 0, z: 0 } } : p));
  expect(feed(stern, { battle, selected: -1 })?.target).toBeUndefined();
  expect(feed(stern, { battle })?.threat?.local.z).toBeLessThan(0);
  expect(hud?.threat?.id).toBe("instance-1");
  expect(hud?.target?.attacking).toBe(false);
  expect(hud?.target?.slot).toBe(2);
  expect(
    feed(
      poses.map((p, i) => ({ ...p, disabled: i === 1 })),
      { battle },
    )?.threat,
  ).toBeUndefined();
  expect(feed(poses, { battle: { ...battle, observe: true } })).toBeUndefined();
});
it("records the real surface owner and location on this hull only; reset clears it", () => {
  const sim = new SpaceFlight(bodies, undefined, "surfaces");
  sim.confirm(1, new Vector3(52, 0, 1), Vector3.Right(), "port-panel");
  expect(sim.sample()[1]?.lastDamage).toEqual({
    part: "port-panel",
    local: { x: 1, y: 0, z: 0.2 },
    time: 0,
  });
  expect(sim.sample()[2]?.lastDamage).toBeUndefined();
  sim.reset();
  expect(sim.sample()[1]?.lastDamage).toBeUndefined();
});
