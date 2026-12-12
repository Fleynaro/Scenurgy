import type { Vec3 } from "@scenurgy/contracts";
import { noise } from "./light-columns";
import { local, tau } from "./surface";
import type { Paint, HallSurface } from "./surface";

/** The 16-sided *circumscribed* interior puts two entire facets at ±Z,
 * rather than putting corners on the approach axis. An entry 5.4 m wide
 * leaves 1.47 m for each buttress even at the 21 m minimum apothem. */
const sides = 16;
/** @param writer - Batch collector. @param i - Facet index, 0 at +X.
 * @returns Local frame (tangent, up, inward) with origin on the wall. */
function frame(writer: HallSurface, i: number) {
  const { radius } = writer.c,
    a = (i * tau) / sides,
    yaw = a + Math.PI / 2;
  const centre: Vec3 = [radius * Math.cos(a), 0, radius * Math.sin(a)];
  const at = (x: number, y: number, z: number) => local(centre, yaw, x, y, z);
  const box = (
    id: string,
    paint: Paint,
    x: number,
    y: number,
    z: number,
    size: Vec3,
    solid = false,
    shift: readonly [number, number] = [0, 0],
  ) => {
    writer.box(id, paint, at(x, y, z), size, yaw, solid, shift);
  };
  const face = (
    id: string,
    paint: Paint,
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z: number,
    solid = false,
  ) => {
    writer.face(id, paint, at(x0, y0, z), at(x1, y0, z), at(x1, y1, z), at(x0, y1, z), solid);
  };
  return { at, box, face, half: radius * Math.tan(Math.PI / sides) };
}
type Bay = ReturnType<typeof frame>;
/** @param w - Mesh and optical writer. @param f - Oriented bay frame.
 * @param i - Stable facet address. @param portal - Keep the central bay
 * completely open above the sill. @returns Steel cooling panels and
 * segmented cabinets. Relief never substitutes for structural contact.
 * A light bank is one fixture; separate rows retain separate optical IDs. */
