import { expect, it } from "vitest";
import { validateBuiltAsset } from "@scenurgy/asset-sdk";
import {
  prepareCover,
  coverGeometry,
  coverForms,
  coverRadius,
  bindCover,
} from "@scenurgy/nature-pack/landscape";
import { connected, lines } from "./stock-witness";

it.each(coverForms)(
  "checks actual ground-cover %s cap, sealed parts and vertical optical ownership at each LOD",
  async (form) => {
    const recipe = await prepareCover(form, "a".repeat(64));
    const c = recipe.construction;
    expect(c.attachments[0]).toMatchObject({ id: "root", pose: { position: [0, 0, 0] } });
    expect(c.colliders).toEqual([]);
    expect(c.supports).toEqual([]);
    let previous = Infinity;
    for (const level of [0, 1, 2] as const) {
      const g = coverGeometry(form, level),
        again = coverGeometry(form, level);
      expect(g).toEqual(again);
      expect(g.positions.buffer).not.toBe(again.positions.buffer);
      const built = { schemaVersion: 1, recipe: recipe.digest, level, geometry: [g] } as const;
      const report = validateBuiltAsset(recipe, built);
      expect(report.bytes).toBe(c.lods[level]?.maxBytes);
      expect(report.triangles).toBe(c.lods[level]?.maxTriangles);
      expect(report.bytes).toBeLessThan(previous * 0.6);
      expect(report.bytes).toBeLessThanOrEqual([16384, 6144, 1024][level] ?? 0);
      previous = report.bytes;
      expect(() => validateBuiltAsset(recipe, built, { maxBytes: report.bytes - 1 })).toThrow();
      expect(g.surfaces.map((s) => s.slot)).toEqual(c.lods[level]?.exactParts);
      for (let k = 0; k < g.positions.length; k += 3)
        if (Math.hypot(Number(g.positions[k]), Number(g.positions[k + 2])) > coverRadius)
          throw Error("Escaped ground cover");
      connected(g);
      const ray = lines(g);
      expect(ray(0.82, 0.04, false)).toEqual([]);
      // Don't shoot the common cap centre. Oblique and vertical lines
      // exercise foreground parts without assuming a solid, opaque lid.
      const visible = new Set<string>();
      for (let i = 0; i < 113; i++) {
        const r = 0.012 + (0.365 * i) / 113;
        for (const tilt of [true, false]) {
          const first = ray(r * Math.sin(i * 1.618), r * Math.cos(i * 1.618), tilt)[0];
          if (first && first.y > 0.05) visible.add(first.range.slot);
        }
      }
      expect(visible.size).toBeGreaterThanOrEqual(form === "outcrop" || level === 2 ? 1 : 2);
      if (form === "sedge") expect(ray(0.105, -0.03, false)[0]?.range.slot).toBe("spike-0");
      const { positions: p, normals: n, colors: a, indices: t } = g;
      const read = (packet: unknown[]) => bindCover(form, level, packet);
      expect(read([p, n, a, t])).toEqual(g);
      const bad = t.slice();
      bad[0] = p.length / 3;
      expect(() => read([p, n, a, bad])).toThrow();
      expect(() => read([p, p, a, t])).toThrow();
      const duplicate = new Float32Array(p.length + 2);
      duplicate.set(p);
      expect(() => read([duplicate.subarray(0, p.length), n, a, t])).toThrow();
      expect(() => read([p, n, a])).toThrow();
    }
  },
);
