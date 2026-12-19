import { describe, expect, it } from "vitest";
import { composeOutfit } from "@scenurgy/asset-runtime";
import { buildEquipmentBody } from "@scenurgy/characters-deprecated-pack/equipment";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import fleet, { outfits } from "@scenurgy/star-wars-pack/wearables";

const prefix = "star-wars.classic.";
const armor = outfits.find((set) => set.name === "Classic stormtrooper");
if (!armor) throw Error("Missing Classic preset");
const pins = armor.providers.map((provider) => ({ provider }));
const helmet = prefix + "helmet";
const without = pins.filter((item) => item.provider !== helmet);

/** @param model - Real composed wearer. @returns Per-triangle semantic owners
 * taken from emitted surfaces, not inferred from the preset's selected IDs. */
function parts(model: GalleryModel) {
  return new Set(model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]));
}

describe("classic stormtrooper costume", () => {
  it("keeps existing polar and flight deck recipes separate", () => {
    expect(outfits[0]?.providers).toHaveLength(9);
    expect(outfits[1]?.providers).toHaveLength(4);
    for (const set of outfits.slice(0, 2))
      expect(set.providers.every((id) => id.startsWith("star-wars.patrol."))).toBe(true);
    expect(pins.map((p) => p.provider)).toEqual(
      [
        "undersuit",
        "helmet",
        "cuirass",
        "pauldrons",
        "gauntlets",
        "greaves",
        "belt",
        "gloves",
        "boots",
      ].map((s) => prefix + s),
    );
  });

  it("restores only the head on removal, keeping actual plated owners, dimensions and palette", async () => {
    let prior = Infinity;
    for (const lod of ["near", "mid", "far"] as const) {
      const b = await buildEquipmentBody("human", { lod });
      const full = composeOutfit(b, fleet, pins);
      const open = composeOutfit(b, fleet, without);
      const fitted = parts(full),
        exposed = parts(open);
      const visibleHead = ["head", "ears", "hair", "beard"].flatMap((r) => b.regions[r] ?? []);
      expect(visibleHead.length).toBeGreaterThan(0);
      for (const id of visibleHead) {
        expect(fitted.has(id), id).toBe(false);
        expect(exposed.has(id), id).toBe(true);
      }
      for (const name of [
        "dome",
        "mask",
        "brow",
        "left.lens",
        "right.lens",
        "vocoder",
        "left.port",
        "right.port",
      ]) {
        expect(fitted.has(helmet + "/" + name), name).toBe(true);
        expect(exposed.has(helmet + "/" + name), name).toBe(false);
      }
      for (const id of [
        "cuirass/carapace",
        "cuirass/abdomen.band.0",
        "belt/tile.0",
        "pauldrons/leftUpperArm.plate",
        "gauntlets/rightForearm.plate",
        "gloves/right.gauntlet",
        "greaves/left.knee",
        "greaves/right.knee.tile.0",
        "boots/leftFoot.shoe",
      ]) {
        expect(fitted.has(prefix + id), id).toBe(true);
        expect(exposed.has(prefix + id), id).toBe(true);
      }
      expect(open.rig).toBe(full.rig);
      const outfit = full.meshes.filter((m) => m.part.startsWith(prefix));
      const tris = outfit.reduce((n, m) => n + m.indices.length / 3, 0);
      expect(tris).toBeLessThan(prior);
      prior = tris;
      for (const m of outfit) {
        if (m.part.startsWith(helmet + "/")) continue;
        const other = open.meshes.find((x) => x.part === m.part);
        expect(other?.color).toEqual(m.color);
        expect(other?.positions.length).toBe(m.positions.length);
        expect(
          other?.positions.every((v, i) => v === m.positions[i]),
          m.part,
        ).toBe(true);
        expect(
          other?.indices.every((v, i) => v === m.indices[i]),
          m.part,
        ).toBe(true);
      }
    }
  });

  it("allows independent visor tuning, and leaves an unsupported crown intact when open", async () => {
    const body = await buildEquipmentBody("human", {
      height: 1.52,
      fat: 0.8,
      muscle: 0.72,
      lod: "near",
    });
    const model = composeOutfit(body, fleet, [
      ...without,
      { provider: helmet, values: { visor: 0x445566, slots: 12, teeth: 6, lensTilt: 16 } },
    ]);
    const ids = parts(model);
    expect(ids.has(helmet + "/left.tooth.5")).toBe(true);
    expect(ids.has(helmet + "/right.vent.11")).toBe(true);
    const lens = model.meshes.find((m) =>
      m.surfaces?.some((s) => s.part === helmet + "/left.lens"),
    );
    expect(lens?.color).toEqual([68 / 255, 85 / 255, 102 / 255]);
    const drake = await buildEquipmentBody("species", { drake: 1, lod: "near" });
    expect(() => composeOutfit(drake, fleet, pins)).toThrow(/crown/iu);
    const actual = parts(composeOutfit(drake, fleet, without));
    expect(drake.regions.crown?.every((id) => actual.has(id))).toBe(true);
  });
});
