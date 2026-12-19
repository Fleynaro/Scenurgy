import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { expect, it } from "vitest";
import { buildContactShell } from "../../apps/client/games/space/contact-shell";
import { Hull, sweep } from "../../apps/client/games/space/contacts";
import { SpaceFlight, type SpaceEvent } from "../../apps/client/games/space/physics";

const mesh = {
  positions: new Float32Array([12, -40, 4, 12, 40, 4, 12, 0, 84]),
  indices: new Uint16Array([0, 1, 2]),
};
const shell = buildContactShell([mesh], [2, 0, 4], [100, 50, 100]);
const v = (x = 0, y = 0, z = 0) => ({ x, y, z });
const wall = { id: "wall", half: v(100, 50, 100), position: v(), contactShell: shell };
const box = { id: "lead", half: v(1, 1, 1), position: v(0, 0, 20), velocity: v(10000) };
const idle = { throttle: 0, yaw: 0, pitch: 0, roll: 0, brake: false, boost: false, fire: false };

it("bounds its data and skips background when packing indexed local geometry", () => {
  expect(() =>
    buildContactShell([{ ...mesh, indices: new Uint32Array(3 * 65537) }], [0, 0, 0], [1, 1, 1]),
  ).toThrow();
  expect(buildContactShell([mesh, { ...mesh, background: true }], [2, 0, 4], [100, 50, 100]))
    .toEqual(shell);
  expect(shell.triangles[0]).toBe(10);
});

it("sweeps more than eight hull widths per tick and does not fill the AABB", () => {
  const a = new Hull(box);
  const b = new Hull(wall);
  expect(sweep(a, b, 0.0008)).toBeUndefined();
  const hit = sweep(a, b, 1 / 120);
  expect(hit?.time).toBeCloseTo(0.0009, 9);
  expect(hit?.normal.x).toBeCloseTo(1, 9);
  expect(hit?.at.x).toBeCloseTo(10, 7);
  expect(sweep(b, a, 1 / 120)?.normal.x).toBeCloseTo(-1, 9);
  a.position.x = 9;
  a.velocity.x = -10;
  expect(sweep(a, b, 1 / 120)).toBeUndefined();
  a.position.x = 9.25;
  expect(sweep(a, b, 1 / 120)?.depth).toBeCloseTo(0.25, 7);
  a.position.set(0, 35, 70);
  a.velocity.x = 10000;
  expect(sweep(a, b, 1 / 120)).toBeUndefined();
});

it("uses relative velocity and both orientations after a far-world rebase", () => {
  const q = Quaternion.RotationYawPitchRoll(0.83, -0.2, 1.45);
  const origin = new Vector3(8700, 12000, 5312);
  const turn = (p: Vector3) => p.applyRotationQuaternion(q);
  const a = new Hull({
    ...box, position: origin.add(turn(new Vector3(0, 0, 20))),
    rotation: q.multiply(Quaternion.RotationYawPitchRoll(Math.PI / 4, 0, 0)),
    velocity: turn(new Vector3(40, 0, 0)),
  });
  const b = new Hull({ ...wall, position: origin, rotation: q, velocity: turn(new Vector3(20, 0, 0)) });
  const hit = sweep(a, b, 1);
  if (!hit) throw Error("Moving surface missed");
  const axis = turn(Vector3.Right());
  expect(hit.time).toBeCloseTo((10 - Math.SQRT2) / 20, 7);
  expect(Vector3.Dot(hit.normal, axis)).toBeCloseTo(1, 7);
});

it("keeps the corrected contact stock across reset, but still damages real contact", () => {
  const events: SpaceEvent[] = [];
  const coast = new SpaceFlight([
    { ...box, position: v(0, 35, 70), velocity: v(0, 0, 120) }, wall,
  ], (event) => events.push(event));
  for (let i = 0; i < 2; i++) {
    coast.reset();
    for (let j = 0; j < 60; j++) coast.step(1 / 120, idle);
    expect(coast.sample()[0]?.integrity).toBe(1);
    expect(coast.sample()[0]?.position.z).toBeCloseTo(130, 6);
    expect(events).toEqual([]);
  }
  const impact = new SpaceFlight([
    { ...box, rotation: Quaternion.RotationYawPitchRoll(Math.PI / 2, 0, 0) }, wall,
  ], (event) => events.push(event));
  impact.step(1 / 120, idle);
  expect(events.some((e) => e.kind === "bump")).toBe(true);
  expect(impact.sample()[0]?.integrity).toBeLessThan(1);
});
