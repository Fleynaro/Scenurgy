import { expect, it } from "vitest";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import type { MechanismOutput } from "@scenurgy/asset-sdk/mechanisms";
import {
  buildTempleCargoCase,
  templeHangarCards,
} from "@scenurgy/star-wars-pack/levels/jedi-temple/hangar";

function downward(
  model: GalleryModel,
  x: number,
  z: number,
  hinge?: Extract<MechanismOutput, { kind: "hinge" }>,
) {
  let best = -Infinity;
  let owner: string | undefined;
  for (const draw of model.meshes)
    for (const r of draw.surfaces ?? []) {
      const read = (index: number) => {
        const i = 3 * (draw.indices[index] ?? NaN);
        const a = draw.positions[i] ?? NaN;
        const b = draw.positions[i + 1] ?? NaN;
        const c = draw.positions[i + 2] ?? NaN;
        if (!hinge || (r.part !== hinge.part && !r.part.startsWith(hinge.part + ".")))
          return [a, b, c] as const;
        const [, sy, sz] = hinge.pivot;
        const co = Math.cos(hinge.radians);
        const si = Math.sin(hinge.radians);
        return [a, sy + co * (b - sy) - si * (c - sz), sz + si * (b - sy) + co * (c - sz)] as const;
      };
      for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i += 3) {
        const a = read(i);
        const b = read(i + 1);
        const c = read(i + 2);
        const u = [b[0] - a[0], b[2] - a[2]] as const;
        const v = [c[0] - a[0], c[2] - a[2]] as const;
        const det = u[0] * v[1] - u[1] * v[0];
        if (Math.abs(det) < 1e-9) continue;
        const s = ((x - a[0]) * v[1] - (z - a[2]) * v[0]) / det;
        const t = (u[0] * (z - a[2]) - u[1] * (x - a[0])) / det;
        if (s < -1e-6 || t < -1e-6 || s + t > 1.000001) continue;
        const y = a[1] + s * (b[1] - a[1]) + t * (c[1] - a[1]);
        if (y > best) {
          best = y;
          owner = r.part;
        }
      }
    }
  return { owner, y: best };
}

it.each([0, 1, 2] as const)(
  "exposes a true hollow cargo volume at LOD %i without changing the old stacking recipe",
  async (lod) => {
    const card = templeHangarCards.find(({ id }) => id === "jedi-temple-cargo-case");
    if (!card) throw Error("Missing real Gallery cargo case");
    for (const preset of card.presets) {
      const raw = { ...preset.values, lod };
      const view = await card.build(raw);
      const [control] = view.mechanisms?.controls ?? [];
      expect(control?.initial).toBe(0);
      const lidParts = [
        ...new Set(
          view.meshes
            .flatMap((m) => m.surfaces?.map((s) => s.part) ?? [])
            .filter((p) => p === "case.lid" || p.startsWith("case.lid.")),
        ),
      ].sort();
      expect(control?.outputs.map((o) => o.part).sort()).toEqual(lidParts);
      expect(lidParts).toContain("case.lid");
      const [hinge] = control?.outputs ?? [];
      if (hinge?.kind !== "hinge") throw Error("No fitted hinge");
      expect(hinge.axis).toEqual([1, 0, 0]);
      for (const output of control?.outputs ?? [])
        expect(output).toEqual({ ...hinge, part: output.part });
      for (const [x, z] of [
        [-0.21, -0.19],
        [0.05, 0.14],
        [0.21, -0.19],
      ] as const) {
        expect(lidParts).toContain(downward(view, x, z).owner);
        const open = downward(view, x, z, hinge);
        expect(open.owner).toBe("case.base");
        expect(open.y).toBeLessThan(Number(preset.values.caseHeight) * 0.1);
        const native = downward(await buildTempleCargoCase(lod, raw), x, z);
        expect(native.owner).toBe("case.body");
        expect(native.y).toBeCloseTo(Number(preset.values.caseHeight));
      }
    }
  },
);
