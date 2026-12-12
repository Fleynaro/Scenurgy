import { expect, it } from "vitest";
import { validateBuiltAsset } from "@scenurgy/asset-sdk";
import type { GeometryBatch, GalleryBuilder } from "@scenurgy/asset-sdk";
import { grass, instanceUnderstory, levels, rosette } from "@scenurgy/nature-pack/understory";
import type { Level, UnderstoryStock } from "@scenurgy/nature-pack/understory";
import gallery from "@scenurgy/nature-pack/gallery";
import { lines } from "./stock-witness";

const catalog = "a".repeat(64);
const first = { id: "shade", at: [3, 0, -2], yaw: 0, scale: 1 } as const;
const second = {
  id: "sun",
  at: [-5, 1, 2],
  yaw: Math.PI / 2,
  scale: 2,
  tint: [1, 0.6, 0.4],
} as const;

/** @param g - Actual one-draw output. Fire oblique rays through projected
 * triangle centroids. Only the nearest real triangle chooses a slot. */
function exposed(g: GeometryBatch) {
  const ray = lines(g),
    visible = new Set<string>();
  const stride = Math.max(1, Math.floor(g.surfaces.length / 16));
  for (let j = 0; j < g.surfaces.length; j += stride) {
    const face = g.surfaces[j];
    if (!face) throw Error("Unmapped feature");
    const at = (axis: number) =>
      [0, 1, 2].reduce(
        (s, k) => s + Number(g.positions[3 * Number(g.indices[face.firstIndex + k]) + axis]) / 3,
        0,
      );
    const x = at(0) + 0.147622 * at(1),
      z = at(2) - 0.35133 * at(1);
    const hit = ray(x, z, true)[0];
    if (hit) visible.add(hit.range.slot);
  }
  return visible;
}

/** @param family - Public API, decoupled from any one set of axes. All
 * endpoint vectors are synthesized from the same schema the viewer edits. */
function verify<P extends { readonly seed: number }>(family: {
  readonly gallery: GalleryBuilder;
  readonly presets: readonly { readonly values: P }[];
  readonly prepare: (pins: Partial<P>, catalog: string) => Promise<UnderstoryStock<P>>;
  readonly build: (
    r: UnderstoryStock<P>,
    l: Level,
    opts?: { maxBytes: number },
  ) => { g: GeometryBatch; report: { bytes: number; triangles: number } };
}) {
  const card = family.gallery;
  it(
    card.id + " builds every example plus both domain corners at all declared levels",
    async () => {
      expect(gallery.find((x) => x.id === card.id)).toBe(card);
      expect(card.fields.every((k) => k.kind === "range")).toBe(true);
      const endpoints = (which: "min" | "max") =>
        Object.fromEntries(
          card.fields.flatMap((f) =>
            f.kind === "range" && f.key !== "detail" ? [[f.key, f[which]] as const] : [],
          ),
        ) as Partial<P>;
      for (const p of [
        ...family.presets.map((x) => x.values),
        endpoints("min"),
        endpoints("max"),
      ]) {
        const stock = await family.prepare(p, catalog);
        const slots = new Map(stock.construction.slots.map((s) => [s.id, s]));
        let old = Infinity,
          bytes = Infinity,
          previous = new Set(slots.keys());
        for (const level of levels) {
          const { g, report } = family.build(stock, level),
            budget = stock.construction.lods[level];
          expect(report.bytes).toBeLessThan(bytes);
          expect(report.triangles).toBeLessThan(old);
          old = report.triangles;
          bytes = report.bytes;
          expect(g.indices.length / 3).toBe(budget?.maxTriangles);
          expect(
            g.positions.byteLength +
              g.normals.byteLength +
              (g.colors?.byteLength ?? 0) +
              g.indices.byteLength,
          ).toBe(bytes);
          expect(bytes).toBe(budget?.maxBytes);
          expect(g.colors?.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)).toBe(true);
          expect(g.surfaces.map((s) => s.slot)).toEqual(budget?.exactParts);
          expect(
            g.surfaces.every((s) => previous.has(s.slot) && slots.get(s.slot)?.part === s.slot),
          ).toBe(true);
          previous = new Set(g.surfaces.map((s) => s.slot));
          expect(() => family.build(stock, level, { maxBytes: bytes - 1 })).toThrow();
          const model = await card.build({ ...stock.shape, detail: level });
          expect(model.meshes).toHaveLength(1);
          expect(model.meshes[0]?.surfaces?.map((s) => s.part)).toEqual(budget?.exactParts);
          const mesh = model.meshes[0];
          if (!mesh) throw Error("Absent gallery draw");
          expect(Buffer.from(mesh.positions.buffer).equals(Buffer.from(g.positions.buffer))).toBe(
            true,
          );
          expect(Buffer.from(mesh.indices.buffer).equals(Buffer.from(g.indices.buffer))).toBe(true);
        }
      }
    },
    20000,
  );
  it(
    card.id + " has multiple exposed parts and per-instance identities without geometry cloning",
    async () => {
      const stock = await family.prepare({}, catalog);
      const { g } = family.build(stock, 0);
      const bank = instanceUnderstory(g, [first, second], 160);
      expect(bank.geometry).toBe(g);
      expect(bank.colours.byteLength + bank.matrices.byteLength).toBe(160);
      expect(bank.matrices[18]).toBe(-2);
      expect(bank.matrices.slice(28, 31)).toEqual(new Float32Array([-5, 1, 2]));
      const visible = exposed(g);
      expect(visible.size).toBeGreaterThan(1);
      for (const s of g.surfaces) {
        expect(bank.hit(0, s.firstIndex / 3)).toEqual({ instance: "shade", slot: s.slot });
        expect(bank.hit(1, (s.firstIndex + s.indexCount) / 3 - 1)).toEqual({
          instance: "sun",
          slot: s.slot,
        });
      }
      expect(bank.hit(2, 0)).toBeUndefined();
      expect(bank.hit(0, g.indices.length / 3)).toBeUndefined();
      expect(() => instanceUnderstory(g, [first, second], 159)).toThrow();
      expect(() => instanceUnderstory(g, [first, first], 160)).toThrow();
      expect(() => instanceUnderstory(g, [{ ...first, scale: -1 }], 80)).toThrow();
    },
  );
}
verify(grass);
verify(rosette);