function panels(w: HallSurface, f: Bay, i: number, portal: boolean) {
  const { lod, c } = w,
    { half, box, face } = f;
  const width = (2 * half) / c.subdivisions,
    span = c.height,
    id = "bay." + String(i);
  // Dark girdle defines the through-deck datum, with no upward-facing lip
  // above y=0. The join does not build a phantom door across the opening.
  box(id + ".belt", "rib", 0, -0.37, 0.23, [2 * half, 0.72, 0.46]);
  if (!portal) {
    box(id + ".spine", "rib", 0, span / 2, 0.15, [0.34, span, 0.3]);
    for (const s of [-1, 1])
      box(id + ".edge." + String(s), "navy", s * (half - 0.16), span / 2, 0.09, [0.27, span, 0.18]);
  }
  for (let j = 0; j < c.subdivisions; j++) {
    const x = (j + 0.5) * width - half,
      key = id + ".panel." + String(j);
    if (!portal) {
      face(key + ".insert", "plate", x - width * 0.46, x + width * 0.46, 0.4, span - 0.52, 0.035);
      if (lod !== 2) {
        const x0 = x + 0.3 * width;
        box(key + ".seam", "navy", x0, span / 2, 0.075, [width * 0.032, span - 0.6, 0.08]);
        face(
          key + ".shield",
          "navy",
          x0 - width * 0.52,
          x0 - 0.04 * width,
          0.78,
          span * 0.42,
          0.055,
        );
        face(
          key + ".slot",
          "recess",
          x0 - width * 0.27,
          x0 - 0.1 * width,
          span * 0.63,
          span * 0.93,
          0.06,
        );
        if (noise(c.seed + 61 * i + 3 * j) < c.litFraction)
          face(
            key + ".signal",
            "pale",
            x0 - width * 0.24,
            x0 - 0.13 * width,
            span * 0.65,
            span * 0.65 + 0.075,
            0.09,
          );
      }
    }
    if (lod === 2 && j % 2) continue;
    // Repeated lower rack sections keep the vertical dimension legible from
    // any deck. Count scales with pit depth, not with camera position.
    const banks = lod === 2 ? 1 : Math.max(1, Math.floor(c.depth / 13));
    for (let k = 0; k < banks; k++) {
      const y = -0.76 - k * 13,
        b = key + ".rack." + String(k);
      box(b + ".shell", "cabinet", x, y - 2.34, 0.095, [width * 0.67, 4.68, 0.19]);
      face(b + ".recess", "navy", x - width * 0.24, x + width * 0.24, y - 4.12, y - 0.53, 0.195);
      if (lod === 2) continue;
      box(b + ".hood", "lip", x, y - 0.28, 0.19, [width * 0.79, 0.52, 0.24], false, [0, 0.18]);
      for (const sign of [-1, 1]) {
        const key = b + ".edge." + String(sign);
        box(key + ".rail", "lip", x + width * 0.3 * sign, y - 2.55, 0.21, [0.068, 4.2, 0.05]);
        box(key + ".pilot", "pearl", x + width * 0.3 * sign, y - 4.26, 0.24, [0.065, 0.17, 0.02]);
      }
      const rows = lod === 0 ? 4 : 1;
      for (let row = 0; row < rows; row++) {
        const label = b + ".lamps." + String(row);
        for (let col = 0; col < 8; col++) {
          if (noise(c.seed + 391 * i + 107 * j + 433 * k + 13 * row + col) >= c.litFraction)
            continue;
          const cx = x + width * 0.059 * (col - 3.5),
            cy = y - 0.89 - 0.23 * row;
          face(
            label,
            "pearl",
            cx - width * 0.017,
            cx + width * 0.017,
            cy - 0.063,
            cy + 0.063,
            0.216,
          );
        }
      }
      if (lod === 0)
        for (let pulse = 0; pulse < 5; pulse++) {
          const y0 = y - 6.12 - 1.3 * pulse;
          if (y0 < -c.depth + 0.32) continue;
          const x0 = x + width * (noise(c.seed + 97 * i + 127 * k + j * 11 + pulse) - 0.5) * 0.8;
          if (noise(c.seed + 451 * i + 113 * k + j * 13 + pulse) < c.litFraction)
            face(
              b + ".pilot." + String(pulse),
              "pale",
              x0 - 0.04,
              x0 + 0.04,
              y0 - 0.06,
              y0 + 0.06,
              0.05,
            );
        }
    }
    if (lod === 0)
      box(key + ".post", "rib", x + width * 0.44, -(c.depth + 1) / 2, 0.105, [
        0.14,
        c.depth - 1,
        0.21,
      ]);
  }
}
/** @param w - Mesh writer. @param f - Tangent plane. @param i - Bay index.
 * @returns A continuous dark drum with bright longitudinal vanes and
 * contrasting circumferential collars, like the reference's silver stacks.
 * Keep the core fixed at every detail so the contact digest remains stable. */
function stack(w: HallSurface, f: Bay, i: number) {
  const { c, lod } = w,
    [x, , z] = f.at(0, 0, 1.59),
    r = 1.46,
    id = "stack." + String(i);
  w.tube(
    id + ".drum",
    lod === 2 ? "aluminum" : "recess",
    x,
    z,
    -c.depth,
    c.height,
    r,
    20,
    false,
    true,
  );
  if (lod < 2) {
    const count = lod === 0 ? 28 : 16;
    for (let k = 0; k < count; k++) {
      const a = (tau * k) / count,
        p = r + 0.03;
      w.box(
        id + ".blade." + String(k),
        "silver",
        [x + p * Math.cos(a), (c.height - c.depth) / 2, z + p * Math.sin(a)],
        [0.105, c.height + c.depth, ((p * tau) / count) * 0.73],
        a,
      );
    }
  }
  const bands = Math.floor((c.depth + c.height) / c.rackPitch);
  for (let k = 1; k < bands; k++) {
    if (lod === 2 && k % 2) continue;
    const y = -c.depth + (k * (c.depth + c.height)) / bands,
      key = id + ".band." + String(k);
    w.tube(
      key + ".strap",
      k % 2 ? "rib" : "navy",
      x,
      z,
      y - 0.14,
      y + 0.14,
      r + 0.105,
      lod === 0 ? 28 : 16,
      false,
    );
    if (lod === 0)
      for (const s of [-1, 1])
        w.tube(
          key + ".bead." + String(s),
          "aluminum",
          x,
          z,
          y + s * 0.14 - 0.025,
          y + s * 0.14 + 0.025,
          r + 0.12,
          28,
          false,
        );
  }
}
/** @param w - Mesh writer. @param f - Wall tangent. @param entry - Warm
 * vestibule or opposite steel throat. @returns Genuine negative space up to
 * the soffit. The jamb reveals and the inner ends of their vents are offset
 * from the native Levels end plane, never overlapping the entry sweep. */
