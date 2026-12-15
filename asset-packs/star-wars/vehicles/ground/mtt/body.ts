import type { Vec3 } from "@scenurgy/contracts";
import { emit, sides, type Kit, type Quality, type Survey } from "./sections";
import { prow } from "./front";
import { plating } from "./spine";
import { stern } from "./stern";
export { survey } from "./sections";

/** Each deck contact is a low shoe, not a dark block as tall as the
 * vehicle's clearance. The bearings share a narrow physical post up to
 * the surveyed underside; the sloping cover is a separate finish.
 * @param m - Local skin. @param id - Physical contact. @param x - Centre.
 * @param z - Along deck. @param length - Shoe length before pad controls.
 * @param height - Recess height including a short overlap into the shell. */
function foot(m: Kit, id: string, x: number, z: number, length: number, height: number) {
  const w = 1.24 * m.p.padWidth,
    d = length * m.p.padLength,
    h = height + m.p.standHeight;
  m.partId(id, "landing");
  m.box([x, 0.055, z], [w, 0.11, d], "joint", true);
  m.partId(id + ".post", "carrier");
  m.box([x, (h + 0.11) * 0.5, z], [w * 0.36, h - 0.11, d * 0.29], "strut", true);
  m.partId(id + ".cap", "collar");
  const shoe = (dx: number, dz: number, upper: boolean): Vec3 => [
    x + dx * w * (upper ? 0.265 : 0.48),
    upper ? 0.255 : 0.11,
    z + dz * d * (upper ? 0.337 : 0.48),
  ];
  // Join the four sloped edges, retaining the same silhouette at Far.
  for (const k of [-1, 1]) {
    m.face(
      "trim",
      [k, 0, 0],
      shoe(k, -1, false),
      shoe(k, 1, false),
      shoe(k, 1, true),
      shoe(k, -1, true),
    );
    m.face(
      "detail",
      [0, 0, k],
      shoe(-1, k, false),
      shoe(1, k, false),
      shoe(1, k, true),
      shoe(-1, k, true),
    );
  }
  m.face(
    "inset",
    [0, 1, 0],
    shoe(-1, -1, true),
    shoe(-1, 1, true),
    shoe(1, 1, true),
    shoe(1, -1, true),
  );
  if (m.lod === 2) return;
  m.box([x, h - 0.125, z], [w * 0.61, 0.15, d * 0.48], "dark");
  m.box([x, 0.289, z], [w * 0.46, 0.074, d * 0.46], "gloss");
  if (m.lod === 0 && m.p.standHeight > 0.22) {
    // The taller service display gets nested metallic sleeves rather than
    // stretching both the foot and its rubber toe along with the strut.
    m.partId(id + ".sleeve", "column");
    m.box(
      [x, 0.326 + m.p.standHeight * 0.235, z],
      [w * 0.437, 0.47 * m.p.standHeight, d * 0.41],
      "inset",
    );
    m.box([x, 0.326 + m.p.standHeight * 0.47, z], [w * 0.492, 0.078, d * 0.445], "gloss");
  }
}

/** @param m - Active material writer. @param ref - Once-per-recipe shape.
 * @param quality - Geometry budget; never changes dimensions or contact.
 * Every placement, including the deck composition, consumes the same drawing. */
export function body(m: Kit, ref: Survey, quality: Quality) {
  const trace = m.contact.length === 0;
  emit(m, ref);
  prow(m, ref, trace, quality);
  for (const [k, id] of sides) {
    foot(m, id + ".pad.aft", k * 1.92, -11.08, 3.66, 1.17);
    foot(m, id + ".pad.side", k * 5.42, -12.1, 2.78, 1.07);
    foot(m, id + ".pad.mid", k * 1.92, 4.6, 2.78, 1.5);
    foot(m, id + ".pad.fore", k * 1.92, 12.3, 2.78, 0.73);
  }
  plating(m, ref, quality);
  stern(m, ref, quality, trace);
}
