import type { Elevation, Opening } from "./wall";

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
  U: "AJNLC",
  V: "ANC",
  W: "AMHOC",
  X: "AO MC",
  Y: "AHC HN",
  Z: "ACMO",
};

/** @param wall - Exterior face with a designated entrance.
 * @param door - Clear opening fixing the horizontal sign axis.
 * @param n - Forward face of the canopy, or the bare wall if none was built.
 * @param y - Height of the support above the walking surface.
 * @param support - Width available for the backing plate, metres.
 * @param lit - The installed lamps still work in this seeded condition.
 * Fit the whole use label on a backing plate. Each occurrence owns its strokes.
 * Distant plates retain their physical silhouette without claiming readable text. */
export function sign(
  wall: Elevation,
  door: Opening,
  n: number,
  y: number,
  support: number,
  lit: boolean,
): void {
  const { d, p, edge, length } = wall;
  if (!p.signage) return;
  const text = p.purpose.toUpperCase();
  const id = edge.id + ".sign";
  const span = Math.min(
    support,
    door.width + 0.4 + 3 * p.signage,
    2 * Math.min(door.u, length - door.u) - 0.06,
  );
  // A nominal 0.3–0.8 m plate projects just 90 mm. At the shortest storey
  // reduce its height to clear both the soffit and a 2.25 m opening below.
  const height = Math.min(
    0.3 + 0.5 * p.signage,
    2 * (y - door.head - 0.05),
    2 * (wall.height - y - 0.025),
  );
  wall.box(
    edge.id,
    "sign",
    "Sign",
    p.abandonment > 0.8 ? "worn" : "panel",
    [door.u, y, n + 0.045],
    [span, height, 0.09],
  );
  if (d.level === 2) return;
  // Leave three units of advance per two-unit-wide letter plus a half-letter
  // margin. Limit by height as well, including the stroke extending past the grid.
  const unit = Math.min(span / (text.length * 3 + 2), height / 5.8);
  const offset = door.u - ((text.length * 3 - 1) * unit) / 2;
  const ink = lit ? "light" : "trim";
  for (let i = 0; i < text.length; i++) {
    const paths = strokes[text.charAt(i)];
    if (!paths) throw new Error("Unsupported commercial letter");
    for (const path of paths.split(" ")) {
      /** @param j - Pen station in one uninterrupted stroke.
       * @returns Centreline point in facade metres. The nominal grid counts down
       * from the cap line. The physical ordinate increases upwards. */
      function point(j: number) {
        const k = path.charCodeAt(j) - 65;
        return [
          offset + unit * (3 * i + (k % 3)),
          y + unit * (2 - Math.floor(k / 3)),
          n + 0.104,
        ] as const;
      }
      for (let j = 1; j < path.length; j++)
        wall.beam(
          id,
          "letter" + String(i),
          "SignLetter",
          ink,
          point(j - 1),
          point(j),
          unit * 0.4,
          0.028,
        );
    }
  }
  // Carry a short rule from each edge towards the title on wider signs.
  const lengthFree = offset - door.u + span / 2 - 2 * unit;
  if (lengthFree > unit && d.level === 0)
    for (const s of [-1, 1])
      wall.box(
        edge.id,
        "sign",
        "Sign",
        "accent",
        [door.u + s * ((span - lengthFree) / 2 - unit), y, n + 0.102],
        [lengthFree, unit * 0.48, 0.024],
      );
}