function gate(w: HallSurface, f: Bay, entry: boolean) {
  const { c, lod } = w,
    { box, face, half } = f,
    a = c.portalWidth / 2,
    h = c.portalHeight;
  const id = entry ? "entry" : "exit",
    surround = entry ? "ochre" : "aluminum",
    wj = half - a;
  // Lintel, left and right cheek. Nothing spans the window from y=0 to h.
  face(id + ".header", entry ? "ochre" : "plate", -half, half, h, c.height, 0, true);
  face(id + ".left", surround, -half, -a, 0, h, 0, true);
  face(id + ".right", surround, a, half, 0, h, 0, true);
  box(id + ".lintel", surround, 0, h + 0.29, 0.32, [2 * a + 1.4, 0.58, 0.64], true);
  if (entry) {
    // The upper entrance is stone up to the sloped shoulders. This tapered
    // steel infill carves the distinctive silhouette without occluding the cut.
    for (const side of [-1, 1]) {
      const corner = Math.max(h + 0.8, c.height * 0.49),
        x = half * side;
      const head = f.at(x * 0.49, c.height, 0.023),
        edge = f.at(x, c.height, 0.023),
        base = f.at(x, corner, 0.023);
      if (side < 0) w.face(id + ".shoulder.l", "plate", base, head, edge);
      else w.face(id + ".shoulder.r", "plate", base, edge, head);
    }
  }
  if (entry && lod === 0) {
    // Shallow mortar joints are a chart on the wall, not a second stone
    // surface. Odd courses are offset by half an ashlar block.
    for (let k = 1; h + 0.69 * k < c.height; k++) {
      const y = h + 0.69 * k,
        l = id + ".course." + String(k);
      face(l + ".bed", "mortar", -half, half, y, y + 0.014, 0.018);
      for (let n = 0; n < 5; n++) {
        const x = half * ((n + (k % 2) * 0.5) * 0.4 - 1);
        face(l + ".joint." + String(n), "mortar", x, x + 0.014, y - 0.69, y, 0.018);
      }
    }
  }
  for (const s of [-1, 1]) {
    const name = id + (s === 1 ? ".r" : ".l"),
      shoulder = Math.min(wj * 0.65, 1.45);
    // Shear the broad outer blocks away from the door axis at the top. The
    // inner jamb remains at x=±a, so a taller doorway cannot shrink its span.
    box(name + ".jamb", surround, s * (a + 0.17), h / 2, 0.295, [0.34, h, 0.59], true);
    if (!entry) {
      box(name + ".stop", "rib", s * (a + 0.49), 0.88, 0.29, [0.58, 1.76, 0.58], true);
      for (let k = 0; k < 3; k++)
        box(
          name + ".beacon." + String(k),
          "red",
          s * (a + 0.49),
          0.29 + k * 0.49,
          0.59,
          [0.12, 0.135, 0.05],
        );
      if (lod < 2)
        for (let row = 0; row < 5; row++) {
          // Flanking witness lamps climb the far wall but never close the cut.
          const y = h + 0.77 + row * 1.38;
          if (y + 0.16 < c.height)
            box(
              name + ".signal." + String(row),
              "pearl",
              s * (a + 0.42),
              y,
              0.16,
              [0.45, 0.082, 0.08],
            );
        }
      continue;
    }
    const centerX = s * (a + 0.34 + shoulder / 2),
      width = shoulder - 0.09;
    box(name + ".pier", "ochre", centerX, 0.49 * h, 0.77, [width, 0.98 * h, 1.4], true, [
      s * 0.4,
      -0.72,
    ]);
    box(name + ".base", "ochre", centerX - 0.2 * s, 0.19, 1.02, [width + 0.22, 0.38, 1.83], true);
    box(name + ".inlay", "rib", s * (a + 0.155), 0.31 * h, 0.62, [0.22, h * 0.59, 0.1]);
    box(name + ".strip", "pearl", s * (a + 0.155), 0.31 * h, 0.678, [0.105, h * 0.45, 0.035]);
    // The door-side reveal is also seen from *inside* the incoming run.
    // A tapered vent embedded here gives the close view its own distinct
    // silhouette. Its narrowest inward face is still outside x=±a.
    box(name + ".reveal", "ochre", s * (a + 0.34), h * 0.45, 0.79, [0.38, 0.9 * h, 0.91], true, [
      s * 0.26,
      -0.14,
    ]);
    if (lod !== 2) {
      // Nine-centimetre projected fins bank away from the opening. Using
      // local XZ for this face would put the grille on the back of the pier.
      const panelY = 0.59 * h,
        depth = 0.57,
        slope = 0.26 / (h * 0.9);
      const sb = (y: number) => s * (a + 0.149 + slope * (y - h * 0.45));
      box(name + ".recess", "recess", sb(panelY), panelY, 0.868, [0.021, 0.29 * h, depth], false, [
        s * slope * 0.29 * h,
        0,
      ]);
      for (let j = 0; j < 4; j++) {
        const fy = panelY + h * 0.061 * (j - 1.5);
        box(
          name + ".vane." + String(j),
          "silver",
          sb(fy) - s * 0.058,
          fy,
          0.868,
          [0.12, 0.029 * h, depth * 0.97],
          false,
          [s * 0.03, 0],
        );
      }
      for (let k = 1; k < 6; k++) {
        const y = k * h * 0.14;
        box(name + ".bed." + String(k), "mortar", sb(y), y, 0.813, [0.009, 0.012, 0.84], false, [
          s * slope * 0.012,
          0,
        ]);
      }
      // The fins follow the same sloped front plane as the buttress; no
      // floating horizontal bars when portal height changes.
      const fins = lod === 0 ? 5 : 3,
        ventH = 0.22 * h;
      for (let k = 0; k < fins; k++) {
        const t = 0.59 + ((k + 0.5) * ventH) / (0.98 * h * fins);
        box(
          name + ".vent." + String(k),
          "silver",
          centerX + s * 0.4 * (t - 0.5),
          h * 0.98 * t,
          1.47 - 0.72 * (t - 0.5),
          [width * 0.63, (ventH * 0.52) / fins, 0.24],
        );
      }
      box(name + ".flute", "rib", s * (half - 0.13), h * 0.95, 0.23, [0.19, 1.9 * h, 0.46]);
      if (lod === 0)
        for (let k = 0; k < 12; k++)
          box(
            name + ".grille." + String(k),
            "silver",
            s * (half - 0.13),
            h * (0.1 + 0.15 * k),
            0.465,
            [0.14, h * 0.11, 0.02],
          );
    }
  }
}
/** @param w - Hall-local owner. @returns Floor and ceiling caps, structural
 * contact, recessed wall panels, both door cuts and anchored stacks. */
