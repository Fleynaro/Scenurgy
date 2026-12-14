// Standalone audit, deliberately outside the *.test.ts CI glob. Process and
// release each real preset/LOD in order rather than retaining 801 models.
import assert from "node:assert/strict";
import { createGalleryDamageSession, type GalleryDamageSession } from "@scenurgy/asset-runtime";
import { checkedGalleryValues, type GalleryMesh, type GalleryModel } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import cards from "@scenurgy/star-wars-pack/gallery";

const expectedNear = new Set([
  "theed-palace/Theed · Royal Palace",
  "theed-palace/Upper procession",
  "theed-palace/Evening audience",
  "jedi-temple-assembly/Jedi Temple",
  "jedi-temple-assembly/Evening audience",
  "jedi-temple-assembly/Study wings",
  "invisible-hand-ship-layout/Bridge to observation tower",
  "invisible-hand-ship-layout/Long ascent",
  "invisible-hand-ship-layout/Intact inspection",
]);

function position(mesh: GalleryMesh, offset: number): Vec3 {
  const index = mesh.indices[offset];
  assert(index !== undefined);
  const at = index * 3;
  const x = mesh.positions[at],
    y = mesh.positions[at + 1],
    z = mesh.positions[at + 2];
  assert(x !== undefined && y !== undefined && z !== undefined);
  return [x, y, z];
}

// Construct a short ray across the centre of a substantial triangle.
// This measures the actual picker, not a synthetic hit with the desired ID.
// Authored decoration can obscure a candidate; pick the next one in that case.
function sample(mesh: GalleryMesh, first: number) {
  const a = position(mesh, first),
    b = position(mesh, first + 1),
    c = position(mesh, first + 2);
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2],
    u = c[0] - a[0],
    v = c[1] - a[1],
    w = c[2] - a[2];
  const nx = y * w - z * v,
    ny = z * u - x * w,
    nz = x * v - y * u;
  const norm = Math.hypot(nx, ny, nz);
  if (norm < 0.03) return;
  const direction: Vec3 = [nx / norm, ny / norm, nz / norm];
  const coordinate = (j: 0 | 1 | 2) => (a[j] + b[j] + c[j]) / 3 - 0.02 * direction[j];
  const eye: Vec3 = [coordinate(0), coordinate(1), coordinate(2)];
  return { eye, direction };
}

function exercise(
  model: GalleryModel,
  session: GalleryDamageSession,
  backed: Set<string>,
  id: string,
) {
  for (const mesh of model.meshes) {
    if (mesh.background) continue;
    const ranges = mesh.surfaces ?? [
      { part: mesh.part, firstIndex: 0, indexCount: mesh.indices.length },
    ];
    for (const range of ranges) {
      if (!backed.has(range.part) || !range.indexCount) continue;
      const ray = sample(mesh, range.firstIndex);
      if (!ray) continue;
      const hit = session.pick(ray.eye, ray.direction, 0.03);
      if (hit?.part !== range.part) continue;
      const change = session.impact(hit, 1, 0.65);
      assert(change.removed > 0, id + " did not edit " + range.part);
      assert(session.pick(ray.eye, ray.direction, 0.3), id + " lost backing on " + range.part);
      return;
    }
  }
  assert.fail(id + " has no pickable backed sample");
}

const accepted = new Set<string>(),
  edits = new Set<string>(),
  windowed = new Set<string>();
let defaults = 0,
  total = 0;
for (const card of cards.filter((c) => c.category === "Levels")) {
  const field = card.fields.find((f) => f.key === "lod");
  assert(
    field?.kind === "select" ||
      (field?.kind === "range" && field.min === 0 && field.max === 2 && field.step === 1),
    card.id,
  );
  const details = field.kind === "select" ? field.options.map((o) => o.value) : [0, 1, 2];
  for (const preset of card.presets) {
    const id = card.id + "/" + preset.name;
    for (const lod of details) {
      total++;
      const input = checkedGalleryValues(card, { ...preset.values, destructible: true, lod });
      const model = await card.build(input);
      const primary = preset.values.lod === lod;
      const key = id + "/" + String(lod);
      assert(model.fracture?.body === "anchored", key);
      const backed = new Set(
        model.fracture.components.filter((p) => p.recessDepth).map((p) => p.part),
      );
      assert(backed.size > 0, key);
      const session = createGalleryDamageSession(model);
      assert.equal(session.scale, 9, key);
      // Probe every previously oversized projection, not just a card's
      // default. Copying secondary geometry or faking admission is not an edit.
      if (lod === 0 && expectedNear.has(id)) {
        const faces = model.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0);
        assert(faces > 300000 && !primary, key);
        exercise(model, session, backed, key);
        const altered = session.meshes.filter((m, index) => m !== model.meshes[index]);
        const changedFaces = altered.reduce((sum, m) => sum + m.indices.length / 3, 0);
        assert(changedFaces < faces && altered.length < model.meshes.length, key);
        console.log(
          "Near window:",
          id,
          faces,
          "triangles;",
          altered.length,
          "replacements;",
          changedFaces,
          "updated triangles",
        );
        windowed.add(id);
      }
      accepted.add(key);
      if (!primary) continue;
      defaults++;
      if (card.presets[0] === preset) {
        exercise(model, session, backed, key);
        edits.add(card.id);
      }
    }
  }
}
assert.deepEqual(windowed, expectedNear);
for (const id of windowed) {
  assert(accepted.has(id + "/1") && accepted.has(id + "/2"), "Missing fallback: " + id);
}
const report = {
  total,
  admitted: accepted.size,
  editedNearWindows: windowed.size,
  defaults,
  editedCards: edits.size,
};
console.log(report);
assert.deepEqual(report, {
  total: 801,
  admitted: 801,
  editedNearWindows: 9,
  defaults: 267,
  editedCards: 94,
});
