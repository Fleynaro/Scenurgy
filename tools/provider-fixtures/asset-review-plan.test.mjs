import { strict as assert } from "node:assert";
import { test } from "node:test";
import { readReviewPlan } from "./asset-review-plan.mjs";

const first = { pack: "star-wars", model: "venator", file: "bow.jpg" };

test("decodes a shared review profile without altering real builder parameters", () => {
  const values = { length: 1137, cutaway: false, livery: "republic" };
  const camera = [-490, 610, 830, 0, 25, 65, 0.74];
  const [exact, automatic] = readReviewPlan({
    version: 1,
    frames: [
      { ...first, camera, preset: 3, values, quality: "hd", context: true },
      { pack: "furniture", model: "spindle-chair", file: "chair.jpg" },
    ],
  });
  assert.deepEqual(exact, { ...first, camera, preset: 3, values, quality: "hd", context: true });
  assert.deepEqual(automatic, {
    pack: "furniture",
    model: "spindle-chair",
    file: "chair.jpg",
    camera: undefined,
    values: undefined,
    preset: 0,
    quality: "standard",
    context: true,
  });
});

test("refuses path escapes, collisions, invented scene keys and nonphysical cameras", () => {
  for (const row of [
    { ...first, file: "../bow.jpg" },
    { ...first, model: "some/other" },
    { ...first, preset: 1.3 },
    { ...first, camera: [0, 0, 0, 0, 0, 0, 1] },
    { ...first, camera: [0, 0, Infinity, 0, 0, 1, 1] },
    { ...first, values: { parts: [{ shape: "cube" }] } },
    { ...first, values: JSON.parse('{"__proto__":true}') },
    { ...first, stageCode: "other" },
  ])
    assert.throws(() => readReviewPlan({ version: 1, frames: [row] }), /Invalid or duplicate/u);
  assert.throws(() => readReviewPlan({ version: 1, frames: [first, first] }), /duplicate/u);
  assert.throws(
    () => readReviewPlan({ version: 1, frames: Array.from({ length: 257 }, () => first) }),
    /256/u,
  );
});
