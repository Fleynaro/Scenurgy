import { expect, it } from "vitest";
import {
  availableCameraLocations,
  type GalleryCameraLocation,
  type GalleryMesh,
} from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import hand from "../../asset-packs/star-wars/spacecraft/ships/invisible-hand/gallery";
import { discover, readSettings } from "../../apps/client/gallery/catalog";

const mesh: GalleryMesh = {
  part: "room",
  color: [0, 0, 0],
  material: "paint",
  roughness: 1,
  indices: Uint16Array.of(0, 1, 2),
  positions: Float32Array.of(0, 0, 0, 0, 1, 0, 1, 0, 0),
};
const point: GalleryCameraLocation = {
  id: "inside",
  label: "Inside",
  description: "Inside the model.",
  eye: [0, 1, 2],
  target: [0, 1, 1],
  fov: 1,
  owners: ["room"],
};

it("accepts only usable, unique camera locations for emitted parts of the resident model", () => {
  expect(availableCameraLocations({ meshes: [mesh] })).toEqual([]);
  expect(
    availableCameraLocations({
      meshes: [mesh],
      cameraLocations: [
        { ...point, id: "missing", owners: ["missing"] },
        { ...point, id: "not-a-pose", eye: point.target },
        { ...point, id: "bad-fov", fov: Infinity },
        { ...point, id: "bad-position", eye: [0, Infinity, 1] },
        { ...point, id: "no-name", label: "" },
        point,
        point,
      ],
    }),
  ).toEqual([point]);
  expect(
    availableCameraLocations({ cameraLocations: [point], meshes: [{ ...mesh, background: true }] }),
  ).toEqual([]);
  expect(
    availableCameraLocations({
      cameraLocations: [point],
      meshes: [{ ...mesh, indices: new Uint16Array() }],
    }),
  ).toEqual([]);
  expect(
    availableCameraLocations({
      meshes: [
        {
          ...mesh,
          part: "batch",
          surfaces: [
            { part: "room", slot: parseLocalId("room.paint", ""), firstIndex: 0, indexCount: 3 },
          ],
        },
      ],
      cameraLocations: [point, { ...point, id: "group", owners: ["batch"] }],
    }),
  ).toEqual([point]);
});

it("imports the old Invisible Hand display-only camera setting without changing the saved geometry controls", async () => {
  const { catalog } = await discover({
    "../star-wars/gallery.ts": () => Promise.resolve({ default: [hand] }),
  });
  const registered = catalog.items.find((item) => item.id === "invisible-hand");
  if (!registered) throw Error("No proved card");
  const original = {
    ...hand.presets[0]!.values,
    seed: 2861,
    bayOpening: 38,
    embeddedLevels: true,
    interiorView: "dooku-bow",
  };
  const restored = readSettings(registered, {
    builder: registered.key,
    version: 1,
    values: original,
  });
  expect(restored).toMatchObject({ seed: 2861, bayOpening: 38, embeddedLevels: true });
  expect(restored).not.toHaveProperty("interiorView");
});
