import { expect, it } from "vitest";
import { applyPose, rotateVector } from "@scenurgy/asset-sdk";
import type { LocalPose } from "@scenurgy/asset-sdk";
import { mountMechanismControl, type MechanismControl } from "@scenurgy/asset-sdk/mechanisms";
import { createMechanismState, type MechanismPose } from "@scenurgy/asset-runtime/mechanisms";
import type { Vec3 } from "@scenurgy/contracts";

function move(p: MechanismPose, point: Vec3): Vec3 {
  const [dx, dy, dz] = p.translation;
  const [x, y, z] = point;
  const a = p.linear;
  if (a)
    return [
      a[0] * x + a[1] * y + a[2] * z + dx,
      a[3] * x + a[4] * y + a[5] * z + dy,
      a[6] * x + a[7] * y + a[8] * z + dz,
    ];
  const [i, j, k] = rotateVector(point, p.rotation);
  return [i + dx, j + dy, k + dz];
}

it("uses the same compound motion on a nested child after arbitrary proper placement", () => {
  const c = {
    id: "range",
    path: ["leaf"],
    label: "Open",
    initial: 0.35,
    durationTicks: 60,
    outputs: [
      { kind: "hinge", part: "skin", axis: [0, 1, 0], pivot: [1, 2, 3], radians: 0.72 },
      { kind: "translate", part: "skin", delta: [0.5, 0, -1] },
      {
        kind: "axialScale",
        part: "skin",
        axis: [1, 0, 0],
        anchor: [0, 0, 1],
        initialScale: 1,
        finalScale: 0.65,
      },
    ],
  } satisfies MechanismControl;
  const q = Math.sin(Math.PI / 7) / Math.sqrt(3),
    mount: LocalPose = { position: [12, -1, 6], rotation: [q, q, q, Math.cos(Math.PI / 7)] };
  const first = mountMechanismControl(c, {
    pose: mount,
    path: ["room-a"],
    part: (id) => "A/" + id,
  });
  const second = mountMechanismControl(c, {
    pose: { ...mount, position: [60, 12, -1] },
    path: ["room-b"],
    part: (id) => "B/" + id,
  });
  const child = createMechanismState({ schemaVersion: 1, controls: [c] });
  const parent = createMechanismState({ schemaVersion: 1, controls: [first, second] });
  child.setTarget(c, 1, 8);
  parent.setTarget(first, 1, 8);
  for (const tick of [8, 20, 48, 60]) {
    const childPose = child.poses(tick)[0];
    const parentPose = parent.poses(tick).find((p) => p.part === "A/skin");
    if (!childPose || !parentPose) throw Error("Missing semantic leaf");
    const origin: Vec3 = [-1.2, 0.27, 4.6];
    const expected = applyPose(move(childPose, origin), mount);
    const got = move(parentPose, applyPose(origin, mount));
    got.forEach((n, i) => expect(n).toBeCloseTo(expected[i] ?? NaN, 11));
    expect(parent.read(second, tick).current).toBe(0.35);
  }
  expect(first.path).toEqual(["room-a", "leaf"]);
  expect(second.path).toEqual(["room-b", "leaf"]);
  expect(parent.poses(60).find((p) => p.part === "B/skin")?.translation).toEqual([0, 0, 0]);
});
