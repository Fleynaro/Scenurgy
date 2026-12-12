import { expect, it } from "vitest";
import type { AssetPart, ColliderRecipe, LocalPose } from "@scenurgy/asset-sdk";
import { parseDurableId, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import { checkPrimitivePlacement } from "../../packages/generation/spatial/primitive-placement";
import type { StaticPlacement } from "../../packages/generation";

const frame = parseDurableId("fixture:primitive", "");
const parent = parseLocalId("parent", "");
const child = parseLocalId("child", "");
const colliderId = parseLocalId("solid", "");
const kind = parseSymbol("fixture:stock", "");

const zero: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
const base: StaticPlacement = {
  frame,
  pose: zero,
  scope: { min: [-8, -4, -8], max: [8, 4, 8] },
};
const actual = new Map([[parent, { id: parent, type: kind, pose: zero }]]);
const free = () => true;
const epsilon = 1e-7;
const quarterY = [0, Math.SQRT1_2, 0, Math.SQRT1_2] as const;

it("composes three authored transforms to measure the low point in signed world metres", () => {
  const ancestry: AssetPart[] = [
    { id: parent, type: kind, pose: { position: [1, 0, 0], rotation: quarterY } },
    { id: child, type: kind, parent, pose: { ...zero, position: [0, 0.2, 2] } },
  ];
  const floor = { frame, min: [4.6, 0.6], max: [5.4, 1.4], height: 0 } as const;
  const place = { ...base, pose: { position: [5, 0, 4], rotation: quarterY }, floor } as const;
  const box: ColliderRecipe = {
    id: colliderId,
    part: child,
    response: "solid",
    pose: { ...zero, position: [0, -0.05, 0] },
    shape: { kind: "box", size: [0.2, 0.5, 0.3] },
  };
  const parts = new Map(ancestry.map((part) => [part.id, part]));
  expect(checkPrimitivePlacement(parts, [box], place, epsilon, free)).toEqual({
    kind: "RejectedAssignment",
    reason: "FloorPenetration",
  });
  const shifted = { ...place, pose: { ...place.pose, position: [5, 0.2, 4] as const } };
  expect(checkPrimitivePlacement(parts, [box], shifted, epsilon, free)).toBeUndefined();
});

it("does not mistake an empty corner of a rotated primitive's broad phase for penetration", () => {
  const box: ColliderRecipe = {
    id: colliderId,
    part: parent,
    response: "solid",
    pose: {
      position: [0, -0.02, 0],
      rotation: [0, Math.sin(Math.PI / 8), 0, Math.cos(Math.PI / 8)],
    },
    shape: { kind: "box", size: [1.2, 0.2, 3] },
  };
  // The long local Z axis lies on positive X/Z together. This corner has
  // opposite signs and is empty despite overlapping both projected bounds.
  const floor = { frame, min: [1.32, -1.47], max: [1.47, -1.32], height: 0 } as const;
  expect(checkPrimitivePlacement(actual, [box], { ...base, floor }, epsilon, free)).toEqual({
    kind: "Unknown",
    reason: "IncompleteContext",
  });
});

it("bounds horizontal capsule ends, ignores triggers, and does not infer a pinned mesh's shape", () => {
  const capsule = {
    id: colliderId,
    part: parent,
    response: "solid",
    pose: { position: [0, 1, 0], rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2] },
    shape: { kind: "capsule", segmentLength: 1, radius: 0.3 },
  } as const satisfies ColliderRecipe;
  const place = { ...base, scope: { min: [-0.79, 0, -1], max: [0.79, 2, 1] } } as const;
  expect(checkPrimitivePlacement(actual, [capsule], place, epsilon, free)).toEqual({
    kind: "RejectedAssignment",
    reason: "OutsideScope",
  });
  const sphere = { ...capsule, shape: { kind: "sphere", radius: 0.3 } } as const;
  expect(checkPrimitivePlacement(actual, [sphere], place, epsilon, free)).toBeUndefined();
  expect(
    checkPrimitivePlacement(actual, [{ ...capsule, response: "trigger" }], place, epsilon, free),
  ).toBeUndefined();
  const mesh = { ...capsule, shape: { kind: "mesh", digest: "a".repeat(64) } } as const;
  expect(checkPrimitivePlacement(actual, [mesh], place, epsilon, free)).toEqual({
    kind: "Unknown",
    reason: "IncompleteContext",
  });
  let units = 1;
  expect(checkPrimitivePlacement(actual, [sphere], place, epsilon, () => units-- > 0)).toEqual({
    kind: "Unknown",
    reason: "BudgetExceeded",
  });
});

