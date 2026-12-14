import { horse, animalsManifest, proceduralHorseInspection } from "@scenurgy/animals-pack";
import { ImportedHorseBuilder } from "@scenurgy/animals-pack/imported-horse";
import gallery from "@scenurgy/animals-pack/gallery";
import { animalMotions } from "@scenurgy/animations-pack/animals";
import { test, expect } from "vitest";
import { leaks, morph, palette, surface } from "./horse-surface";

async function animal(id: string, lod: string) {
  const card = gallery.find((c) => c.id === id);
  if (!card?.presets[0]) throw Error("Unregistered " + id);
  return card.build({ ...card.presets[0].values, lod });
}
const legs = ["leftFore", "rightFore", "leftHind", "rightHind"];
const body = [
  "barrel",
  "neck",
  "head",
  "muzzle",
  "mandible",
  "leftEar",
  "rightEar",
  "tail",
  "mane",
  ...legs.flatMap((id) => [".upper", ".lower", ".ankle", "Foot"].map((part) => id + part)),
];

test("Fitted Horse shares the procedural horse skeleton and quadruped controls", async () => {
  const before = proceduralHorseInspection.card(animalsManifest);
  const card = gallery.find((c) => c.id === "horse");
  expect(card?.fields).toEqual(before.fields);
  expect(card?.presets).toEqual(before.presets);
  expect(gallery.some((c) => c.id === "imported-horse")).toBe(false);
  const existing = (await before.build({ ...before.presets[0]?.values, lod: "mid" })).rig;
  const imported = (await animal("horse", "mid")).rig;
  if (!existing || !imported) throw Error("Horse lost its rig");
  expect(imported.joints.map(({ id, parent }) => ({ id, parent }))).toEqual(
    existing.joints.map(({ id, parent }) => ({ id, parent })),
  );
  expect(imported.channels).toEqual(existing.channels);
  expect(imported.clips.map((c) => c.id)).toEqual(existing.clips.map((c) => c.id));
  const solver = animalMotions.find((m) => m.supportsRig(existing));
  expect(solver?.supportsRig(imported)).toBe(true);
  const walk = solver?.presets.find((p) => p.id === "walk");
  if (!solver || !walk) throw Error("Missing quadruped walk");
  const score = solver.compile(imported, walk.request);
  for (let n = 0; n < 36; n++) {
    const pose = score.sample((walk.request.duration * n) / 36);
    expect(pose.support.length).toBeGreaterThanOrEqual(1);
    expect(pose.diagnostics).toEqual([]);
  }
});
for (const lod of ["near", "mid", "far"]) {
  test(
    "Fitted Horse keeps one connected shoulder/hip skin and closed moving lips: " + lod,
    async () => {
      const m = await animal("horse", lod);
      const { mesh } = surface(m, "barrel");
      const count = m.meshes.reduce((n, r) => n + r.indices.length / 3, 0);
      expect(surface(m, "leftForeFoot").mesh.material).toBe("animals:finish.horn");
      expect(surface(m, "mane").mesh.material).toBe("animals:finish.plume");
      const skin = mesh.skin;
      if (!skin) throw Error("Missing weights");
      const faceParts = ["mandible", "muzzle", "palate", "gum", "tongue1", "leftEye", "rightEye"];
      for (const name of faceParts) expect(palette(m, name), name).toEqual(["head"]);
      // The low point of the barrel sits below the stifle. A single Y mask
      // sent this fold through foreleg IK and produced a triangular spike
      // while walking, despite the surface still being perfectly watertight.
      const owners = new Set<string>();
      for (const i of new Set(surface(m, "barrel").indices)) {
        const z = mesh.positions[3 * i + 2] ?? Infinity;
        if (Math.abs(z + 0.18) > 0.214 || (mesh.positions[3 * i + 1] ?? Infinity) > 0.91) continue;
        for (let k = i * 4; k < i * 4 + 4; k++) {
          if ((skin.weights[k] ?? 0) > 0)
            owners.add(m.rig?.joints[skin.indices[k] ?? -1]?.id ?? "missing");
        }
      }
      expect([...owners]).toEqual(["root"]);
      if (lod === "near") {
        expect(mesh.flow?.length).toBe((mesh.positions.length / 3) * 2);
        expect(mesh.flow?.every(Number.isFinite)).toBe(true);
        expect(palette(m, "leftUpperIncisor3")).toEqual(["head"]);
      }
      for (const id of legs) {
        const upper = surface(m, id + ".upper");
        expect(upper.mesh === mesh).toBe(true);
        const torso = new Set(surface(m, "barrel").indices);
        expect(
          upper.indices.some((i) => torso.has(i)),
          id,
        ).toBe(true);
        expect(palette(m, id + "Foot")).toContain(id + "Foot");
        expect(palette(m, id + ".ankle").some((b) => b.startsWith("tail"))).toBe(false);
      }
      for (const f of [0, 0.43, 1])
        expect(leaks(m, f, [...body, "gum", "palate"]), "open " + String(f)).toBe(0);
      const opened = morph(mesh, 1, 0);
      const chin = surface(m, "mandible");
      expect(
        Math.max(
          ...Array.from(
            chin.indices,
            (i) => (mesh.positions[i * 3 + 1] ?? 0) - (opened[i * 3 + 1] ?? 0),
          ),
        ),
      ).toBeGreaterThan(0.05);
      const mouth = surface(m, "tongue1").mesh;
      expect(morph(mouth, 0, 1)).toEqual(mouth.positions);
      expect(morph(mouth, 1, 1)).not.toEqual(morph(mouth, 1, 0));
      expect(count).toBeLessThan(lod === "near" ? 50000 : lod === "mid" ? 26000 : 12500);
    },
  );
}

