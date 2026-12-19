import { expect, it } from "vitest";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import { composeOutfit } from "@scenurgy/asset-runtime";
import { buildEquipmentBody } from "@scenurgy/characters-deprecated-pack/equipment";
import gallery from "@scenurgy/characters-deprecated-pack/gallery";
import wearables from "@scenurgy/characters-deprecated-pack/wearables";

/** @param model - An actual composed or standalone model.
 * @returns Pick owners, not common draw groups. */
function owners(model: GalleryModel) {
  return new Set(model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]));
}

/** @param model - Assembled geometry. @param material - Shared finish.
 * @returns Real geometry for comparison with a historically fitted hat. */
function draw(model: GalleryModel, material: string) {
  const mesh = model.meshes.find((m) => m.material === "characters:finish." + material);
  if (!mesh) throw Error("Missing finish " + material);
  return mesh;
}

const hat = "characters/headwear";
const vest = "characters/base-top";
const shorts = "characters/base-bottom";

it("offers two independently editable real underlayers; the composer hides only covered skin", async () => {
  for (const card of gallery) expect(card.equipmentDefaults).toEqual([vest, shorts]);
  const body = await buildEquipmentBody("human", { lod: "mid", top: "jacket", headwear: "fedora" });
  const base = owners(body.model);
  const top = composeOutfit(body, wearables, [{ provider: vest, values: { fabric: 0x00ff00 } }]);
  const seen = owners(top);
  expect(seen.has("chest")).toBe(false);
  expect(seen.has("abdomen")).toBe(false);
  expect(seen.has("pelvis")).toBe(true);
  expect(seen.has(vest + "/knit.chest")).toBe(true);
  const patch = top.meshes.find((m) => m.part === vest + "/knit.chest");
  if (!patch) throw Error("Missing fabric");
  expect(patch.color).toEqual([0, 1, 0]);
  expect(patch.skin).toBeDefined();
  const skin = body.target.bodyRegions.find((r) => r.id === "chest")?.bounds;
  if (!skin) throw Error("Missing chest limits");
  // Fabric has its own pattern geometry outside the measured front skin,
  // not the same positions with the material on the body painted over.
  let front = -Infinity;
  for (const i of patch.indices) front = Math.max(front, patch.positions[3 * i + 2] ?? NaN);
  expect(front).toBeGreaterThan(skin[5]);
  const lower = owners(composeOutfit(body, wearables, [{ provider: shorts }]));
  expect(lower.has("pelvis")).toBe(false);
  expect(lower.has("leftThigh")).toBe(false);
  expect(lower.has("leftShin")).toBe(true);
  expect(lower.has("chest")).toBe(true);
  expect(lower.has(shorts + "/knit.rightThigh")).toBe(true);
  expect(owners(body.model)).toEqual(base);
  expect(top.rig).toBe(body.model.rig);
  expect(() =>
    composeOutfit(body, wearables, [{ provider: hat, values: { headwear: "none" } }]),
  ).toThrow();
  expect(() =>
    composeOutfit(body, wearables, [{ provider: vest, values: { fabric: -1 } }]),
  ).toThrow();
});

it("reuses the exact authored cap and fitted braid without covering a hybrid's horns or ears", async () => {
  const card = gallery.find((c) => c.id === "species");
  if (!card?.equipmentBody) throw Error("Missing species");
  const appearance = {
    lod: "mid",
    height: 2.1,
    frostGiant: 0.59,
    orc: 0.41,
    cranium: 0.93,
    horns: 1,
    hair: "braid",
    headwear: "cap",
    brimWidth: 0.7,
  };
  const body = await card.equipmentBody(appearance);
  const dressed = composeOutfit(body, wearables, [
    { provider: hat, values: { brimWidth: 0.7 } },
    { provider: shorts },
    { provider: vest },
  ]);
  const old = await card.build(appearance);
  for (const material of ["headwear", "hatBand", "hair"]) {
    const actual = draw(dressed, material),
      prior = draw(old, material);
    for (const attribute of ["positions", "normals", "indices"] as const) {
      const a = actual[attribute],
        b = prior[attribute];
      if (!a || !b) throw Error("Missing attribute " + attribute);
      expect(
        Buffer.from(a.buffer, a.byteOffset, a.byteLength).equals(
          Buffer.from(b.buffer, b.byteOffset, b.byteLength),
        ),
      ).toBe(true);
    }
    expect(actual.skin?.indices).toEqual(prior.skin?.indices);
  }
  const seen = owners(dressed);
  expect(seen.has("hair")).toBe(false);
  for (const name of ["hat.crown", "hat.band", "hat.button", "hat.brim", "hair"])
    expect(seen.has(hat + "/" + name), name).toBe(true);
  expect(seen.has("horn.left")).toBe(true);
  expect(seen.has("ear.right")).toBe(true);
  expect(owners(body.model).has("hair")).toBe(true);
});

it("materializes all four headwear cuts on a bald small frame at each detail level", async () => {
  let previous = Infinity;
  for (const lod of ["near", "mid", "far"]) {
    const body = await buildEquipmentBody("human", {
      lod,
      height: 1.45,
      headSize: 0,
      hair: "bald",
    });
    let count = 0;
    for (const headwear of ["cap", "beanie", "fedora", "bucket"]) {
      const model = composeOutfit(body, wearables, [
        { provider: hat, values: { headwear, headwearColor: 0x000000 } },
        { provider: vest },
        { provider: shorts },
      ]);
      const seen = owners(model);
      expect(seen.has(hat + "/hat.crown")).toBe(true);
      expect(seen.has(hat + "/hat.brim")).toBe(headwear !== "beanie");
      expect(seen.has(hat + "/hat.button")).toBe(headwear === "cap" && lod !== "far");
      expect(seen.has(hat + "/hair")).toBe(false);
      const crown = draw(model, "headwear");
      expect(crown.color).toEqual([0, 0, 0]);
      expect(crown.detail?.kind).toBe(lod === "near" ? "weave" : undefined);
      count += crown.indices.length;
    }
    expect(count).toBeLessThan(previous);
    previous = count;
  }
});