it("requires the same part's analytic solid at the exact floor point, not a touching neighbor", () => {
  const floor = { frame, min: [-1, -1], max: [1, 1], height: 0 } as const;
  const place = { ...base, floor };
  const owners = new Map([...actual, [child, { id: child, type: kind, pose: zero }]]);
  const point = [0, 0, 0] as const;
  const contacts = new Map([[parent, [point]]]);
  const sphere = {
    id: colliderId,
    part: parent,
    response: "solid",
    pose: { ...zero, position: [0, 0.2, 0] },
    shape: { kind: "sphere", radius: 0.2 },
  } as const satisfies ColliderRecipe;
  const neighbor = { ...sphere, id: parseLocalId("otherSolid", ""), part: child };
  const moved = { ...sphere, pose: { ...zero, position: [0.12, 0.2, 0] } } as const;
  expect(checkPrimitivePlacement(owners, [sphere], place, epsilon, free, contacts)).toBeUndefined();
  // Overlapping projected bounds and another solid through the target do not make
  // a horizontally displaced spherical tangent support the first owner.
  expect(
    checkPrimitivePlacement(owners, [moved, neighbor], place, epsilon, free, contacts),
  ).toEqual({
    kind: "RejectedAssignment",
    reason: "MissingContact",
  });
  expect(checkPrimitivePlacement(owners, [neighbor], place, epsilon, free, contacts)).toEqual({
    kind: "Unknown",
    reason: "IncompleteContext",
  });
  const opaque = {
    ...sphere,
    id: parseLocalId("pinnedMesh", ""),
    shape: { kind: "mesh", digest: "a".repeat(64) },
  } as const;
  expect(
    checkPrimitivePlacement(owners, [moved, neighbor, opaque], place, epsilon, free, contacts),
  ).toEqual({
    kind: "Unknown",
    reason: "IncompleteContext",
  });
  expect(checkPrimitivePlacement(owners, [moved, neighbor], place, epsilon, free)).toBeUndefined();
});

it("tests the rotated capsule's local segment at the floor with the actual contact tolerance and budget", () => {
  const floor = { frame, min: [2, -2], max: [4, 0], height: 0 } as const;
  const place = { ...base, floor, pose: { position: [3, 0, -1], rotation: quarterY } } as const;
  const contact = [3, 0, -1.25] as const; // Along the transformed capsule segment, but not its centre.
  const contacts = new Map([[parent, [contact]]]);
  const build = (gap: number): ColliderRecipe => ({
    id: colliderId,
    part: parent,
    response: "solid",
    pose: {
      position: [0, 0.2 + gap, 0],
      rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2],
    },
    shape: { kind: "capsule", radius: 0.2, segmentLength: 0.8 },
  });
  expect(
    checkPrimitivePlacement(actual, [build(0)], place, epsilon, free, contacts),
  ).toBeUndefined();
  expect(
    checkPrimitivePlacement(actual, [build(epsilon / 4)], place, epsilon, free, contacts),
  ).toBeUndefined();
  expect(
    checkPrimitivePlacement(actual, [build(4 * epsilon)], place, epsilon, free, contacts),
  ).toEqual({
    kind: "RejectedAssignment",
    reason: "MissingContact",
  });
  let units = 2; // The collider and ancestry fit; the new analytical port test is not free.
  expect(
    checkPrimitivePlacement(actual, [build(0)], place, epsilon, () => units-- > 0, contacts),
  ).toEqual({
    kind: "Unknown",
    reason: "BudgetExceeded",
  });
});
