import type { Vec3 } from "@scenurgy/contracts";
import { out } from "../cruiser/mesh";
import { contour, rail } from "./loft";
import type { Skin, Paint } from "./skin";
import { sample } from "./skin";
import { pod } from "./stock";

/** @param m - Positive half drawing. A hexagonal ring and six inward strokes
 * follow the slope of the forward shoulder at the root of each ribbon.
 */
function crest(m: Skin) {
  const vertex = (a: number, r: number): Vec3 => {
    const z = 193 + Math.sin(a) * r,
      x = 38 + Math.cos(a) * r;
    const p = rail(contour(z), 3 + (x - 34.6) / 9.45);
    return [p[0] + 0.42, p[1] + 0.92, z];
  };
  const normal: Vec3 = [0.4, 1, 0];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3,
      b = a + Math.PI / 3;
    m.face("stripe", normal, vertex(a, 12), vertex(b, 12), vertex(b, 10), vertex(a, 10));
    m.face(
      "stripe",
      normal,
      vertex(a - 0.086, 10),
      vertex(a + 0.086, 10),
      vertex(a + 0.19, 4),
      vertex(a - 0.19, 4),
    );
    m.face("stripe", normal, vertex(a, 4.25), vertex(b, 4.25), vertex(b, 2.94), vertex(a, 2.94));
  }
}

/** @param m - Shell. @param key - Stable source of detail variation. */
export function cheek(m: Skin, key: number) {
  if (m.params.insignia) crest(m);
  // Narrow teardrop nacelles run along the main pennant, just below the armour seam.
  pod(
    m,
    69,
    [
      [232, 4, 1, 1, "ash"],
      [246, 4, 6, 5.6, "shell"],
      [265, 4, 7.4, 7, "pale"],
      [284, 4, 6, 5.8, "gold"],
      [287, 4, 5.9, 5.7, "ash"],
      [290, 4, 5.65, 5.4, "gold"],
      [292, 4, 5.39, 5.2, "ash"],
      [300, 4, 3.9, 3.65, "slate"],
      [308, 4, 1, 1, "steel"],
    ],
    m.level === 0 ? 16 : 8,
  );
  if (m.level === 2) return;
  const pad = (z: number, y: number, width: number, colour: Paint) => {
    const p = rail(contour(z), y);
    m.box(colour, [p[0] - 3, p[1] - 1.3, z - width], [p[0] + 2, p[1] + 1.1, z + width]);
    if (m.level) return;
    m.box(
      "slate",
      [p[0] + 1.62, p[1] - 0.66, z - width + 0.41],
      [p[0] + 2.25, p[1] + 0.7, z + width - 0.41],
    );
    m.box(
      "steel",
      [p[0] + 1.87, p[1] - 0.31, z - width + 0.9],
      [p[0] + 2.45, p[1] + 0.32, z + 0.24],
    );
  };
  for (const z of [-275, -214, -145, -76, 12, 61, 126, 192, 266]) pad(z, 7, 5.5, "trench");
  for (const z of [12, 58, 116, 174, 230, 259]) pad(z, 17, 3.5, "steel");
  if (m.level) return;
  bayMachinery(m, key);
  for (let i = 0; i < 26; i++) {
    const z = 207 + i * 2.26,
      x = rail(contour(z), 21)[0];
    m.face(
      "carbon",
      out,
      [x + 0.3, -22.5, z],
      [x + 0.3, -22.5, z + 1.55],
      [x - 6.15, -34.2, z + 1.55],
      [x - 6.15, -34.2, z],
    );
  }
  for (let i = 0; i < 94; i++) {
    const noise = sample(key, i + 81011);
    if (noise * 100 >= m.params.panelDensity) continue;
    const z = -363 + i * 7.4,
      row = 1.4 + sample(key, i + 82253) * 3.7;
    const w = sample(key, i + 91639) * 1.8 + 1.6;
    const spot = (offset: number, j: number): Vec3 => {
      const p = rail(contour(z + offset), row + j);
      return [p[0] + 0.15, p[1] + 0.24, p[2]];
    };
    m.face(
      noise < 0.17 ? "steel" : "ash",
      [0.5, 1, 0],
      spot(-w, 0),
      spot(-w, 0.11),
      spot(w, 0.11),
      spot(w, 0),
    );
  }
}

/** @param m - Skin writer. @param key - Variation key.
 * Project the pocket fittings onto each tapered end of the hangar.
 */
function bayMachinery(m: Skin, key: number) {
  for (const first of [-314, -91]) {
    const gasket = (z: number, v: number, lift: number): Vec3 => {
      const p = rail(contour(z), 14 + v);
      return [Math.min(103, p[0] + lift), p[1], p[2]];
    };
    for (let i = 0; i < 11; i++) {
      const z = first + 4.4 * i;
      const patch = (
        a: number,
        b: number,
        top: number,
        base: number,
        depth: number,
        color: Paint,
      ) => {
        m.face(
          color,
          out,
          gasket(z + a, top, depth),
          gasket(z + b, top, depth),
          gasket(z + b, base, depth),
          gasket(z + a, base, depth),
        );
      };
      const v = sample(key, 30000 + i);
      patch(0, 4.1, 0.09, 0.91, 0.36, v < 0.35 ? "trench" : "slate");
      patch(0.52, 3.61, 0.19, 0.48, 0.54, "steel");
      patch(0.52, 3.61, 0.54, 0.82, 0.54, "steel");
      patch(0.74, 2.05, 0.24, 0.34, 0.71, v > 0.79 ? "window" : "ash");
      patch(0.8, 3.32, 0.65, 0.73, 0.71, "carbon");
    }
  }
}
