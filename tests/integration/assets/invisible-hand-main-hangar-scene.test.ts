import { createHash } from "node:crypto";
import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import {
  buildMainHangarScene,
  mainHangarSceneGallery,
  verifyMainHangarScene,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/main-hangar-scene";
import {
  assertParkingClear,
  mapParking,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/main-hangar-scene/placement";
import { expect, it } from "vitest";

it("admits authentic and alternate gear, preserving the physical room in independent LODs", async () => {
  const near = await buildMainHangarScene(0, { hangar: { cutaway: true, spaceView: false } });
  const far = await buildMainHangarScene(2, { hangar: { cutaway: false, spaceView: false } });
  expect(near.facts["Parked vehicles"]).toBe(3);
  expect(near.facts["Static droids"]).toBe(3);
  expect(near.facts["Crew passages"]).toBe(2);
  expect(near.facts["Mounted fixtures"]).toBeGreaterThan(10);
  expect(near.facts["Checked floor bearings"]).toBeGreaterThan(6);
  expect(near.meshes.length).toBeGreaterThan(0);
  expect(near.complete.length).toBeGreaterThanOrEqual(near.meshes.length);
  expect(far.triangles).toBeLessThan(near.triangles);
  expect((await verifyMainHangarScene(near)).triangles).toBe(near.triangles);
  expect((await verifyMainHangarScene(far)).triangles).toBe(far.triangles);
  const hash = (contact: Float32Array) =>
    createHash("sha256")
      .update(new Uint8Array(contact.buffer, contact.byteOffset, contact.byteLength))
      .digest("hex");
  expect(hash(near.contact)).toBe(hash(far.contact));
  const varied = await buildMainHangarScene(1, {
    parking: mapParking,
    droids: false,
    equipment: false,
    hangar: { width: 70, spaceView: false },
  });
  expect(varied.facts["Parked vehicles"]).toBe(4);
  expect(varied.facts["Mounted fixtures"]).toBe(0);
  expect(varied.complete.some((d) => d.part.startsWith("parked.vulture."))).toBe(true);
});

it("keeps standalone edit presets, including the closed gate and attachable crew corridor", async () => {
  for (const preset of mainHangarSceneGallery.presets) {
    const admitted = checkedGalleryValues(mainHangarSceneGallery, preset.values);
    const model = await mainHangarSceneGallery.build(admitted);
    expect(model.meshes.length).toBeGreaterThan(0);
    expect(model.facts?.["Crew passages"]).toBe(2);
    if (admitted.closed === true) {
      expect(model.facts?.["Flight gate"]).toBe("Shut");
      expect(model.meshes.some((m) => m.part.startsWith("access."))).toBe(true);
    }
  }
  expect(() => {
    assertParkingClear(
      "invalid",
      { min: [-2, 0, -3], max: [2, 2, 3] },
      { min: [-1, 0, -2], max: [1, 4, 2] },
      [],
    );
  }).toThrow(/exceeds/);
});
