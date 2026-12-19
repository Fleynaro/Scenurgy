import { describe, expect, it } from "vitest";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import characters from "@scenurgy/characters-pack/gallery";
import archivedCharacters from "@scenurgy/characters-deprecated-pack/gallery";
import { defaults } from "@scenurgy/characters-deprecated-pack/parameters";
import { checkedValues, discover, readSettings } from "../../apps/client/gallery/catalog";

// Keep this 1.0 file independent of both installed and retained schemas.
// Inactive colours, an off-default LOD and old build defaults must survive.
const earlier = {
  version: 1,
  // This remains an alias for the old procedural editor; the live Human
  // key intentionally points to a different character and schema.
  builder: "characters/human-procedural",
  values: {
    lod: "mid",
    height: 1.76,
    femininity: 0.24,
    fat: 0.27,
    muscle: 0.46,
    headSize: 0.5,
    skinColor: 0x010203,
    shoulderWidth: 0.5,
    chestSize: 0.5,
    waistWidth: 0.5,
    hipWidth: 0.5,
    armLength: 0.5,
    armSize: 0.5,
    handSize: 0.5,
    legLength: 0.5,
    thighSize: 0.5,
    calfSize: 0.5,
    footSize: 0.5,
    top: "jacket",
    bottom: "trousers",
    shoes: "boots",
    fit: 0.4,
    topColor: 4354161,
    bottomColor: 3489877,
    shoeColor: 3485491,
    trimColor: 14933714,
    faceWidth: 0.5,
    faceDepth: 0.5,
    jawWidth: 0.5,
    chinLength: 0.5,
    chinWidth: 0.5,
    chinProjection: 0.5,
    cheekbones: 0.5,
    cheeks: 0.5,
    earSize: 0.5,
    earAngle: 0.5,
    maturity: 0.32,
    eyeSize: 0.5,
    eyeSpacing: 0.5,
    eyeTilt: 0.5,
    eyeOpening: 0.5,
    irisSize: 0.5,
    browHeight: 0.5,
    browThickness: 0.5,
    noseWidth: 0.5,
    noseLength: 0.5,
    noseBridge: 0.5,
    noseTip: 0.5,
    mouthWidth: 0.5,
    mouthHeight: 0.5,
    lipVolume: 0.5,
    hair: "bald",
    hairLength: 0.5,
    hairVolume: 0.5,
    hairWave: 0.28,
    hairPart: 0.32,
    beard: "none",
    beardLength: 0.5,
    hairColor: 5058596,
    browColor: 4204577,
    eyeColor: 6653047,
    lipColor: 10766408,
  },
};

async function humanCard() {
  const { catalog } = await discover({
    "../characters/gallery.ts": () => Promise.resolve({ default: characters }),
    "../characters-deprecated/gallery.ts": () => Promise.resolve({ default: archivedCharacters }),
  });
  expect(catalog.warnings).toEqual([]);
  const item = catalog.items.find((card) => card.key === "characters-deprecated/human-procedural");
  const live = catalog.items.find((card) => card.key === "characters/human");
  if (!item || !live) throw Error("Expected both the live and archived human editors");
  expect(item.deprecated).toBe(true);
  expect(item.previousKeys).toContain(earlier.builder);
  expect(() => readSettings(live, earlier)).toThrow("Choose a settings file for this builder.");
  return structuredClone(item);
}

describe("additive gallery settings imports", () => {
  it("upgrades a complete 1.0 file on import only and leaves current files intact", async () => {
    const item = await humanCard();
    expect(() => checkedValues(item, earlier.values)).toThrow();
    const upgraded = readSettings(item, earlier);
    expect(upgraded).toEqual({ ...defaults, ...earlier.values });
    expect(checkedValues(item, upgraded)).toEqual(upgraded);
    const values = { ...upgraded, top: "suit", gloves: "full", gloveColor: 0x123456 };
    expect(readSettings(item, { ...earlier, values })).toEqual(values);
  });

  it("rejects partial files, mixed generations, invalid domains and foreign envelopes", async () => {
    const item = await humanCard();
    const old = earlier.values;
    const { lod, ...partial } = old;
    const { gloves, ...current } = defaults;
    for (const values of [
      null,
      [],
      partial,
      { ...partial, unknown: lod },
      { ...old, gloves },
      { ...current, lod },
      { ...old, top: "suit" },
      { ...old, hair: "quiff" },
      { ...old, height: 1.751 },
      { ...old, skinColor: -1 },
    ])
      expect(() => readSettings(item, { ...earlier, values })).toThrow();
    for (const patch of [{ version: 2 }, { builder: "other/human" }, { extra: true }])
      expect(() => readSettings(item, { ...earlier, ...patch })).toThrow();
  });

  it("requires explicit opt-in, rejects ambiguous or incomplete additions and checks both domains", async () => {
    const field = { key: "size", label: "Size", kind: "range", min: 0, max: 5, step: 1 } as const;
    const sample: GalleryBuilder = {
      id: "box",
      name: "Box",
      description: "Test",
      category: "Parts",
      tags: [],
      fields: [field, { key: "lid", label: "Lid", kind: "toggle" }],
      presets: [{ name: "Plain", description: "Test", values: { size: 2, lid: true } }],
      build() {
        throw Error("Discovery must not build geometry");
      },
    };
    const old = { fields: [{ ...field, max: 10 }], additions: { lid: false } };
    const { catalog } = await discover({
      "../parts/gallery.ts": () =>
        Promise.resolve({
          default: [
            sample,
            { ...sample, id: "case", previousSettings: [old], previousKeys: ["parts/legacy"] },
            { ...sample, id: "duplicate", previousSettings: [old, old] },
            { ...sample, id: "partial", previousSettings: [{ ...old, additions: {} }] },
            {
              ...sample,
              id: "overwrite",
              previousSettings: [{ ...old, additions: { ...old.additions, size: 1 } }],
            },
          ],
        }),
    });
    expect(catalog.warnings).toHaveLength(3);
    const [plain, compatible] = catalog.items;
    if (!plain || !compatible) throw Error("Missing sample cards");
    const file = { version: 1, builder: "parts/legacy", values: { size: 4 } };
    expect(() => readSettings(plain, { ...file, builder: plain.key })).toThrow();
    expect(readSettings(compatible, file)).toEqual({ size: 4, lid: false });
    expect(() => readSettings(compatible, { ...file, values: { size: 9 } })).toThrow();
  });
});
