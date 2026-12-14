import gallery from "@scenurgy/animals-pack/gallery";
import { Ray } from "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { test, expect } from "vitest";
import { surface, palette } from "./horse-surface";

/** @param part - Actual transferred triangle range, not the semantic box.
 * @returns Projected depths encountered on an outward flank probe.
 * Both sides of each closed layer count; a mere front-face test would
 * miss a blanket crossing the inside of the leather flap. */
function depths(part: ReturnType<typeof surface>) {
  const p = part.mesh.positions;
  const vertices = Array.from(part.indices, (i) => Vector3.FromArray(p, 3 * i));
  return (ray: Ray) => {
    let inner = Infinity,
      outer = -Infinity;
    for (let i = 0; i < vertices.length; i += 3) {
      const a = vertices[i],
        b = vertices[i + 1],
        c = vertices[i + 2];
      if (!a || !b || !c) throw Error("Incomplete saddle triangle");
      const hit = ray.intersectsTriangle(a, b, c);
      if (hit) {
        inner = Math.min(inner, hit.distance);
        outer = Math.max(outer, hit.distance);
      }
    }
    return { inner, outer };
  };
}

for (const lod of ["near", "mid", "far"])
  test(
    "The fitted pad stays beneath both skirts, including their leading edges: " + lod,
    async () => {
      const card = gallery.find((c) => c.id === "horse");
      const trail = card?.presets.find((p) => p.name === "Trail mount");
      if (!card || !trail) throw Error("Missing Trail mount");
      for (const [height, barrel, chest, length, seat] of [
        [1.61, 0.54, 0.58, 1, 0.61],
        [0.72, 0, 1, 0.78, 1],
        [2.1, 1, 0, 1.24, 0],
      ] as const) {
        const m = await card.build({ ...trail.values, lod, height, barrel, chest, length, seat });
        const cloth = depths(surface(m, "cloth"));
        const s = height / 1.5;
        for (const sign of [-1, 1]) {
          const name = (sign === 1 ? "left" : "right") + "Flap";
          expect(palette(m, name)).toEqual(["root"]);
          const flap = depths(surface(m, name));
          for (const z of [-0.232, -0.16, -0.1, -0.065, -0.045])
            for (const angle of [0.825, 1, 1.15]) {
              const ray = new Ray(
                new Vector3(0, 1.17 * s, (z + (length - 1) * (z + 0.19)) * s),
                new Vector3(sign * Math.sin(angle), Math.cos(angle), 0),
              );
              const pad = cloth(ray),
                leather = flap(ray);
              const label = JSON.stringify({ height, sign, z, angle, pad, leather });
              expect(Number.isFinite(pad.outer + leather.inner), label).toBe(true);
              expect((leather.inner - pad.outer) / s, label).toBeGreaterThan(0.0005);
              expect((leather.inner - pad.outer) / s, label).toBeLessThan(0.025);
            }
        }
      }
    },
  );
