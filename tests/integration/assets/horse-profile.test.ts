import { animalsManifest, families } from "@scenurgy/animals-pack";
import gallery from "@scenurgy/animals-pack/gallery";
import type { GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import { expect, test } from "vitest";

// Inspect the actual transferred skin. A picture or coincident bind boxes
// would miss a gap that appears only once the mouth starts to open.
function surface(model: GalleryModel, id: string) {
  for (const mesh of model.meshes) {
    const span = mesh.surfaces?.find((item) => item.part === id);
    if (span)
      return {
        mesh,
        indices: mesh.indices.subarray(span.firstIndex, span.firstIndex + span.indexCount),
      };
  }
  throw Error("Missing visible part " + id);
}

function morph(mesh: GalleryMesh, jawOpen: number, tongueOut: number) {
  const target = mesh.positions.slice();
  const weights: Record<string, number> = { jawOpen, tongueOut };
  for (const { vertices, deltas, channel, modulator } of mesh.skin?.morphs ?? []) {
    const f = (weights[channel] ?? 0) * (modulator === undefined ? 1 : (weights[modulator] ?? 0));
    if (!f) continue;
    let j = 0;
    for (const index of vertices)
      for (let i = 0; i < 3; i++) {
        const k = 3 * index + i;
        target[k] = (target[k] ?? NaN) + f * (deltas[j++] ?? NaN);
      }
  }
  return target;
}

// A watertight oriented skin has zero net incidence at every geometric
// edge. Across a material boundary the two draws have distinct indices,
// so key by the actual uploaded positions, never by index or part name.
function leaks(model: GalleryModel, jawOpen: number) {
  const edges = new Map<string, number>();
  for (const name of ["head", "mandible", "palate", "lip"]) {
    const { mesh, indices } = surface(model, name);
    const xyz = morph(mesh, jawOpen, 0);
    const address = new Map<number, string>();
    const vertex = (offset: number) => {
      const i = indices[offset];
      if (i === undefined) throw Error("Missing corner");
      let key = address.get(i);
      if (key === undefined) {
        key = xyz.subarray(i * 3, i * 3 + 3).join(",");
        address.set(i, key);
      }
      return key;
    };
    for (let tri = 0; tri < indices.length; tri += 3) {
      for (let i = 0; i < 3; i++) {
        const a = vertex(tri + i),
          b = vertex(tri + ((i + 1) % 3));
        const key = a < b ? a + "/" + b : b + "/" + a;
        edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1));
      }
    }
  }
  return [...edges.values()].filter((balance) => balance !== 0).length;
}

// Read all active joints used by a surface, not just the first weight.
function palette(model: GalleryModel, id: string) {
  const { mesh, indices } = surface(model, id),
    skin = mesh.skin;
  if (!skin || !model.rig) throw Error("Missing rig");
  const active = new Set<string>();
  for (const vertex of new Set(indices))
    for (let w = 0; w < 4; w++) {
      const i = 4 * vertex + w;
      if ((skin.weights[i] ?? 0) > 0) {
        const joint = model.rig.joints[skin.indices[i] ?? -1];
        if (!joint) throw Error("Invalid skin index");
        active.add(joint.id);
      }
    }
  return [...active].sort();
}

function horseCard() {
  const card = gallery.find((c) => c.id === "horse");
  if (!card || !card.presets[0]) throw Error("No Gallery horse");
  return { card, values: card.presets[0].values };
}
for (const lod of ["near", "mid", "far"]) {
  test("horse skin remains joined from closed to fully open: " + lod, async () => {
    const { card, values } = horseCard();
    for (const parameters of [
      values,
      {
        ...values,
        height: 0.91,
        headSize: 1.17,
        bridge: 0.86,
        neckReach: 0.27,
        bridle: true,
        eyeSize: 1.35,
        mane: 0.89,
      },
    ]) {
      const model = await card.build({ ...parameters, lod });
      const upper = surface(model, "head"),
        lower = surface(model, "mandible");
      // Both cheeks must actually be stitched, not independent overlapping
      // solids that happen to pass an incidence check on their own.
      expect(upper.mesh === lower.mesh).toBe(true);
      const top = new Set(upper.indices),
        shared = [...new Set(lower.indices)].filter((i) => top.has(i));
      for (const side of [-1, 1])
        expect(
          shared.filter((i) => side * (lower.mesh.positions[3 * i] ?? 0) > 0).length,
        ).toBeGreaterThanOrEqual(8);
      for (const name of ["head", "mandible", "palate", "lip", "upperLip", "lowerLip", "tongue1"]) {
        expect(palette(model, name), name).toEqual(["head"]);
      }
      expect(palette(model, "barrel")).toEqual(["chest", "pelvis", "root"]);
      for (const jaw of [0, 0.43, 1]) expect(leaks(model, jaw), "opening " + String(jaw)).toBe(0);
      const open = morph(lower.mesh, 1, 0),
        rest = lower.mesh.positions;
      let movement = 0;
      for (const i of lower.indices)
        movement = Math.max(movement, (rest[3 * i + 1] ?? NaN) - (open[3 * i + 1] ?? NaN));
      // A movable chin, not a frozen model or a canine-width yawn.
      expect(movement).toBeGreaterThan(0.019 * Number(parameters.height));
      expect(movement).toBeLessThan(0.076 * Number(parameters.height));
      const tongue = surface(model, "tongue1");
      expect(morph(tongue.mesh, 0, 1)).toEqual(tongue.mesh.positions);
      const inside = morph(tongue.mesh, 1, 0),
        extended = morph(tongue.mesh, 1, 1);
      expect(
        tongue.indices.some(
          (i) => (extended[3 * i + 2] ?? NaN) - (inside[3 * i + 2] ?? NaN) > 0.03,
        ),
      ).toBe(true);
    }
  });
}

test("the current World registration retains the original bind topology", async () => {
  const { values } = horseCard();
  const card = families.map((f) => f.card(animalsManifest)).find((f) => f.id === "horse");
  if (!card) throw Error("No installed operation");
  const model = await card.build(values);
  expect(palette(model, "barrel")).toEqual(["root"]);
  expect(model.rig?.joints.map((j) => j.id)).not.toContain("chest");
  expect(model.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0)).toBe(20132);
});
