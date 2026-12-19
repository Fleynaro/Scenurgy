import { expect, it } from "vitest";
import { checkedGalleryValues, type GalleryBuilder } from "@scenurgy/asset-sdk";
import catalog from "@scenurgy/star-wars-pack/gallery";

const cards: readonly GalleryBuilder[] = catalog;

function installed(id: string) {
  const matches = cards.filter((c) => c.id === id);
  const card = matches[0];
  if (!card || matches.length !== 1) throw Error("Missing or duplicate model: " + id);
  const preset = card.presets[0];
  if (!preset) throw Error("Missing inspection recipe: " + id);
  return { card, values: preset.values };
}

it("retains a single Venator card and the original exterior-only settings migration", async () => {
  const { card, values } = installed("venator");
  expect(card.previousSettings?.[0]?.additions.includeInteriors).toBe(false);
  const project = (includeInteriors: boolean, lod: string) =>
    card.build(checkedGalleryValues(card, { ...values, includeInteriors, lod }));
  const plain = await project(false, "mid"),
    close = await project(true, "mid"),
    distant = await project(true, "far");
  expect([plain, close, distant].map((m) => m.facts?.["Mounted rooms"])).toEqual([1, 3, 1]);
  for (const m of [plain, close, distant]) expect(m.stage?.profile).toBe("orbit");
}, 25000);

// Exercise actual public objects, not the hint factory in isolation. The
// shared policy must hold after model admission, assembled-room placement,
// and in the presence of different generations of the surrounding catalog.
for (const [prefix, count] of [
  ["jedi-temple-", 22],
  ["death-star-", 13],
  ["venator-", 11],
] as const) {
  it(
    "keeps a finite stage on every " +
      prefix +
      " interior, fitting or landmark, independently of LOD",
    async () => {
      const group = cards.filter(
        (c) => c.id.startsWith(prefix) || (prefix === "jedi-temple-" && c.id === "jedi-archives"),
      );
      // The city landmark and room kits share a naming prefix, not a camera.
      // Adding the exterior must never compensate for a missing indoor card.
      const landmarks = group.filter((item) => item.category === "City / Landmarks");
      expect(group.length - landmarks.length).toBeGreaterThanOrEqual(count);
      if (prefix === "jedi-temple-")
        expect(landmarks.map(({ id }) => id)).toContain("jedi-temple-exterior");
      for (const item of group) {
        const { card, values } = installed(item.id);
        const patch = Object.hasOwn(values, "cutaway") ? { cutaway: false } : {};
        const intact = await card.build(
          checkedGalleryValues(card, { ...values, ...patch, lod: 1 }),
        );
        const stage = intact.stage;
        if (!stage || !stage.camera) throw Error("An intact study needs a view: " + card.id);
        if (landmarks.includes(item)) {
          expect(stage).toMatchObject({ profile: "landscape", floor: "none", sky: "day" });
          expect(stage.lights).toHaveLength(2);
        } else expect(["deck", "interior"]).toContain(stage.profile);
        expect(stage.camera.every(Number.isFinite)).toBe(true);
        const [x, y, z, a, b, c, fov] = stage.camera;
        expect(Math.hypot(a - x, b - y, c - z)).toBeGreaterThan(0.015);
        expect(fov).toBeGreaterThan(0.01);
        expect(fov).toBeLessThan(Math.PI);
        expect(stage.lights?.length).toBeLessThanOrEqual(2);
        for (const source of stage.lights ?? []) {
          expect(
            [...source.at, source.color, source.intensity, source.range].every(Number.isFinite),
          ).toBe(true);
          expect(source.range).toBeGreaterThan(0);
          expect(source.intensity).toBeGreaterThan(0);
        }
        // No functions, handles, typed scene resources or provider instances.
        expect(JSON.parse(JSON.stringify(stage))).toEqual(stage);
        const far = await card.build(checkedGalleryValues(card, { ...values, ...patch, lod: 2 }));
        expect(far.stage).toEqual(stage);
        if (Object.hasOwn(values, "cutaway")) {
          const peeled = await card.build(
            checkedGalleryValues(card, { ...values, cutaway: true, lod: 2 }),
          );
          expect(peeled.stage?.camera).toBeUndefined();
        }
      }
    },
    60000,
  );
}