test("Imported proportions and tack keep their own limb contacts and palettes", async () => {
  const card = gallery.find((c) => c.id === "horse");
  if (!card?.presets[0]) throw Error("Missing imported horse");
  for (const shape of [
    {
      height: 2.1,
      barrel: 0,
      chest: 0,
      length: 1.24,
      eyeSize: 0.65,
      eyeSpacing: 1.1,
      mane: 1,
      tailBrush: 1,
      neckReach: 1,
      headSize: 1.19,
    },
    {
      height: 0.72,
      headSize: 0.81,
      neckReach: 0,
      chest: 1,
      barrel: 1,
      length: 0.78,
      eyeSize: 1.38,
      eyeSpacing: 0.88,
      mane: 0,
      tailBrush: 0,
    },
  ]) {
    const m = await card.build({
      ...card.presets[0].values,
      ...shape,
      bridle: true,
      saddle: true,
      blanket: true,
      lod: "mid",
    });
    expect(palette(m, "saddle")).toEqual(["root"]);
    expect(palette(m, "noseband")).toEqual(["head"]);
    expect(palette(m, "rightStirrup")).toEqual(["root"]);
    expect(palette(m, "cloth")).toEqual(["root"]);
    expect(leaks(m, 0.89, [...body, "gum", "palate"])).toBe(0);
    if (!m.rig) throw Error("Missing rig");
    const rig = m.rig;
    const motion = animalMotions.find((a) => a.supportsRig(rig));
    const walk = motion?.presets.find((c) => c.id === "walk");
    if (!motion || !walk) throw Error("Missing walk");
    const clip = motion.compile(rig, walk.request);
    for (let i = 0; i < 8; i++)
      expect(clip.sample((i * walk.request.duration) / 8).diagnostics).toEqual([]);
  }
});

test("every original Horse control still changes the fitted skin or its visible equipment", async () => {
  const card = gallery.find((c) => c.id === "horse");
  const riding = card?.presets.find((p) => p.name === "Trail mount");
  if (!card || !riding) throw Error("Missing fitted Trail mount");
  const input = { ...riding.values, lod: "mid" };
  const reference = await card.build(input);
  // Compare real packed streams; an accepted key or a different recipe
  // digest alone would miss controls retained as silent no-ops.
  for (const field of card.fields) {
    if (field.key === "lod") continue;
    const other =
      field.kind === "range"
        ? field.max
        : field.kind === "toggle"
          ? false
          : field.kind === "select"
            ? field.options.find((o) => o.value === "pinto")?.value
            : undefined;
    if (other === undefined) throw Error("Missing alternate for " + field.key);
    const sample = await card.build({ ...input, [field.key]: other });
    const changed =
      reference.meshes.length !== sample.meshes.length ||
      reference.meshes.some((before, i) => {
        const after = sample.meshes[i];
        return (
          !after ||
          before.positions.length !== after.positions.length ||
          before.positions.some((v, j) => v !== after.positions[j]) ||
          before.colors?.some((v, j) => v !== after.colors?.[j])
        );
      });
    expect(changed, field.key).toBe(true);
  }
}, 20000);

test("saddle owns the mount; blanket and bridle are independent of the feet and the seat", () => {
  const builder = new ImportedHorseBuilder("inspection");
  const shape = { height: 0.94, length: 1.16, barrel: 0.94, pastern: 0.12, headSize: 1.18 };
  const body = builder.anatomy(horse.parse(shape)).model;
  const riding = builder.anatomy(horse.parse({ ...shape, saddle: true })).model;
  const cloth = builder.anatomy(horse.parse({ ...shape, bridle: true, blanket: true })).model;
  const full = builder.anatomy(
    horse.parse({ ...shape, bridle: true, blanket: true, saddle: true }),
  ).model;
  expect(body.mounts.size).toBe(0);
  expect(cloth.mounts.size).toBe(0);
  expect(riding.mounts.has("saddle")).toBe(true);
  expect(full.mounts).toEqual(riding.mounts);
  expect(full.soles).toEqual(body.soles);
  expect(full.soles.size).toBe(4);
  for (const point of full.soles.values()) expect(point[1]).toBeCloseTo(0, 6);
  const anchor = full.mounts.get("saddle");
  expect(anchor?.[1]).toBeGreaterThan(shape.height);
  expect(anchor?.[2]).toBeLessThan(0);
});