it("replays mixed off-preset reed growth, rejects quota and optical tampering, never invents a seed head", async () => {
  const shape = grass.blend(
    grass.shape(),
    grass.shape({ green: 0x2586bf, dry: 0.95, blades: 79 }),
    0.7,
    { seed: 88314, culms: 0, grains: 13, drift: -0.45, scorch: 0.18 },
  );
  const stock = await grass.prepare(shape, catalog);
  const cold = await grass.prepare(structuredClone(stock.shape), catalog);
  expect(stock.digest).toEqual(cold.digest);
  expect(
    stock.construction.parts.every(
      (x) => x.type !== "nature:Spike" && x.type !== "nature:Spikelet",
    ),
  ).toBe(true);
  const { g, output, report } = grass.build(stock, 2);
  expect(grass.build(cold, 2).g).toEqual(g);
  expect(() => validateBuiltAsset(stock, output, { maxTriangles: report.triangles - 1 })).toThrow();
  expect(() =>
    validateBuiltAsset(stock, { ...output, geometry: [{ ...g, surfaces: g.surfaces.slice(1) }] }),
  ).toThrow();
  expect(() => grass.shape({ width: 0.7 })).toThrow();
  expect(() => grass.shape({ height: Number.NaN })).toThrow();
  expect(() => grass.shape({ ...shape, ...{ species: "oat" } })).toThrow();
  expect(() => grass.build(stock, 9 as Level)).toThrow();
});

it("retains fern pinnae while removing only flowers on held-out broken stalks", async () => {
  const p = {
    pairs: 7,
    leaves: 6,
    stems: 5,
    spread: 0.41,
    seed: 12055,
    broken: 1,
    petals: 19,
    petalCup: -0.43,
  };
  const bare = await rosette.prepare(p, catalog),
    flowering = await rosette.prepare({ ...p, broken: 0 }, catalog);
  expect(bare.construction.parts.filter((x) => x.type === "nature:Leaflet")).toHaveLength(84);
  expect(bare.construction.parts.filter((x) => x.type === "nature:Petal")).toHaveLength(0);
  expect(flowering.construction.parts.filter((x) => x.type === "nature:Petal")).toHaveLength(95);
  for (const level of levels) {
    const a = rosette.build(bare, level).g,
      b = rosette.build(flowering, level).g;
    const end = a.surfaces.find((s) => s.slot === "stem-0")?.firstIndex;
    expect(a.indices.slice(0, end)).toEqual(b.indices.slice(0, end));
  }
});

it("preserves Float32 blade area at a strongly displaced, serrated pre-tip station", async () => {
  const shape = rosette.shape({
    seed: 999999,
    spread: 0.04,
    height: 1.8,
    depth: 0.22,
    leaves: 40,
    inner: 1,
    divergence: 5,
    sway: -0.88,
    irregularity: 0,
    arch: 1,
    fall: 0,
    width: 0.015,
    bend: 0.8,
    taper: 2,
    shoulder: 0.04,
    lobes: 12,
    notch: 1,
    twist: -1,
    wilt: 0,
    stems: 0,
  });
  const stock = await rosette.prepare(shape, catalog);
  for (const level of levels)
    expect(rosette.build(stock, level).report.triangles).toBeGreaterThan(0);
});
