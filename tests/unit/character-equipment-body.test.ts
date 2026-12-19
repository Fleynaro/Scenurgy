import { expect, it } from "vitest";
import type { EquipmentBody, GalleryModel } from "@scenurgy/asset-sdk";
import { canonicalHash } from "@scenurgy/contracts";
import {
  charactersManifest1_0,
  charactersManifest1_1,
  charactersManifest1_2Motion,
  charactersManifest1_2Species,
} from "@scenurgy/characters-deprecated-pack";
import { buildEquipmentBody, equipmentOmitFields } from "@scenurgy/characters-deprecated-pack/equipment";
import gallery from "@scenurgy/characters-deprecated-pack/gallery";

/** @param model - Real gallery output. @returns Drawn owners of single
 * and batched surfaces; no logical groups or detail-omitted parts. */
function visible(model: GalleryModel) {
  return new Set(
    model.meshes.flatMap((mesh) => mesh.surfaces?.map((range) => range.part) ?? [mesh.part]),
  );
}

/** @param body - Body exported to the composer. Check both directions of
 * the mapping: every rendered owner is covered once and nothing invented. */
function checkBody(body: EquipmentBody) {
  const partition = Object.values(body.regions).flat();
  expect(new Set(partition)).toEqual(visible(body.model));
  expect(partition).toHaveLength(new Set(partition).size);
  expect(body.model.meshes.every((mesh) => !!mesh.normals && !!mesh.skin)).toBe(true);
  expect(body.model.meshes.some((mesh) => mesh.skin?.morphs.length)).toBe(true);
  expect(body.target.stature).toBe(body.model.rig.stature);
  expect(body.target.rig.family).toBe("humanoid");
  expect(body.target.rig.sockets.leftEye?.position).toEqual(body.anchors.leftEye?.at);
  expect(body.target.morphs.find(({ id }) => id === "body:fat")?.value).toBe(body.traits?.fat);
  for (const { id, bounds } of body.target.bodyRegions) {
    expect(body.regions[id]?.length).toBeGreaterThan(0);
    if (!bounds) throw Error("Missing bounds");
    expect(bounds[0]).toBeLessThan(bounds[3]);
    expect(bounds[1]).toBeLessThan(bounds[4]);
    expect(bounds[2]).toBeLessThan(bounds[5]);
  }
  expect(body.model.rig.channels).toHaveLength(52);
  expect(body.model.rig.clips.length).toBeGreaterThan(0);
  for (const joint of body.model.rig.joints) {
    expect(body.anchors[joint.id]).toEqual({ joint: joint.id, at: joint.at });
  }
  for (const side of ["left", "right"]) {
    // The eye anchor is on the cornea, under the separate raised pupil.
    // The centre vertex of that pupil must lie within 1 mm, including
    // the 0.53 sculpt-mm pigment offset at the largest supported sizes.
    const eye = body.anchors[side + "Eye"];
    const ear = body.anchors[side + "Ear"];
    if (!eye || !ear) throw Error("Missing face attachment");
    expect(eye.joint).toBe("head");
    expect(ear.joint).toBe("head");
    const sign = side === "left" ? 1 : -1;
    expect(eye.at[0] * sign).toBeGreaterThan(0);
    expect(ear.at[0] * sign).toBeGreaterThan(eye.at[0] * sign);
    let distance = Infinity;
    for (const mesh of body.model.meshes) {
      const ranges = mesh.surfaces ?? [
        { part: mesh.part, firstIndex: 0, indexCount: mesh.indices.length },
      ];
      for (const range of ranges) {
        if (range.part !== "eye." + side + ".pupil") continue;
        for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; ++i) {
          const index = 3 * (mesh.indices[i] ?? NaN);
          distance = Math.min(
            distance,
            Math.hypot(
              (mesh.positions[index] ?? NaN) - eye.at[0],
              (mesh.positions[index + 1] ?? NaN) - eye.at[1],
              (mesh.positions[index + 2] ?? NaN) - eye.at[2],
            ),
          );
        }
      }
    }
    expect(distance).toBeLessThan(0.001);
    expect(body.regions[side + "Hand"]).toContain(side + "Index");
    expect(body.regions[side + "Foot"]).toContain(side + "Foot.hallux");
  }
}

