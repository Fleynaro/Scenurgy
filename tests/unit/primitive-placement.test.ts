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