export function perimeter(w: HallSurface) {
  const { c } = w;
  for (let i = 0; i < sides; i++) {
    const f = frame(w, i),
      id = "bay." + String(i),
      { at, half, face } = f;
    // Separate exhibition layer: remove entire forward bays, not random
    // faces near the camera. Both real doorways remain inspectable.
    const inlet = i === 12,
      outlet = i === 4,
      through = inlet || outlet;
    w.section = through
      ? inlet
        ? "hall.entry"
        : "hall.exit"
      : i <= 6 || i >= 15
        ? "hall.front"
        : "hall.perimeter";
    face(id + ".well", "navy", -half, half, -c.depth, 0, 0, true);
    if (through) gate(w, f, inlet);
    else face(id + ".wall", "recess", -half, half, 0, c.height, 0, true);
    panels(w, f, i, through);
    if ((c.stacks >= 2 && (i === 2 || i === 10)) || (c.stacks === 4 && (i === 6 || i === 14)))
      stack(w, f, i);
    w.section = "hall.sump";
    w.face(
      id + ".base",
      "recess",
      [0, -c.depth, 0],
      at(half, -c.depth, 0),
      at(-half, -c.depth, 0),
      undefined,
      true,
    );
    w.section = "hall.roof";
    w.face(
      id + ".roof",
      "navy",
      [0, c.height, 0],
      at(-half, c.height, 0),
      at(half, c.height, 0),
      undefined,
      true,
    );
  }
}