it("regenerates covered anatomy without editing the old outfit or suppressing face and grooming", async () => {
  const card = gallery.find((entry) => entry.id === "human-procedural");
  if (!card?.equipmentBody) throw Error("Missing neutral human adapter");
  const appearance = Object.freeze({
    lod: "far",
    height: 1.45,
    muscle: 0,
    fat: 0,
    headSize: 0,
    armSize: 0,
    hair: "braid",
    beard: "boxed",
    facePaint: "festival",
    top: "suit",
    bottom: "slacks",
    neckwear: "tie",
    gloves: "full",
    headwear: "cap",
    shoes: "boots",
  });
  const body = await card.equipmentBody(appearance);
  checkBody(body);
  expect(body.level).toBe(2);
  expect(body.regions.head).toContain("nose");
  expect(body.regions.beard).toContain("beard");
  expect(body.regions.hair).toContain("hair");
  expect(body.regions.ears).toHaveLength(2);
  expect(body.regions.crown).toBeUndefined();
  expect(body.slots).not.toContain("body:tail");
  const base = visible(body.model);
  const old = await card.build(appearance);
  const clothed = visible(old);
  for (const id of ["top", "top.tie", "bottom", "leftGlove", "hat.crown", "rightFoot.shoe"]) {
    expect(clothed.has(id), id).toBe(true);
    expect(base.has(id), id).toBe(false);
  }
  for (const id of ["chest", "abdomen", "pelvis", "leftForearm", "rightShin"]) {
    expect(base.has(id), id).toBe(true);
    expect(clothed.has(id), id).toBe(false);
  }
  expect(body.model.rig.joints).toEqual(old.rig?.joints);
});

it("keeps hybrid anchors stable across LODs while tracking only present appendages", async () => {
  const card = gallery.find((entry) => entry.id === "species");
  if (!card?.equipmentBody) throw Error("Missing neutral species adapter");
  const input = {
    height: 2.1,
    fat: 1,
    muscle: 1,
    faceWidth: 1,
    eyeSpacing: 1,
    lynx: 0.44,
    frostGiant: 0.56,
    tail: 1,
    tailFin: 1,
    horns: 1,
    claws: 1,
    dorsal: 1,
    largeEyes: 1,
    hair: "bald",
    neckwear: "tie",
    shoes: "boots",
  };
  let reference: EquipmentBody["anchors"] | undefined;
  let triangles = Infinity;
  let identity: string | undefined;
  for (const [level, lod] of ["near", "mid", "far"].entries()) {
    const body = await card.equipmentBody({ ...input, lod });
    checkBody(body);
    expect(body.level).toBe(level);
    expect(body.traits?.height).toBe(body.model.rig.stature);
    expect(body.model.rig.stature).toBeGreaterThan(input.height);
    identity ??= body.target.instanceId;
    expect(body.target.instanceId).toBe(identity);
    expect(body.target.morphology.species).toBe("hybrid");
    expect(
      body.target.morphology.appendages.find(({ id }) => id === "horn.left")?.clearance,
    ).toBeGreaterThan(0);
    expect(body.target.morphology.tags).toContain("tail");
    expect(body.traits?.lynx).toBeUndefined();
    expect(body.regions.hair).toBeUndefined();
    expect(body.regions.crown).toContain("horn.left");
    expect(body.regions.tail).toContain("tail");
    expect(body.regions.dorsalFin).toContain("dorsalFin");
    expect(body.regions.rightHand).toContain("rightIndex.claw");
    expect(body.regions.leftFoot).toContain("leftFoot.hallux.claw");
    expect(body.anchors.tail4?.joint).toBe("tail4");
    expect(body.slots).toContain("body:tail");
    reference ??= body.anchors;
    expect(body.anchors).toEqual(reference);
    const count = body.model.meshes.reduce((sum, mesh) => sum + mesh.indices.length / 3, 0);
    expect(count).toBeLessThan(triangles);
    triangles = count;
  }
});

it("preserves settings domains for hidden fields and rejects malformed inputs before projection", async () => {
  for (const card of gallery.filter((entry) => entry.equipmentBody)) {
    expect(card.equipmentOmitFields).toEqual(equipmentOmitFields);
    expect(new Set(equipmentOmitFields)).toEqual(
      new Set(
        card.fields
          .filter((field) => field.group === "Wardrobe" || field.group === "Headwear")
          .map((field) => field.key),
      ),
    );
  }
  await expect(buildEquipmentBody("human", { lod: "blur" })).rejects.toThrow();
  await expect(buildEquipmentBody("human", { top: "unsupported" })).rejects.toThrow();
  await expect(buildEquipmentBody("species", { gloveColor: Infinity })).rejects.toThrow();
  await expect(buildEquipmentBody("species", { horns: -1 })).rejects.toThrow();
  await expect(buildEquipmentBody("human", { tail: 1 })).rejects.toThrow();
});

it("keeps retained character manifests separate from the new equipment entry point", async () => {
  expect(await canonicalHash(charactersManifest1_0)).toBe(
    "91ab2ec3cf402813c075b41771833b56d1ea555cab27ca2628633b8910b1dbcc",
  );
  expect(await canonicalHash(charactersManifest1_1)).toBe(
    "b06bd1128c8a814f6793d5caa186e8dd3f5496f8767a052ba991b541e29ef4bd",
  );
  expect(await canonicalHash(charactersManifest1_2Motion)).not.toBe(
    await canonicalHash(charactersManifest1_2Species),
  );
});
