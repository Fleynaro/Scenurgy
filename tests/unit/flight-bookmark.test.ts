import { flightOverview } from "../../apps/client/terrain/rendering/flight-overview";
import { expect, it } from "vitest";
import { terrainFrame } from "@scenurgy/nature-pack/elevation/terrain-design";
import { readGroundViewpoint } from "../../apps/client/world/checkpoint-slot";
import { flightBookmark } from "../../apps/client/terrain/rendering/flight-range";

const witness = "f".repeat(64);
const old = { witness, frame: terrainFrame, centre: [-19, 8.25, -128], yaw: -0.35, pitch: 0.5 };

it("keeps old camera saves readable and detaches a bounded spectator focus", () => {
  expect(readGroundViewpoint(old)).toEqual(old);
  const focus = { x: -2, z: -3 };
  const saved = readGroundViewpoint({ ...old, focus });
  focus.x = 11;
  expect(flightBookmark(saved, witness)).toEqual({ ...old, focus: { x: -2, z: -3 } });
  for (const x of [NaN, Infinity, 0.2, 2 ** 31]) {
    expect(readGroundViewpoint({ ...old, focus: { x, z: 0 } })).toEqual(old);
  }
});

it("rejects a stale recipe, remote display pretending to cover the eye, or impossible elevation", () => {
  const restore = (extra: Record<string, unknown>) =>
    flightBookmark(readGroundViewpoint({ ...old, ...extra }), witness);
  expect(restore({ witness: "0".repeat(64) })).toBeUndefined();
  expect(restore({ frame: "different:frame" })).toBeUndefined();
  expect(restore({ focus: { x: 314, z: -3 } })).toBeUndefined();
  expect(restore({ centre: [42, 1e20, 0] })).toBeUndefined();
  expect(restore({ centre: [1e20, 0, 0] })).toBeUndefined();
});

it("lifts only the first live eye over the measured view cone, never a bookmark or subsequent descent", () => {
  // The same stream reducer sees signed owners, water, rock or bank vertices;
  // no camera-coordinate noise lookup or angle-specific preset is involved.
  const eye = { position: [-16, 10, -32] as const, yaw: 0, pitch: -Math.PI / 4 };
  const owner = { x: -1, z: -1 };
  const front = new Float32Array([48, 41, 62]),
    backAndSide = new Float32Array([48, 160, 5, 0, 170, 53]);
  for (const order of [
    [front, backAndSide],
    [backAndSide, front],
  ]) {
    const initial = flightOverview(eye, false);
    for (const points of order) initial.observe(owner, points);
    expect(initial.project(10)).toBeCloseTo(83, 6);
    initial.observe(owner, new Float32Array([48, 900, 62]));
    expect(initial.project(-20)).toBe(-20);
    const resume = flightOverview(eye, true);
    for (const points of order) resume.observe(owner, points);
    expect(resume.project(10)).toBe(10);
    const high = flightOverview({ ...eye, position: [-16, 800, -32] }, false);
    for (const points of order) high.observe(owner, points);
    expect(high.project(800)).toBe(800);
  }
});
