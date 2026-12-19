/** These small vector markings are authored for the physical screen families
 * seen in the reference: rim gauges, split bank readouts, amber rail lamps,
 * a radial wheel or a long-range scope. They are never downloaded textures or
 * baked illumination. The caller clips every stroke to the actual bezel. */
type V2 = readonly [number, number];
export interface GraphicMark {
  readonly id: string;
  readonly stock: "phosphor" | "warmPhosphor" | "darkKey" | "amber";
  readonly shape: readonly V2[];
}
export function instrumentArt(
  name: string,
  finish: string,
  source: number,
  variant: number,
  lod: 0 | 1 | 2,
  aspect: number,
): readonly GraphicMark[] {
  if (lod === 2 && finish !== "lampWell") return [];
  const out: GraphicMark[] = [],
    near = lod === 0;
  // A line has a physical width on the display plane: account for its local
  // aspect ratio before computing perpendicular offsets or round dials.
  const line = (id: string, a: V2, b: V2, t: number, stock: GraphicMark["stock"] = "phosphor") => {
    const dx = (b[0] - a[0]) * aspect,
      dy = b[1] - a[1],
      l = Math.hypot(dx, dy);
    if (l < 1e-7) return;
    const px = ((-dy / l) * t) / aspect,
      py = (dx / l) * t;
    out.push({
      id,
      stock,
      shape: [
        [a[0] - px, a[1] - py],
        [b[0] - px, b[1] - py],
        [b[0] + px, b[1] + py],
        [a[0] + px, a[1] + py],
      ],
    });
  };
  const rect = (
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    stock: GraphicMark["stock"],
  ) =>
    out.push({
      id,
      stock,
      shape: [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ],
    });
  const ring = (
    id: string,
    c: V2,
    r: number,
    start: number,
    end: number,
    n: number,
    t: number,
    stock: GraphicMark["stock"] = "phosphor",
  ) => {
    const at = (q: number): V2 => [c[0] + (Math.cos(q) * r) / aspect, c[1] + Math.sin(q) * r];
    for (let i = 0; i < n; i++)
      line(
        id,
        at(start + ((end - start) * i) / n),
        at(start + ((end - start) * (i + 1)) / n),
        t,
        stock,
      );
  };
  if (finish === "lampWell") {
    // These are dark mechanical panels with little amber lenses, NOT solid
    // sheets of yellow metal. The console uses a single recessed lamp per
    // housing, the source pedestal uses a pair; the throne back has one lens.
    if (name === "back-lamp") {
      ring("diffuser", [0.5, 0.5], 0.26, 0, Math.PI * 2, lod === 0 ? 18 : 8, 0.053, "amber");
    } else {
      const tall = aspect < 1.6;
      for (const pos of name === "indicator-wells" ? [0.5] : [0.3, 0.7]) {
        if (tall) {
          const w = Math.min(0.14, 0.013 / Math.max(0.05, aspect));
          rect("diffuser", pos - w / 2, 0.13, w, 0.74, "amber");
        } else {
          const w = Math.min(0.16, 0.3 / aspect);
          rect("diffuser", pos - w / 2, 0.31, w, 0.38, "amber");
        }
      }
    }
    return out;
  }
  if (finish === "keys") {
    for (let bank = 0; bank < 3; bank++) {
      const left = 0.07 + bank * 0.31;
      rect("keyboard-bays", left, 0.15, 0.25, 0.68, "darkKey");
      for (let j = 0; j < (near ? 3 : 1); j++)
        for (let k = 0; k < (near ? 4 : 2); k++) {
          const warm = (j + k + bank) % 5 === 0;
          rect(
            "keys",
            left + 0.025 + k * (near ? 0.05 : 0.12),
            0.2 + j * 0.12,
            0.028,
            0.052,
            warm ? "warmPhosphor" : "phosphor",
          );
        }
    }
    return out;
  }
  const thick = near ? 0.011 : 0.015;
  if (finish === "scope") {
    // The outboard overhead screens alternate a circular sweep and a pair
    // of calibration bars. They share the case, never the displayed layout.
    for (const x of [0.045, 0.94]) line("guides", [x, 0.09], [x, 0.9], 0.009);
    if (variant === 30) {
      for (const r of near ? [0.17, 0.3, 0.42] : [0.34])
        ring(
          "radial-marks",
          [0.52, 0.5],
          r,
          0.12,
          2 * Math.PI - 0.14,
          near ? 22 : 14,
          thick * 0.65,
        );
      line("sweep", [0.52, 0.5], [0.67, 0.82], thick, "warmPhosphor");
      if (near)
        for (const [x, y] of [
          [0.27, 0.64],
          [0.51, 0.31],
          [0.67, 0.45],
          [0.63, 0.69],
        ] as const)
          rect("scope-returns", x, y, 0.013, 0.024, "warmPhosphor");
    } else {
      for (const x of [0.17, 0.83]) {
        rect("channel-bars", x - 0.014, 0.15, 0.028, 0.7, "warmPhosphor");
        for (let i = 0; i < (near ? 8 : 4); i++)
          line(
            "channel-ticks",
            [x - 0.03, 0.19 + i * (near ? 0.09 : 0.18)],
            [x + 0.03, 0.19 + i * (near ? 0.09 : 0.18)],
            0.009,
          );
      }
      line("datum", [0.29, 0.49], [0.71, 0.49], 0.01);
    }
    return out;
  }
  if (name === "lower-screen") {
    line("horizon", [0.13, 0.37], [0.86, 0.37], thick);
    return out;
  }
  if (name === "wing-screen-l" || name === "wing-screen-r") {
    const left = name.endsWith("-l");
    if (left) {
      line("margin", [0.08, 0.18], [0.08, 0.87], thick);
      line("baseline", [0.06, 0.22], [0.9, 0.32], thick);
    } else {
      line("divider", [0.51, 0.13], [0.52, 0.9], thick);
      line("baseline", [0.06, 0.21], [0.94, 0.27], thick);
    }
    if (near) {
      line("header", [0.13, 0.79], [0.81, 0.83], 0.009);
      for (let i = 0; i < 5; i++)
        line("ticks", [0.19 + i * 0.12, 0.25], [0.19 + i * 0.12, 0.3], 0.009);
    }
    return out;
  }
  if (variant === 32 && name === "centre-screen") {
    ring("wheel", [0.5, 0.51], 0.28, 0, Math.PI * 2, near ? 18 : 9, 0.015);
    for (let i = 0; i < (near ? 10 : 4); i++) {
      const a = (i / (near ? 10 : 4)) * 2 * Math.PI;
      line(
        "spokes",
        [0.5 + (0.32 / aspect) * Math.cos(a), 0.51 + 0.32 * Math.sin(a)],
        [0.5 + (0.47 / aspect) * Math.cos(a), 0.51 + 0.47 * Math.sin(a)],
        thick,
      );
    }
  } else {
    line("upper-scale", [0.12, 0.84], [0.86, 0.84], thick);
    line("side-scale", [0.13, 0.21], [0.13, 0.84], thick);
    if (near) {
      const y = 0.37 + ((source * 5) % 4) * 0.025;
      line("scan-trace", [0.13, y], [0.38, y + 0.055], 0.007);
      line("scan-trace", [0.38, y + 0.055], [0.6, y - 0.025], 0.007);
      line("scan-trace", [0.6, y - 0.025], [0.84, y + 0.027], 0.007);
      for (let i = 0; i < 5; i++)
        line("readout-index", [0.2 + i * 0.12, 0.22], [0.2 + i * 0.12, 0.27], 0.008);
    }
  }
  return out;
}
