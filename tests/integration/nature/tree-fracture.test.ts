import { expect, it } from "vitest";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import type { GalleryValues } from "@scenurgy/asset-sdk";
import nature from "@scenurgy/nature-pack/gallery";

function insist<T>(v: T | undefined): T {
  if (v === undefined) throw Error("Missing tree fixture");
  return v;
}

/** @param id - Registered pack card. @param values - Held-out growth controls.
 * @returns Real generated display geometry, never a synthetic test cylinder. */
async function build(id: string, values: GalleryValues) {
  const card = insist(nature.find((c) => c.id === id));
  return card.build({ ...insist(card.presets[0]).values, destructible: true, ...values });
}

it.each([0, 1, 2, 3, 4])(
  "cuts through a grown bole and carries the entire canopy at LOD %i",
  async (detail) => {
    const model = await build("branching-tree", {
      detail,
      bend: 0,
      lean: 0,
      crownBase: 0.52,
      height: 10,
      trunkRadius: 0.31,
    });
    expect(model.fracture?.body).toBe("anchored");
    const session = createGalleryDamageSession(model);
    const before = insist(model.meshes[0]);
    const hit = insist(session.pick([0, 2, 20], [0, 0, -1]));
    expect(hit.part).toBe("stem");
    const cut = session.impact(hit, 1, 2);
    const top = insist(cut.detached?.[0]);
    expect(top.position[1]).toBeGreaterThan(2);
    expect(Math.hypot(...top.velocity)).toBeGreaterThan(0);
    expect(top.meshes.some((m) => m.surfaces?.some((s) => s.part.endsWith("-fan")))).toBe(true);
    expect(top.meshes[0]?.surfaceMap?.rgba).toBe(before.surfaceMap?.rgba);
    const trunk = insist(session.meshes[0]);
    expect(trunk.surfaces?.some((s) => s.part === "stem-base")).toBe(true);
    expect(trunk.surfaces?.some((s) => s.part.startsWith("limb-"))).toBe(false);
    expect(session.pick([0, 4, 20], [0, 0, -1])).toBeUndefined();
    expect(session.pick([0, 0.65, 20], [0, 0, -1])?.part).toBe("stem");
    const timber = insist(session.meshes[1]);
    expect(timber.detail?.kind).toBe("section");
    expect(timber.flow?.every((x, i) => i % 4 !== 3 || x === 1)).toBe(true);
    expect(before.surfaces?.some((s) => s.part.endsWith("-fan"))).toBe(true);
  },
);

it("leaves builder buffers, UV and silhouettes unchanged; a bare hollow is timber, not foliage", async () => {
  const values = { rootExposure: 0, branchDensity: 0, hollow: 0.69, detail: 0 };
  const plain = await build("branching-tree", { ...values, destructible: false });
  const live = await build("branching-tree", values);
  expect(plain.fracture).toBeUndefined();
  expect(live.fracture?.components.find((c) => c.part === "hollow")?.coreKind).toBe("wood");
  expect(live.fracture?.components.some((c) => c.part.endsWith("-fan"))).toBe(false);
  expect(live.meshes[0]?.indices).toEqual(plain.meshes[0]?.indices);
  expect(live.meshes[0]?.positions).toEqual(plain.meshes[0]?.positions);
  expect(live.meshes[0]?.surfaceMap?.uv).toEqual(plain.meshes[0]?.surfaceMap?.uv);
});
