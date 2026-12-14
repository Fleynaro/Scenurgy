import { expect, it } from "vitest";
import { validateBuiltAsset } from "@scenurgy/asset-sdk";
import type { GeometryReport } from "@scenurgy/asset-sdk";
import { connected, lines } from "./stock-witness";
import { canonicalJson } from "@scenurgy/contracts";
import {
  prepareCanopy,
  canopyGeometry,
  growthAt,
  treeSpecies,
  stockRadius,
} from "@scenurgy/nature-pack/landscape";

const catalog = "2".repeat(64);

it.each(treeSpecies)(
  "builds three bounded, closed and independently connected %s tiers",
  async (species) => {
    const recipe = await prepareCanopy(species, catalog);
    const c = recipe.construction;
    expect(c.supports).toEqual([]);
    expect(c.colliders).toEqual([]);
    expect(c.lods).toHaveLength(3);
    expect(c.attachments[0]).toMatchObject({
      id: "root",
      required: true,
      pose: { position: [0, 0, 0] },
    });
    const numbers: GeometryReport[] = [];
    for (const level of [0, 1, 2] as const) {
      const g = canopyGeometry(species, level),
        replay = canopyGeometry(species, level);
      const output = { schemaVersion: 1, recipe: recipe.digest, level, geometry: [g] } as const;
      const report = validateBuiltAsset(recipe, output);
      const bytes = [g.positions, g.normals, g.colors, g.indices].reduce(
        (n, a) => n + (a?.byteLength ?? 0),
        0,
      );
      expect(report.bytes).toBe(bytes);
      expect(g.positions.buffer).not.toBe(replay.positions.buffer);
      expect(g).toEqual(replay);
      const slots = new Set(g.surfaces.map((s) => s.slot));
      expect(slots).toEqual(new Set(c.lods[level]?.exactParts));
      expect(c.lods[level]?.ports).toEqual(["root"]);
      expect(g.surfaces.length).toBe(slots.size);
      expect(slots.size).toBeLessThan(225);
      expect(canonicalJson(g.surfaces).length).toBeLessThan(14000);
      for (let k = 0; k < g.positions.length; k += 3) {
        const r = Math.hypot(Number(g.positions[k]), Number(g.positions[k + 2]));
        if (r > stockRadius * 4.4 || (Number(g.positions[k + 1]) <= 0 && r > stockRadius))
          throw Error("Escaped dry clearance");
      }
      connected(g);
      // The terminal bud itself can be exposed from above. Sweep a thin
      // ring through the trunk instead of assuming a closed overhead lid.
      // Palm has the thinnest base: even its four-ray inradius, minus
      // the bend at the embedded base, exceeds the 85 mm test radius.
      const ray = lines(g);
      const covered = Array.from({ length: 19 }, (_, i) => {
        const a = (2 * Math.PI * (i + 0.37)) / 19;
        const column = ray(0.085 * Math.cos(a), 0.085 * Math.sin(a), false);
        const front = column[0];
        if (!front || !column.some((hit) => hit.range.slot === "stem")) throw Error("Missed trunk");
        return /^(spray|tip|left|right)-/u.test(front.range.slot);
      });
      expect(covered.filter(Boolean).length).toBeGreaterThan(4);
      expect(lines(g)(2.12, -0.12, false)).toEqual([]);
      expect(() => validateBuiltAsset(recipe, output, { maxBytes: bytes - 1 })).toThrow();
      const previous = numbers.at(-1);
      if (previous) {
        expect(report.triangles).toBeLessThan(previous.triangles * 0.58);
        expect(report.vertices).toBeLessThan(previous.vertices * 0.66);
        expect(report.bytes).toBeLessThan(previous.bytes * 0.66);
      }
      numbers.push(report);
    }
  },
  15000,
);

it("shifts species and vigour continuously without using a resident index or accepting a malformed climate", async () => {
  const stock = await Promise.all(treeSpecies.map((species) => prepareCanopy(species, catalog)));
  expect(new Set(stock.map((s) => s.digest)).size).toBe(treeSpecies.length);
  expect((await prepareCanopy("oak", "3".repeat(64))).digest).not.toBe(stock[1]?.digest);
  const hot = { temperature: 0.94, moisture: 0.99, saturation: 0.33 };
  expect(growthAt(hot, 101).species).toBe("palm");
  expect(growthAt({ ...hot, temperature: 0.18 }, 101).species).toBe("spruce");
  const dry = growthAt({ ...hot, moisture: 0.22 }, 101);
  expect(dry.species).toBe("oak");
  expect(dry.vigour).toBeLessThan(growthAt(hot, 101).vigour);
  const mix = Array.from(
    { length: 128 },
    (_, i) => growthAt({ ...hot, temperature: 0.715 }, i).species,
  );
  expect(new Set(mix)).toEqual(new Set(["palm", "oak"]));
  expect(() => growthAt({ ...hot, moisture: NaN }, 101)).toThrow();
  expect(() => growthAt(hot, -1)).toThrow();
});
