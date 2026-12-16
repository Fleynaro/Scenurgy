import { cyrillic3x5 } from "@scenurgy/base-pack";
import type { Draft, V } from "../../houses/draft";

interface Chart {
  /** Provider-owned construction sink, in local asset metres. */
  readonly d: Draft;
  /** Clockwise outside wall orientation in radians. */
  readonly yaw: number;
  /** Convert station, elevation and outward depth into asset coordinates. */
  at(u: number, y: number, depth: number): V;
}

const retail = ["BAKERY", "DELI", "BOOKS", "MARKET"] as const;
const food = ["CAFE", "BISTRO", "DINER", "GRILL"] as const;
const cyrillic: Readonly<Partial<Record<string, string>>> = {
  BAKERY: "ПЕКАРНЯ", DELI: "ЕДА", BOOKS: "КНИГИ", MARKET: "МАГАЗИН",
  CAFE: "КАФЕ", BISTRO: "БИСТРО", DINER: "СТОЛОВАЯ", GRILL: "ГРИЛЬ",
};

/**
 * @param use - Reserved frontage, not the occupation of upper floors.
 * @param roll - Stable fraction per doorway, independent of the tessellation.
 * @param pin - Optional authored tenant within a compatible programme.
 * @param script - Local sign script, independent of paint and entrances.
 * @returns A non-branded shop name or no retail sign on private/service walls.
 */
export function tenantName(
  use: string, roll: number, pin = "auto", script: "latin" | "cyrillic" = "latin",
): string | undefined {
  if (use !== "retail" && use !== "hospitality") return;
  const pool: readonly string[] = use === "retail" ? retail : food;
  const label = pin.toUpperCase();
  const word = pool.includes(label) ? label : pool[Math.floor(roll * pool.length)];
  return script === "cyrillic" && word ? cyrillic[word] ?? word : word;
}

// A small single-stroke alphabet. A…C are the top three stations of a 3-by-5
// lettering grid, D…F the next three, down to M…O on the baseline. Spaces raise
// the pen. Shared paths let the very same stock fitting serve narrow and wide
// plaques without fonts, textures or a purpose-specific piece of geometry.
const strokes: Readonly<Record<string, string>> = {
  A: "MDBFO GI",
  B: "MABFHLNM GH",
  C: "CBDJNO",
  D: "MABFLNM",
  E: "CAMO GI",
  F: "CAM GI",
  G: "CBDJNOLIH",
  H: "AM CO GI",
  I: "AC BN MO",
  J: "AC CLNJ",
  K: "AM CGO",
  L: "AMO",
  M: "MAHCO",
  N: "MAOC",
  O: "BFLNJDB",
  P: "MABFIG",
  Q: "BFLNJDB KO",
  R: "MABFIG HO",
  S: "CBDGILONJ",
  T: "AC BN",
  U: "AMOC",
  V: "ANC",
  W: "AMHOC",
  X: "AO MC",
  Y: "AHC HN",
  Z: "ACMO",
};

/**
 * @param wall - Directed surface shared by apartment and commercial builders.
 * @param id - Existing sign plate. Each glyph is a stable child of this plate.
 * @param text - Uppercase, non-empty architectural or tenant legend.
 * @param u - Centre station in metres. @param y - Height of the legend centre.
 * @param n - Supporting plate face, outward in wall metres.
 * @param span - Usable width. @param height - Usable height.
 * @param lit - Use the working lamp circuit or unilluminated trim.
 * @returns Grid spacing in metres, including margin for optional brass rules.
 *
 * At street distance a tower already uses native Far. Preserve each stroke
 * as a single painted quad, not a blank plate or a 3D extrusion per dash.
 */
export function legend(
  wall: Chart,
  id: string,
  text: string,
  u: number,
  y: number,
  n: number,
  span: number,
  height: number,
  lit: boolean,
) {
  const { d, yaw } = wall;
  const unit = Math.min(span / (text.length * 3 + 2), height / 5.8);
  const offset = u - ((text.length * 3 - 1) * unit) / 2;
  const ink = lit ? "light" : "trim";
  const outward: V = [Math.sin(yaw), 0, Math.cos(yaw)];
  for (let i = 0; i < text.length; i++) {
    const char = text.charAt(i);
    const paths = strokes[char] ?? cyrillic3x5[char];
    if (!paths) throw new Error("Unsupported storefront letter");
    const key = id + ".letter" + String(i);
    for (const path of paths.split(" ")) {
      /** @param j - Pen position in the current stroke.
       * @returns A signed bay station and height in facade metres. */
      function point(j: number) {
        const k = path.charCodeAt(j) - 65;
        return [offset + unit * (3 * i + (k % 3)), y + unit * (2 - Math.floor(k / 3))] as const;
      }
      for (let j = 1; j < path.length; j++) {
        const [a, b] = point(j - 1),
          [c, e] = point(j);
        const dx = c - a,
          dy = e - b,
          run = Math.hypot(dx, dy);
        // Join ends by a tenth of a unit to avoid pinholes at acute bends.
        const s = (unit * 0.1) / run;
        if (d.level === 0) {
          // Draw vertical strokes in the wall frame too: a vertical line has
          // no horizontal direction from which to infer an oblique wall yaw.
          d.box(
            key,
            "SignLetter",
            ink,
            wall.at((a + c) / 2, (b + e) / 2, n + 0.014),
            [run + 0.2 * unit, unit * 0.44, 0.028],
            { parent: id, rotateY: yaw, rotateZ: Math.atan2(dy, dx) },
          );
          continue;
        }
        const x = dy * s * 2.2,
          v = -dx * s * 2.2;
        d.face(
          key,
          "SignLetter",
          ink,
          outward,
          [
            wall.at(a - dx * s + x, b - dy * s + v, n + 0.012),
            wall.at(c + dx * s + x, e + dy * s + v, n + 0.012),
            wall.at(c + dx * s - x, e + dy * s - v, n + 0.012),
            wall.at(a - dx * s - x, b - dy * s - v, n + 0.012),
          ],
          { parent: id },
        );
      }
    }
  }
  return unit;
}
