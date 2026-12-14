import { expect, it } from "vitest";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import { checkedGalleryValues, type GalleryMesh, type GalleryValues } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/star-wars-pack/gallery";
import { settledDrift } from "./detached-drift";

async function inspect(settings: GalleryValues) {
  const card = cards.find((item) => item.id === "lucrehulk");
  const preset = card?.presets[0];
  if (!card || !preset) throw Error("Missing Lucrehulk card");
  return createGalleryDamageSession(
    await card.build(
      checkedGalleryValues(card, { ...preset.values, destructible: true, ...settings }),
    ),
  );
}

// The centre ray alone cannot reveal leftover optical trim. Compare every
// live named surface of the original Core Ship with the released group,
// including the optional legs, raised service panels and thin windows.
function core(meshes: readonly GalleryMesh[]) {
  const owners = new Map<string, number>();
  for (const m of meshes) {
    for (const { part, indexCount } of m.surfaces ?? [
      { part: m.part, indexCount: m.indices.length },
    ])
      if (indexCount && (part === "core" || part.startsWith("core.")))
        owners.set(part, (owners.get(part) ?? 0) + indexCount);
  }
  return owners;
}

it.each([
  { lod: "near", gear: 0, legs: 8, side: 1 },
  { lod: "near", gear: 1, legs: 12, side: 1 },
  { lod: "mid", gear: 0.64, legs: 10, side: -1 },
  { lod: "far", gear: 0, legs: 8, side: 1 },
])(
  "Lucrehulk $lod, gear $gear: the complete Core Ship travels together after losing the docking arm",
  async ({ lod, gear, legs, side }) => {
    const session = await inspect({ lod, gear, legs, corePaint: 98 });
    const stockCount = session.meshes.length;
    const source = core(session.meshes);
    expect(source.has("core.bridge0.viewport")).toBe(true);
    expect(source.has("core.flash7")).toBe(true);
    if (gear) expect(source.has("core.leg" + String(legs - 1) + ".shoe")).toBe(true);
    const cleanSeparation = lod === "near" && !gear;
    const station = () =>
      session.pick([0, side * 550, cleanSeparation ? -237 : -222], [0, -side, 0]);
    const through = () => session.pick([42, 550, 0], [0, -1, 0]);
    expect(through()?.part).toMatch(/^core/u);
    if (lod === "far") {
      const contact = station();
      if (!contact) throw Error("No solid arm");
      expect(session.impact(contact, 0.16, 0.31).removed).toBeGreaterThan(0);
      expect(core(session.meshes)).toEqual(source);
    }
    const cut = station();
    if (!cut) throw Error("Missing joining tube");
    expect(cut.part).toMatch(/^arm/u);
    const edit = cleanSeparation
      ? session.impact(cut, 0.94, 1.23)
      : session.impact(cut, 0.88, 1.25);
    const moving = edit.detached?.find((group) => core(group.meshes).has("core"));
    if (!moving) throw Error("Sphere is still docked after losing the collar");
    expect(moving.velocity[2]).toBeGreaterThan(0);
    // A swung-open flap may overlap the outer edge of the cut and gain
    // new rim triangles. Every owner must travel, and every unaffected
    // stream must keep its exact face count (not just one token triangle).
    const carried = core(moving.meshes.filter((_, i) => moving.sources[i] !== stockCount));
    const lining = core(moving.meshes.filter((_, i) => moving.sources[i] === stockCount));
    expect(new Set(carried.keys())).toEqual(new Set(source.keys()));
    const affected =
      gear === 1 ? ["core.leg11.flap"] : gear ? ["core.leg0.flap", "core.leg9.flap"] : [];
    expect([...lining.keys()].sort()).toEqual(affected);
    for (const [name, count] of source) {
      if (!lining.has(name)) expect(carried.get(name), name).toBe(count);
      else expect(carried.get(name), name).toBeGreaterThan(count);
    }
    if (cleanSeparation) settledDrift(moving, 2, session.scale);
    expect(core(session.meshes).size).toBe(0);
    // A curved, still-supported tongue of the sleeve can overlap the
    // original cast. Inspect the actual gap just ahead of this tongue.
    expect(session.pick([0, 550, -198], [0, -1, 0])).toBeUndefined();
    expect(through()).toBeUndefined();
    expect(session.pick([419, 550, 0], [0, -1, 0])).toBeDefined();
  },
  20000,
);

it.each([
  { release: 0.01, z: -222 },
  { release: 1, z: -276 },
])(
  "Lucrehulk release $release: an already free Core Ship is not welded to the arm",
  async ({ release, z }) => {
    const session = await inspect({ release, lod: "far" });
    const source = core(session.meshes);
    expect(source.has("core")).toBe(true);
    const cut = session.pick([0, 550, z], [0, -1, 0]);
    if (!cut) throw Error("Missing partially retracted arm");
    const edit = session.impact(cut, 0.88, 1.25);
    expect(edit.removed).toBeGreaterThan(0);
    expect(edit.detached?.some((group) => core(group.meshes).size) ?? false).toBe(false);
    expect(core(session.meshes)).toEqual(source);
  },
);
