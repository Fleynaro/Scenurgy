import type { GalleryCameraLocation } from "@scenurgy/asset-sdk";
import { lining } from "../interiors/lining";
import { arch, Bay, type Site } from "./stonework";
import type { Church } from "./parameters";

/** @param e - Plane shared with the gallery. @param id - Stable grouping path.
 * @param parent - Room owner. @param span - Width of supporting wall.
 * @param h - Wall height. @param neck - Clear link width before wall returns.
 * @returns Nothing. Keep the high portion of the wall above a lower connector. */
export function through(e: Bay, id: string, parent: string, span: number, h: number, neck = span) {
  e.d.group(id, "Vestibule", e.origin, parent);
  lining(
    e,
    id,
    span,
    h,
    0.28,
    [{ x: 0, y: 0, w: Math.min(3.6, neck - 0.78), h: Math.min(2.35, h - 0.28) }],
    "light",
  );
}

/** @param s - Current stonework and ornament tier. @param id - Rectangular body.
 * @param x - Body centre X. @param z - Body centre Z. @param w - Cross span.
 * @param l - Longitudinal length. @param h - Height above the common plinth.
 * @returns Nothing. Draw an open processional aisle, a pair of pier arcades
 * where the clear width allows, and a mineral ceiling under each roof. */
export function sanctuary(
  s: Site,
  id: string,
  x: number,
  z: number,
  w: number,
  l: number,
  h: number,
) {
  const { d, p, q } = s,
    base = p.plinth;
  const opts = { parent: id, solid: true };
  d.box(id + ".soffit", "RoofDeck", "light", [x, base + h - 0.08, z], [w, 0.16, l], opts);
  const run = Math.min(w * 0.42, 4.6);
  // The contrasting centre pavement acts as one course on top of grade.
  // Split the edge inlay out from the body to avoid coplanar finish faces.
  d.box(id + ".aisle", "FloorSlab", "stone", [x, base + 0.009, z], [run, 0.018, l], opts);
  if (q)
    for (const sign of [-1, 1]) {
      d.box(
        id + ".border" + String(sign),
        "Skirting",
        "accent",
        [x + sign * (run / 2 + 0.065), base + 0.008, z],
        [0.13, 0.016, l],
        { parent: id },
      );
    }
  if (w < 8.5 || l < 7 || h < 4.2) return;
  const count = Math.max(2, Math.min(p.sideBays + 1, Math.floor(l / 3)));
  const spacing = (l - 3.4) / (count - 1),
    thick = Math.min(0.93, w * 0.051, spacing * 0.24);
  const radius = (spacing - thick) / 2,
    rise = Math.min(radius, h * 0.24),
    spring = h - rise - 0.42;
  for (const sign of [-1, 1]) {
    const u = x + sign * w * 0.245;
    for (let i = 0; i < count; i++) {
      const v = z + (i - (count - 1) / 2) * spacing,
        key = id + ".aisle" + String(sign) + ".pier" + String(i);
      d.box(key, "Column", "light", [u, base + (h - 0.16) / 2, v], [thick, h - 0.16, thick], opts);
      if (q) {
        d.box(
          key + ".foot",
          "Coping",
          "stone",
          [u, base + 0.17, v],
          [thick + 0.19, 0.34, thick + 0.19],
          { parent: key },
        );
        d.box(
          key + ".cap",
          "Capital",
          "stone",
          [u, base + spring - 0.13, v],
          [thick + 0.16, 0.26, thick + 0.16],
          { parent: key },
        );
      }
      if (sign === 1) {
        // A transverse stone rib runs across the nave to the opposite
        // pier. Keep it high enough for the processional path on short walls.
        const radius = w * 0.245 - thick / 2,
          rise = Math.min(radius, (h - 2.65) * 0.64);
        const rib = new Bay(d, [x, base + h - rise - 0.33, v]);
        arch(
          s,
          rib,
          id,
          key + ".transverse",
          "VaultPanel",
          "stone",
          radius,
          rise,
          thick / 2,
          0.22,
          p.ogive,
          thick,
        );
        if (q)
          arch(
            s,
            rib,
            id,
            key + ".inlay",
            "VaultPanel",
            "accent",
            radius + 0.05,
            rise + 0.05,
            thick / 2 + 0.009,
            0.064,
            p.ogive,
          );
      }
      if (i + 1 === count) continue;
      // Both intrados and extrados span the true gap between columns.
      const e = new Bay(d, [u, base + spring, v + spacing / 2], Math.PI / 2);
      arch(
        s,
        e,
        id,
        key + ".vault",
        "VaultPanel",
        "light",
        radius,
        rise,
        thick / 2,
        0.21,
        p.ogive,
        thick,
      );
      d.box(
        key + ".tie",
        "Coping",
        "light",
        [u, base + h - 0.285, v + spacing / 2],
        [thick, 0.25, spacing - thick],
        opts,
      );
    }
  }
}

/** @param p - Measured nave. @returns Axial view and the return to the entrance. */
export function views(p: Church): readonly GalleryCameraLocation[] {
  const y = p.plinth + 1.6,
    z = p.depth / 2 - 0.81;
  return [
    {
      id: "nave",
      label: "Nave",
      description: "Central processional aisle",
      eye: [0, y, z],
      target: [0, y + p.height * 0.16, -z],
      fov: 1.36,
      owners: ["nave.aisle"],
    },
    {
      id: "return",
      label: "West end",
      description: "Return from the sanctuary",
      eye: [p.width * 0.1, y, -z],
      target: [0, y + p.height * 0.07, z],
      fov: 1.35,
      owners: ["nave.soffit"],
    },
  ];
}

/** @param p - Fitted nave. @param index - Signed apse number about the centre.
 * @returns A through opening only for an apse deep and tall enough for a person.
 * The outermost edge of the opening stays within the curved return. */
export function apseDoor(p: Church, index: number) {
  const pitch = (p.width * p.apseSpan) / (2 * p.apsePairs + 1);
  const r = pitch * (index === 0 ? 0.51 : 0.47),
    h = p.height * p.apseHeight * (index === 0 ? 1 : 0.84);
  if (!p.interior || r < 0.86 || r * p.apseRun < 1.05 || h < 2.32) return;
  return { x: index * pitch, y: 0, w: 1.26 * r, h: Math.min(h - 0.38, Math.max(2.04, h * 0.72)) };
}
