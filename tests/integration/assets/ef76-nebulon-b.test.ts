import { describe, expect, it } from "vitest";
import { checkedGalleryValues, type GalleryModel, type GalleryMesh } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/star-wars-pack/gallery";
import { measure } from "../../../apps/client/gallery/catalog";

function frigate() {
  const stock = cards.filter((c) => c.id === "ef76-nebulon-b");
  const card = stock[0];
  if (stock.length !== 1 || !card) throw Error("Missing or ambiguous EF76 card");
  return card;
}
function section(model: GalleryModel, name: string) {
  const stock = model.meshes.find((draw) => draw.part === name);
  if (!stock) throw Error("Missing part " + name);
  return stock;
}

// A locked tip vertex and a perfectly matching bounding box cannot show
// when a whole strut has vanished. Check every position of the genuine
// oriented source triangles and the continuity of their vertical coverage.
function triangles(draw: GalleryMesh, count = draw.indices.length / 3) {
  return Array.from({ length: count }, (_, i) => {
    const points: number[] = [];
    for (let j = 0; j < 3; j++) {
      const k = draw.indices[i * 3 + j];
      if (k === undefined) throw Error("Missing corner");
      points.push(...draw.positions.subarray(3 * k, 3 * k + 3));
    }
    const y = points.filter((_, k) => k % 3 === 1);
    return { min: Math.min(...y), max: Math.max(...y), key: points.join(",") };
  });
}

describe("EF76 · registered Models exterior", () => {
  it.each([
    ["near", 63769, 38],
    ["mid", 25470, 36],
    ["far", 6484, 29],
  ] as const)(
    "%s preserves the spar, full-height envelope and optical feed",
    async (lod, expected, batches) => {
      const card = frigate();
      expect(card.presets.length).toBe(4);
      for (const preset of card.presets) {
        const values = checkedGalleryValues(card, { ...preset.values, lod });
        const result = await card.build(values);
        const stats = measure(result);
        expect(result.stage?.profile).toBe("orbit");
        expect(stats.triangles).toBe(expected);
        expect(result.meshes.length).toBe(batches);
        const length = Number(values.length);
        expect(stats.size[2]).toBeCloseTo(length, 2);
        expect(stats.size[1]).toBeCloseTo(
          (((167.03174 * length) / 300) * Number(values.depth)) / 100,
          2,
        );
        expect(
          Math.abs(
            (stats.size[0] ?? NaN) - (((72.81483 * length) / 300) * Number(values.breadth)) / 100,
          ),
        ).toBeLessThan(0.36);
        expect(section(result, "spar").indices.length).toBe(612);
        const light = result.meshes.filter((m) => m.surfaceMap !== undefined);
        expect(light.length).toBe(7);
        const atlas = light[0]?.surfaceMap?.rgba;
        expect(atlas?.[3]).toBe(0);
        expect(atlas?.[(64 * 128 + 64) * 4 + 3]).toBeGreaterThan(200);
        expect(
          light.every(
            (m) =>
              m.surfaceMap?.rgba === atlas &&
              m.surfaceMap?.emissionMask === true &&
              m.indices.length === 90,
          ),
        ).toBe(true);
        expect(result.emissionControls?.[0]?.parts).toEqual(light.map((m) => m.part));
        expect(result.emissionControls?.[0]?.initial).toBe(Number(values.power) / 100);
      }
    },
  );
  it.each([
    ["stern.tower", 418, 3.656, 31.728],
    ["keel", 510, -102.725, -4.002],
  ] as const)(
    "%s protects complete original supports at Mid and Far",
    async (part, count, low, high) => {
      const card = frigate();
      const source = triangles(section(await card.build({ lod: "near" }), part));
      const reference = new Set(source.map((t) => t.key));
      for (const lod of ["mid", "far"]) {
        const carried = triangles(section(await card.build({ lod }), part), count);
        expect(carried.every((t) => reference.has(t.key))).toBe(true);
        const sorted = carried.sort((a, b) => a.min - b.min);
        expect(sorted[0]?.min).toBeCloseTo(low, 2);
        let ceiling: number = low;
        for (const t of sorted) {
          if (t.min > ceiling + 0.002) throw Error("Detached support at " + t.min);
          ceiling = Math.max(ceiling, t.max);
        }
        expect(ceiling).toBeCloseTo(high, 2);
      }
    },
  );
  it("retains independent buffers after parallel builds, handoff and recolouring", async () => {
    const card = frigate();
    const [first, next] = await Promise.all([
      card.build({ lod: "far" }),
      card.build({ lod: "far", hull: 0x112233, power: 0 }),
    ]);
    const released = section(first, "stern");
    const expected = section(next, "stern");
    expect(expected.color).not.toEqual(released.color);
    const observed = released.positions[0];
    structuredClone(released.positions, { transfer: [released.positions.buffer] });
    expect(released.positions.length).toBe(0);
    expect(expected.positions[0]).toBe(observed);
    expect(section(await card.build({ lod: "far" }), "stern").positions[0]).toBe(observed);
    expect(next.emissionControls?.[0]?.initial).toBe(0);
  });
  it("rejects unrelated geometry and unsupported settings", async () => {
    const card = frigate();
    await expect(card.build({ lod: "external" })).rejects.toThrow();
    await expect(card.build({ length: 500 })).rejects.toThrow();
    await expect(card.build({ power: NaN })).rejects.toThrow();
  });
});
