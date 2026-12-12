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
