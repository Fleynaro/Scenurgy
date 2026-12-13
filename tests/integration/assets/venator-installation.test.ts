import { expect, it } from "vitest";
import {
  buildVenatorInspection,
  installRoom,
  venatorInspectionCard,
} from "@scenurgy/star-wars-pack/levels/venator/installation";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { blocked } from "./triangle-contact-fixture";

it("mounts owned triangle and material streams using actual rig-independent transforms", () => {
  const a = Math.sqrt(1 / 3),
    mesh: GalleryMesh = {
      part: "leaf",
      material: "steel",
      color: [0.1, 0.2, 0.3],
      positions: new Float32Array([0, 0, 0, 1, 1, 0, 0, 1, 1]),
      normals: new Float32Array([a, -a, a, a, -a, a, a, -a, a]),
      indices: new Uint16Array([0, 1, 2]),
      surfaces: [{ slot: parseLocalId("port", ""), part: "leaf", firstIndex: 0, indexCount: 3 }],
    };
  const [output] = installRoom([mesh], "aftbay", {
    pose: {
      position: [21, 16, -13],
      rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2],
    },
    localScale: [2, 3, 4],
  });
  if (!output?.normals) throw Error("Missing installed mesh");
  expect([...output.positions]).toEqual([21, 16, -13, 21, 19, -15, 25, 19, -13]);
  const [x, y, z] = output.normals;
  expect(Math.hypot(Number(x), Number(y), Number(z))).toBeCloseTo(1, 6);
  expect(3 * Number(y) - 2 * Number(z)).toBeCloseTo(0, 6);
  expect(4 * Number(x) + 3 * Number(y)).toBeCloseTo(0, 6);
  expect(output.indices).toBe(mesh.indices);
  expect(output.color).toBe(mesh.color);
  expect(output.part).toBe("aftbay.leaf");
  expect(output.surfaces?.[0]).toEqual({
    slot: "aftbay.port",
    part: "aftbay.leaf",
    firstIndex: 0,
    indexCount: 3,
  });
  expect(mesh.positions[3]).toBe(1);
  expect(mesh.part).toBe("leaf");
});

it("uses real per-module mesh draws only for the selected ship level and never at far LOD", async () => {
  const all = await buildVenatorInspection({
    length: 1060,
    beam: 107,
    bridgeHeight: 112,
    lod: "mid",
    includeInteriors: true,
    bayOpening: 57,
  });
  expect(all.facts?.["Mounted rooms"]).toBe(3);
  const mounted = all.meshes.filter((m) => /^(forebay|aftbay|bridgeDeck)\./.test(m.part));
  for (const prefix of ["forebay", "aftbay", "bridgeDeck"])
    expect(mounted.some((m) => m.part.startsWith(prefix + ".") && m.indices.length > 0)).toBe(true);
  const [plain, far, bareFar] = await Promise.all([
    buildVenatorInspection({ lod: "mid", includeInteriors: false, bayOpening: 57 }),
    buildVenatorInspection({ lod: "far", includeInteriors: true, bayOpening: 57 }),
    buildVenatorInspection({ lod: "far", includeInteriors: false, bayOpening: 57 }),
  ]);
  expect(plain.facts?.["Mounted rooms"]).toBe(0);
  expect(far.facts?.["Mounted rooms"]).toBe(0);
  expect(far.meshes).toEqual(bareFar.meshes);
  expect(far.facts?.Triangles).toBeLessThan(Number(all.facts?.Triangles));
  expect(venatorInspectionCard.presets[2]?.values.includeInteriors).toBe(true);
  expect(venatorInspectionCard.previousSettings?.[0]?.additions.includeInteriors).toBe(false);
}, 30000);

it("looks through the installed dorsal and lateral mouths rather than through hull walls", async () => {
  const [open, closed] = await Promise.all([
    buildVenatorInspection({ length: 1000, lod: "mid", includeInteriors: true, bayOpening: 100 }),
    buildVenatorInspection({ length: 1000, lod: "mid", includeInteriors: true, bayOpening: 0 }),
  ]);
  // These are held-out points in reference ship metres from the documented
  // apertures, not sample points fetched from the occurrence pose under test.
  // Ignore intentional force-field glazing for the open lateral visual path.
  const opaque = (meshes: readonly GalleryMesh[]) =>
    meshes.filter((mesh) => !mesh.background && (mesh.opacity ?? 1) >= 0.93);
  const seen = opaque(open.meshes);
  for (const z of [201.4, 221.5, 256.1]) {
    expect(blocked(seen, [0.7, 25, z], [0, 1, 0], 18)).toBe(false);
    expect(blocked(opaque(closed.meshes), [0.7, 25, z], [0, 1, 0], 18)).toBe(true);
  }
  for (const z of [-127.1, -119.7, -108.3])
    expect(blocked(seen, [115, 1.4, z], [1, 0, 0], 4)).toBe(false);
  // The forward viewport is glazing, not a cosmetic dark hull plate.
  // At this theatre seat height the pane is the only visible obstruction.
  const eye = [24.25, 162.5, -146.3] as const;
  const glazing = open.meshes.filter(
    (mesh) => mesh.part.startsWith("bridgeDeck.") && (mesh.opacity ?? 1) < 0.93,
  );
  expect(blocked(glazing, eye, [0, 0, 1], 0.8)).toBe(true);
  expect(blocked(seen, eye, [0, 0, 1], 0.8)).toBe(false);
  // A lower downward ray still terminates on the independently supplied deck.
  const deck = seen.filter((mesh) => mesh.part.startsWith("forebay."));
  expect(blocked(deck, [1.7, -9, 232.3], [0, -1, 0], 0.12)).toBe(true);
}, 30000);
