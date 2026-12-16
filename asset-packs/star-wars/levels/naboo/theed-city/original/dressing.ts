import { Jig, type Mason, tau } from "../kit";
import { panes, standard } from "../arcade";
import type { OriginalControls } from "./controls";
import {
  datum,
  glazingPitch,
  glazedRows,
  liftTable,
  smallerLights,
  survey,
  thresholds,
} from "./survey";
import { portal } from "./portal";

/** Moving assemblies use the same ground registration as static pieces.
 * Axis, opening, hinge origin and controller addresses do not change when
 * a movie-quality preview is replaced by a mobile budget. */
export function terminals(k: Mason, c: OriginalControls) {
  const u = c.units,
    scale = datum.units / u;
  const at = (x: number, y: number, z: number, angle = 0) =>
    survey(x, y, z, (angle * Math.PI) / 180, scale);
  for (const t of thresholds) {
    const center = at(...t.center, t.bearing);
    portal(k, {
      at: center,
      id: t.name,
      width: t.clear / u,
      height: t.tall / u,
      depth: t.thickness / u,
      leaves: t.count,
      open: c.door,
      recesses: c.relief,
      frame: c.rim,
      lamp: t.clear >= 128,
    });
  }
  const p = liftTable,
    deck = at(...p.center);
  // Horizontal transfer table. The original action trigger is not part
  // of a glTF export; the unsupported travel is intentionally not invented.
  k.box(
    deck,
    "lift.table",
    "platform",
    "bronze",
    -p.width / (u * 2),
    p.width / (u * 2),
    -p.thickness / u,
    0,
    -p.depth / (u * 2),
    p.depth / (u * 2),
    true,
  );
  for (const s of glazedRows) {
    for (const [i, offset] of glazingPitch.entries())
      panes(k, at(s.x, s.y, s.start - offset, s.face), s.name + ".light" + i, 52 / u, 196 / u);
  }
  for (const w of smallerLights)
    k.box(
      at(w.x, w.y, w.z, w.face),
      w.name,
      "pane",
      "glass",
      -w.w / (2 * u),
      w.w / (2 * u),
      0,
      w.h / u,
      -0.018,
      0.018,
      true,
    );
  // Two cloth sides in the measurement are one physical standard. The
  // shared fold writer already emits a reversible ribbon.
  for (const [i, z] of [-616, -520, -72, 24].entries())
    standard(k, at(1382, 392, z, 90), "west.flag" + i, 56 / u, 396 / u);
  for (const [i, x] of [5308, 5404].entries())
    standard(k, at(x, 260, 1472), "south.flag" + i, 56 / u, 396 / u);
}
/** A compact colonnade stock. Its drum, taper and astragal share a
 * support envelope; extra collars are decoration only. */
export function colonnette(k: Mason, f: Jig, id: string, r: number, h: number) {
  const fine = !k.c.lod && k.detail > 1;
  k.lathe(
    f,
    id + ".body",
    "pillar",
    "column",
    [
      [0, r],
      [0.11 * h, r],
      [0.13 * h, 0.86 * r],
      [0.83 * h, 0.76 * r],
      [0.9 * h, r],
      [h, r],
    ],
    8,
    true,
    fine ? (k.detail > 1.6 ? 16 : 12) : undefined,
  );
  if (k.c.lod !== 2)
    for (const [j, y] of [0.11, 0.84].entries())
      k.lathe(
        f,
        id + ".band" + j,
        "collar",
        "gold",
        [
          [h * y, r * 1.02],
          [h * (y + 0.025), r * 1.02],
        ],
        Math.max(8, k.count >> 1),
        false,
        fine ? (k.detail > 1.6 ? 16 : 12) : undefined,
      );
}
/** Five low plumes and a continuous falling veil. The crests depend on
 * the measured span. Foam is material, not baked brightness. */
export function spring(k: Mason, f: Jig, id: string, r: number, h: number) {
  const fine = !k.c.lod && k.detail > 1;
  const n = k.c.lod === 2 ? 10 : k.count * 2;
  // The true surface is a five-lobed paraboloid. Both the falling
  // derivative and the derivative of the crest affect its live highlight.
  const normal = (j: number, a: number) => {
    const t = (tau * (j % n)) / n,
      phi = t - f.yaw,
      s = 1 + 0.035 * Math.cos(5 * t);
    const radial = 2 * h * a;
    const tangent = (0.175 * radial * a * Math.sin(5 * t)) / (a * s + 0.022);
    const y = r * s,
      L = Math.hypot(radial, tangent, y);
    return [
      (radial * Math.cos(phi) - tangent * Math.sin(phi)) / L,
      y / L,
      (radial * Math.sin(phi) + tangent * Math.cos(phi)) / L,
    ] as const;
  };
  for (let i = 0; i < n; i++) {
    const sample = (j: number, a: number) => {
      const t = (tau * (j % n)) / n;
      const d = r * (a * (1 + 0.035 * Math.cos(t * 5)) + 0.022);
      return f.p(d * Math.cos(t), h * (1 - a * a), d * Math.sin(t));
    };
    const rows = k.c.lod === 2 ? 2 : fine ? 8 : 6;
    for (let j = 0; j < rows; j++) {
      const s = j / rows,
        e = (j + 1) / rows;
      k.face(
        id + ".veil",
        "spill",
        "cascade",
        sample(i, s),
        sample(i + 1, s),
        sample(i + 1, e),
        sample(i, e),
        false,
        fine ? [normal(i, s), normal(i + 1, s), normal(i + 1, e), normal(i, e)] : undefined,
      );
    }
  }
  k.lathe(
    f,
    id + ".pedestal",
    "pillar",
    "rib",
    [
      [0, 0.18 * r],
      [0.62 * h, 0.09 * r],
      [0.75 * h, 0.29 * r],
      [0.82 * h, 0.28 * r],
    ],
    12,
    true,
    fine ? (k.detail > 1.6 ? 20 : 16) : undefined,
  );
}
