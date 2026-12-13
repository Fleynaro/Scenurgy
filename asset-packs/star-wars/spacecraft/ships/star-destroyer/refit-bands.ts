import type { Vec3 } from "@scenurgy/contracts";
import { sample } from "../../shared/paint";
import { inset, plate } from "./fascia";
import type { Skin } from "./fascia";
import type { ImperialMesh } from "./mesh";

/**
 * Fill an actual inset gallery with overlapping horizontal courses. The
 * bridge has almost twice the available height of the island, so give it
 * a finer pitch. Do not project a rectangular raster onto the raked wings:
 * a frame at either end must meet the overhanging bevel at that station.
 * @param m - Writer already addressed to the local gallery owner.
 * @param seed - Prepared ship variation; measuring and drawing agree.
 * @param address - Unique station within the three decks and four bridge quadrants.
 * @param out - Unit horizontal extrusion direction in ship coordinates.
 * @param wall - Backing corners ordered sill left, sill right, head right, head left.
 * @param wing - True for the command bar; false for an island terrace.
 */
export function serviceBands(
  m: ImperialMesh,
  seed: number,
  address: number,
  out: Vec3,
  wall: Skin,
  wing: boolean,
): void {
  const [a, b, c, d] = wall;
  const span = Math.hypot(b[0] - a[0], b[2] - a[2]);
  // Allow for the sloping eaves. Seven courses at the root of a wing reduce
  // to three on its narrow end. Terrace spacing stays near six metres.
  const height = (d[1] - a[1] + c[1] - b[1]) / 2;
  const rows = wing ? Math.ceil(height / 7) : 4;
  const bays = Math.ceil(span / (wing ? 23 : 51));
  // Each code block has 8 courses × 16 bays × 32 samples. Fragmentation,
  // variation, lamp power and geometric LOD are independent decisions.
  const base = 6000000 + address * 4096;
  for (let row = 0; row < rows; row++) {
    // A full-depth gap between successive banks is more legible than a
    // line of black paint. When a row goes away the wall remains opaque.
    // Shift course breaks together, not the two edges independently:
    // opposite offsets of up to 22% still leave 42% of the row clear.
    const boundary = (i: number) =>
      i === 0 || i === rows ? i : i + 0.44 * (sample(seed, base + 4010 + i) - 0.5);
    const v0 = (boundary(row) + 0.07) / rows,
      v1 = (boundary(row + 1) - 0.07) / rows;
    const key = base + row * 512;
    /** @param i - Bay seam. @returns A continuous horizontal course with
     * staggered joints. At least half a bay survives adjacent displacements. */
    const edge = (i: number) =>
      i === 0 || i === bays ? i / bays : (i + 0.49 * (sample(seed, key + i) - 0.5)) / bays;
    for (let j = 0; j < bays; j++) {
      const id = key + j * 32;
      /** @param n - Feature-local channel. @returns A stable unit sample. */
      const r = (n: number) => sample(seed, id + n);
      const start = edge(j),
        width = edge(j + 1) - start;
      const lit =
        (row + Math.floor(sample(seed, base + j * 32 + 17) * rows)) % (wing ? 3 : 4) === 0;
      if (m.level === 2 && (!lit || j !== 0)) continue;
      if (m.level === 1 && !lit && row % 2 === 0) continue;
      const panel = inset(
        wall,
        start + (0.01 + 0.17 * r(12)) * width,
        v0,
        start + width * (0.98 - 0.19 * r(2)),
        v1,
      );
      if (m.level === 2) {
        // One addressable lit slit per visible run; do not invent glass
        // where a silent wall had only metal.
        plate(m, "window", out, inset(panel, 0.19, 0.37, 0.54, 0.56), 0.23);
        return;
      }
      // The upper and lower eaves project 3 m. Most caps fit beneath
      // them, with occasional inspection covers stepping just beyond.
      const projecting = m.level === 0 && (wing || (row + j) % 2 === 0);
      const tint = r(4);
      const pad = plate(
        m,
        lit ? "steel" : tint < 0.18 ? "plate" : tint < 0.62 ? "ash" : "slate",
        out,
        panel,
        projecting ? 0.75 + (wing ? 4.3 : 2.6) * r(3) : 0.26,
        projecting ? "steel" : undefined,
      );
      if (lit) {
        // A narrow continuous sill behind each group keeps tiny lights
        // separate from the metal. The light circuit changes only slots.
        const glazing = plate(m, "dark", out, inset(pad, 0.04, 0.25, 0.96, 0.72), 0.17);
        const panes = Math.min(
          m.level === 0 ? 11 : 4,
          Math.max(3, Math.round((width * span) / 2.9)),
        );
        for (let i = 0; i < panes; i++) {
          if (r(18 + i) < 0.36 && i !== 1) continue;
          plate(
            m,
            "window",
            out,
            inset(glazing, (i + 0.13) / panes, 0.31, (i + 0.68) / panes, 0.63),
            0.12,
          );
        }
      } else if (m.level === 0 && r(5) * 100 < m.params.panelDensity) {
        // Nested louvers and narrow lips break the scale of a 1600 m
        // vehicle without allocating an engine object for each stamp.
        if (tint < 0.21) {
          for (let i = 0; i < 4; i++) {
            const u = 0.1 + 0.09 * i;
            plate(m, "steel", out, inset(pad, u, 0.21, u + 0.042, 0.84), 0.14);
          }
        } else {
          const u = 0.04 + 0.27 * r(6);
          if (wing && tint > 0.63) {
            // Let a second casting cantilever above the service race.
            // Staggered settings leave portions of the black housing clear.
            const box = plate(m, "plate", out, inset(pad, 0.12, 0.04, 0.87, 0.76), 1.55, "steel");
            plate(m, "ash", out, inset(box, 0.19, 0.36, 0.78, 0.79), 0.24);
            continue;
          }
          plate(
            m,
            tint > 0.7 ? "pearl" : "steel",
            out,
            inset(pad, u, 0.12 + 0.44 * r(9), 0.65 + 0.32 * r(7), 0.65 + 0.31 * r(10)),
            0.14,
          );
        }
      }
    }
  }
  // Actual stand-off vertical service clamps cast their own shadows. Avoid
  // their top and bottom touching the returns on a sloping bridge wing.
  if (m.level === 0 && span > 25) {
    const u = 0.07 + 0.8 * sample(seed, base + 4094);
    const brace = plate(m, "slate", out, inset(wall, u, 0.11, u + 2.1 / span, 0.9), 4, "steel");
    plate(m, "pearl", out, inset(brace, 0.36, 0.07, 0.69, 0.95), 0.15);
  }
}
