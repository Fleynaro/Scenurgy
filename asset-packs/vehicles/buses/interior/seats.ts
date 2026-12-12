import type { Bus, Paint, Pen, V } from "../mesh";

/** The seat owns one rectangular allocation. Its local depth axis points
 * toward the knees, which can face along the vehicle or across the aisle. */
export interface Allocation {
  /** Stable deck, bank, bay, row and column address. */ readonly id: string;
  /** Centre on the supporting floor, in section-local metres. */ readonly at: V;
  /** Width across the shoulders including any arm pads, metres. */ readonly width: number;
  /** Total depth including the reclined head restraint, metres. */ readonly run: number;
  /** Cardinal forward direction, X then Z. */ readonly facing: readonly [number, number];
  /** Adjacent row index for alternating upholstery. */ readonly row: number;
  /** A dedicated operator chair has its own dimensions and port. */ readonly driver?: boolean;
}

/** @param b - Current assembly.
 * @param a - Free, axis-aligned footprint. All offsets below are metres.
 * @returns Nothing. Register a contact datum at the actual top of the
 * cushion and use the same local basis for its proxy and every fitting. */
export function chair(b: Bus, a: Allocation): void {
  const { p } = b,
    { at, id, width: w, run, driver } = a;
  const [fx, fz] = a.facing;
  // R = (fz,0,-fx) is F turned clockwise viewed from above. R × up = F.
  // These are signed permutations, so box extents need no loose OBB fit.
  const point = (x: number, y: number, z: number): V => [
    at[0] + x * fz + z * fx,
    at[1] + y,
    at[2] + z * fz - x * fx,
  ];
  const size = (x: number, y: number, z: number): V => (fx ? [z, y, x] : [x, y, z]);
  const style = driver ? "padded" : p.seatStyle;
  const top = driver ? 0.49 : p.cushionHeight;
  const height = driver ? 0.65 : p.backHeight;
  const head = driver ? p.driverHeadrest : p.headrests;
  // The head pad is 90 mm deep. Budget that half-depth, or the frame's
  // 40 mm, plus an 8 mm setback. Limit tilt before reducing usable depth.
  const depth = Math.min(driver ? 0.42 : p.seatDepth, run - 0.065);
  const slope = Math.min(
    Math.tan(((driver ? 8 : p.seatRecline) * Math.PI) / 180),
    (run - depth - 0.055) / (height + (head ? 0.17 : 0)),
  );
  // Bias the pan forward by half the unused run. At zero rake this keeps
  // the cushion centred, at full rake it leaves space behind the back.
  const slack = run - depth - 0.055 - slope * (height + (head ? 0.17 : 0));
  const offset = (run - depth - slack) / 2;
  const centre = point(0, top, offset);
  const back = (h: number) => offset - depth / 2 - slope * h;
  const shell = style === "shell";
  const timber = style === "slatted";
  const base: Paint = timber ? "timber" : shell ? "trim" : "dash";
  const cloth: Paint = timber
    ? "timber"
    : !driver && p.seatPattern === "alternating" && a.row % 2
      ? "fabric"
      : "seat";
  const foam = style === "padded" ? 0.11 : 0.072;
  const mount = driver ? "plinth" : p.seatMount;
  const baseHeight = top - foam;
  b.add(id, "Seat", centre, [], () => {}, -1);
  b.port(id, driver ? "driver" : "seat", centre);
  // A single padded-solid proxy encloses both pan and mount. The back is
  // separately covered, including its finite displacement under rake.
  b.proxy(id, point(0, top / 2, offset), size(w, top, depth));
  const legs = mount === "legs" ? [-1, 1] : [0];
  for (const direction of legs) {
    const leg = point(direction * w * 0.34, baseHeight / 2, offset);
    const span = direction ? 0.034 : w * (mount === "plinth" ? 0.76 : 0.25);
    const length = depth * (mount === "plinth" ? 0.79 : 0.48);
    b.box(
      id + (direction < 0 ? ".left" : direction > 0 ? ".right" : ".base"),
      "SeatLeg",
      "steel",
      leg,
      size(span, baseHeight, length),
      1,
    );
  }

  /** @param m - Drawing pass.
   * @param paint - The pad surface.
   * @param z - Distance out from the backrest frame.
   * @param x - Transverse centre within the seat.
   * @param half - Half the strip width.
   * @param lo - Lower end above the seat.
   * @param hi - Upper end above the seat.
   * @returns Nothing. A bonded trim patch follows the same shear as the frame. */
  function patch(
    m: Pen,
    paint: Paint,
    z: number,
    x: number,
    half: number,
    lo: number,
    hi: number,
  ): void {
    const q = (u: number, y: number) => point(x + u * half, top + y, back(y) + z);
    m.face(paint, [fx, 0, fz], q(-1, lo), q(1, lo), q(1, hi), q(-1, hi));
  }
  const pan = point(0, top - foam / 2, offset);
  b.add(id + ".pan", "SeatCushion", pan, [cloth], (m) => {
    if (timber && m.level === 0) {
      // Five timber boards with a narrow light gap. Their underside bears
      // on both side plates. The proxy spans the intentional joints.
      for (let i = 0; i < 5; i++)
        m.box(
          cloth,
          point(0, top - foam / 2, offset + ((i - 2) * depth) / 5),
          size(w, foam, depth * 0.19),
        );
    } else m.box(cloth, pan, size(w, foam, depth));
  });
  const rest = point(0, top + height / 2, back(height / 2));
  const cover: Paint = shell || timber ? base : cloth;
  const inset: Paint = shell ? cloth : "fabric";
  const motif = driver ? "inset" : p.seatPattern;
  const decorated = !timber && (shell || motif === "inset" || motif === "stripes");
  const thickness = style === "padded" ? 0.09 : 0.065;
  b.add(id + ".back", "SeatBack", rest, decorated ? [cover, inset] : [cover], (m) => {
    // Four horizontal stations give a narrow waist, a fuller shoulder
    // and two clipped corners. Reusing each rim closes the entire shell.
    const stations =
      m.level === 0 && style !== "bench"
        ? ([
            [-0.044, 0.45],
            [height * 0.69, 0.5],
            [height * 0.91, 0.485],
            [height, 0.39],
          ] as const)
        : ([
            [-0.044, 0.5],
            [height, 0.5],
          ] as const);
    const rim = (row: readonly [number, number], u: number, v: number) =>
      point(w * row[1] * u, top + row[0], back(row[0]) + (v * thickness) / 2);
    for (const [i, s] of stations.entries()) {
      const prev = stations[i - 1];
      if (prev) {
        for (const sign of [-1, 1]) {
          m.face(
            cover,
            [fx * sign, 0, fz * sign],
            rim(prev, -1, sign),
            rim(prev, 1, sign),
            rim(s, 1, sign),
            rim(s, -1, sign),
          );
          m.face(
            cover,
            [fz * sign, 0, -fx * sign],
            rim(prev, sign, -1),
            rim(prev, sign, 1),
            rim(s, sign, 1),
            rim(s, sign, -1),
          );
        }
      }
      if (!prev || i === stations.length - 1)
        m.face(
          cover,
          [0, prev ? 1 : -1, 0],
          rim(s, -1, -1),
          rim(s, 1, -1),
          rim(s, 1, 1),
          rim(s, -1, 1),
        );
    }
    if (m.level < 2 && decorated) {
      const strips = motif === "stripes" && !shell ? 4 : 1;
      for (let i = 0; i < strips; i++)
        patch(
          m,
          inset,
          thickness / 2 + 0.002,
          w * 0.18 * (i - (strips - 1) / 2),
          w * (strips === 1 ? 0.35 : 0.046),
          0.024,
          height * 0.89,
        );
    }
    if (m.level === 0 && timber)
      for (let i = 0; i < 5; i++)
        patch(
          m,
          "timber",
          thickness / 2 + 0.004,
          0,
          w * 0.42,
          height * (0.04 + i * 0.18),
          height * (0.17 + i * 0.18),
        );
    if (m.level === 0 && shell && motif === "stripes")
      for (const sign of [-1, 1])
        patch(m, cover, thickness / 2 + 0.004, w * sign * 0.17, w * 0.027, 0.03, height * 0.86);
  });
  b.proxy(id + ".back", rest, size(w, height, thickness + height * slope));
  if (head) {
    // A short neck bridges the sheared back and a narrower, soft pad.
    const q = point(0, top + height + 0.087, back(height + 0.087));
    b.add(
      id + ".head",
      "Headrest",
      q,
      [cloth, "steel"],
      (m) => {
        m.box(cloth, q, size(w * 0.72, 0.14, 0.09));
        if (m.level === 0)
          m.beam("steel", point(0, top + height - 0.01, back(height)), q, w * 0.21, 0.022);
      },
      1,
    );
  }
  if (driver) return;
  if (p.armrests)
    for (const sign of [-1, 1]) {
      const q = point(sign * w * 0.409, top + 0.18, offset - depth * 0.12);
      b.box(
        id + (sign < 0 ? ".armL" : ".armR"),
        "Armrest",
        "dash",
        q,
        size(0.053, 0.046, depth * 0.89),
        0,
      );
    }
  if (p.seatPockets && !a.facing[0]) {
    const q = point(0, top + height * 0.32, back(height * 0.32) - thickness / 2);
    b.box(id + ".pocket", "SeatPocket", "fabric", q, size(w * 0.72, height * 0.32, 0.034), 0);
  }
  if (p.seatGrips && !head) {
    const q = point(0, top + height + 0.046, back(height));
    b.add(
      id + ".handle",
      "GrabHandle",
      q,
      ["rail"],
      (m) => {
        for (const sign of [-1, 1]) {
          const x = sign * w * 0.22;
          m.beam(
            "rail",
            point(x, top + height - 0.01, back(height)),
            point(x, top + height + 0.046, back(height)),
            0.022,
            0.022,
          );
        }
        m.box("rail", q, size(w * 0.44 + 0.022, 0.022, 0.022));
      },
      0,
    );
  }
  if (p.seatBelts) {
    const q = point(-w * 0.29, top + 0.036, back(0) + 0.071);
    b.add(
      id + ".belt",
      "SeatBelt",
      q,
      ["rubber"],
      (m) => {
        m.beam(
          "rubber",
          q,
          point(w * 0.29, top + height * 0.9, back(height * 0.9) + thickness / 2 + 0.008),
          0.04,
          0.012,
        );
      },
      0,
    );
    b.box(id + ".belt.clip", "SeatBuckle", "red", q, size(0.048, 0.06, 0.027), 0);
  }
}
