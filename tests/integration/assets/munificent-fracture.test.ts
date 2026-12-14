import { expect, it } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { createGalleryDamageSession, type DetachedSection } from "@scenurgy/asset-runtime";
import { checkedGalleryValues, type GalleryMesh } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/star-wars-pack/gallery";
import { detachedSections } from "../../../apps/client/gallery/range/sections";

async function frigate(lod: string) {
  const card = cards.find((item) => item.id === "munificent");
  const standard = card?.presets[0];
  if (!card || !standard) throw Error("Missing frigate inspection recipe");
  const values = checkedGalleryValues(card, { ...standard.values, destructible: true, lod });
  return createGalleryDamageSession(await card.build(values));
}

// A single ray can pass through the centre of the old panel even though
// whole strips of relief and edge lining remain. Check *all* live draws.
function hasStock(meshes: readonly GalleryMesh[], owner: string) {
  return meshes.some(
    (mesh) =>
      mesh.indices.length &&
      (mesh.surfaces?.some((s) => s.part === owner && s.indexCount > 0) ?? mesh.part === owner),
  );
}

// Exercise the presentation pool as well as the worker geometry. The body
// should still be in motion long after the cosmetic particles have expired.
function follow(section: DetachedSection, pole: number, scale: number) {
  const engine = new NullEngine(),
    scene = new Scene(engine);
  const groups = detachedSections(
    {
      scene,
      upload() {
        /* Only the shared pose is under test. */
      },
    },
    scale,
  );
  try {
    groups.add(section);
    const pivot = scene.meshes[0]?.parent;
    if (!pivot) throw Error("No pivot on the detached cap");
    expect(scene.meshes.every((mesh) => mesh.parent === pivot)).toBe(true);
    const start = pivot.computeWorldMatrix(true).getTranslation().y;
    expect(start).toBeCloseTo(section.position[1], 3);
    for (let frame = 0; frame < 240; frame++) groups.tick(1 / 60, 0);
    const end = pivot.computeWorldMatrix(true).getTranslation().y;
    expect(groups.count).toBe(1);
    expect((end - start) * pole).toBeGreaterThan(scale * 0.08);
    expect(end).toBeCloseTo(section.position[1] + 4 * section.velocity[1], 3);
  } finally {
    groups.dispose();
    scene.dispose();
    engine.dispose();
  }
}

it.each([
  { lod: "near", pole: -1, side: 1, level: 51 },
  { lod: "mid", pole: -1, side: -1, level: 58 },
  { lod: "far", pole: -1, side: 1, level: 51 },
  { lod: "near", pole: 1, side: -1, level: 58 },
])(
  "Munificent $lod, pole $pole, heading $side: releases cap, relief and lining as one",
  async ({ lod, pole, side, level }) => {
    const session = await frigate(lod);
    const crown = (sign: number) => (sign > 0 ? "fins.upper.crown" : "fins.lower.crown");
    const cast = (y: number, z: number) => session.pick([side * 325, y, z], [-side, 0, 0]);
    expect(cast(pole * 105, -199)?.part).toBe(crown(pole));
    const throat = cast(pole * level, -199);
    if (!throat) throw Error("Missing neck");
    expect(throat.part).toMatch(/^fins\.(upper|lower)(\.rib0)?$/u);
    const first = session.impact(throat, 0.88, 1.25);
    const released = first.detached?.find((g) => hasStock(g.meshes, crown(pole)));
    if (!released) throw Error("No mobile end plate");
    expect(released.velocity[1] * pole).toBeGreaterThan(0);
    expect(hasStock(session.meshes, crown(pole))).toBe(false);
    expect(cast(pole * 105, -199)).toBeUndefined();
    expect(cast(-pole * 105, -199)?.part).toBe(crown(-pole));
    if (lod === "near") follow(released, pole, session.scale);
    const second = cast(pole * 37, -241);
    if (!second) throw Error("Missing surviving aft collar");
    expect(session.impact(second, 0.88, 1.25).removed).toBeGreaterThan(0);
    expect(hasStock(session.meshes, crown(pole))).toBe(false);
    expect(hasStock(session.meshes, crown(-pole))).toBe(true);
  },
  20000,
);

it("Munificent: a local surface chip does not detach a still-supported crown", async () => {
  const session = await frigate("near");
  const face = session.pick([325, -58, -199], [-1, 0, 0]);
  if (!face) throw Error("Missing ventral fin");
  const cut = session.impact(face, 0.17, 0.31);
  expect(cut.removed).toBeGreaterThan(0);
  expect(cut.detached?.some((g) => hasStock(g.meshes, "fins.lower.crown")) ?? false).toBe(false);
  expect(session.pick([325, -105, -199], [-1, 0, 0])?.part).toBe("fins.lower.crown");
}, 20000);
