import type { Vec3 } from "@scenurgy/contracts";
import type { Finish } from "../identity";
import type { Jig, PalaceKit } from "../kit/stock";

/** An elliptic half-head between two concentric curves. +Z is the observer.
 * Unlike a scaled torus, the moulding has a flat fascia and a deep intrados.
 * @param rise - Crown height above spring. @param lip - Added radius and rise. */
export function archivolt(
  k: PalaceKit,
  f: Jig,
  id: string,
  paint: Finish,
  r: number,
  spring: number,
  rise: number,
  lip: number,
  z: number,
) {
  const n = [28, 18, 10][k.lod] ?? 10;
  const point = (i: number, dr: number, dz: number) =>
    f.p(
      (r + dr) * Math.cos((Math.PI * i) / n),
      spring + (rise + dr) * Math.sin((Math.PI * i) / n),
      z + dz,
    );
  for (let i = 0; i < n; i++) {
    const a = point(i, 0, 0),
      b = point(i, lip, 0),
      c = point(i + 1, lip, 0),
      d = point(i + 1, 0, 0);
    k.face(id, "arch", paint, a, b, c, d);
    k.face(id, "arch", paint, point(i, 0, -0.087), a, d, point(i + 1, 0, -0.087));
    k.face(id, "arch", paint, b, point(i, lip, -0.087), point(i + 1, lip, -0.087), c);
  }
}
/** @param x - Local bay half width. @param h - Top of wall. @param r - Half
 * finished opening. The actual glass spans the cut; no wall behind the pane.
 * Intrados and infill share 20 samples even when decoration is simplified. */
export function glazedBay(
  k: PalaceKit,
  f: Jig,
  id: string,
  x: number,
  h: number,
  r: number,
  sill: number,
  head: number,
  rise: number,
) {
  const c = k.c,
    spring = head - rise,
    border = Math.min(0.12, (x - r) * 0.54),
    z = 0.25;
  for (const side of [-1, 1]) {
    const lo = side < 0 ? -x : r,
      hi = side < 0 ? -r : x;
    k.box(f, id + ".jamb." + String(side), "wall", "field", lo, hi, 0, h, 0, z, true);
    k.box(
      f,
      id + ".reveal." + String(side),
      "band",
      "edge",
      side < 0 ? -r - border : r,
      side < 0 ? -r : r + border,
      sill - 0.08,
      spring,
      z,
      z + 0.13,
    );
  }
  k.box(f, id + ".dado", "wall", "field", -r, r, 0, sill, 0, z, true);
  k.box(
    f,
    id + ".sill",
    "sill",
    "edge",
    -r - border,
    r + border,
    sill - 0.12,
    sill,
    0.16,
    0.46,
    true,
  );
  const glass = (a: Vec3, b: Vec3, d: Vec3, e?: Vec3) => {
    if (c.glassOpacity > 0) k.face(id + ".pane", "glass", "glazing", a, b, d, e, true);
  };
  glass(f.p(-r, sill, 0.14), f.p(r, sill, 0.14), f.p(r, spring, 0.14), f.p(-r, spring, 0.14));
  if (rise > 0) {
    const n = 20;
    const point = (i: number, t: number, z: number) =>
      f.p(r * t * Math.cos((i * Math.PI) / n), spring + rise * t * Math.sin((i * Math.PI) / n), z);
    for (let i = 0; i < n; i++) {
      const a = point(i, 1, z),
        b = point(i + 1, 1, z),
        u = point(i, 1, 0),
        v = point(i + 1, 1, 0);
      const back = (j: number, y: number) => f.p(r * Math.cos((j * Math.PI) / n), h, y);
      k.face(id + ".crown", "spandrel", "field", b, a, back(i, z), back(i + 1, z), true);
      k.face(id + ".crown", "spandrel", "field", u, v, back(i + 1, 0), back(i, 0), true);
      k.face(id + ".intrados", "arch", "edge", u, a, b, v, true);
      glass(f.p(0, spring, 0.14), point(i, 1, 0.14), point(i + 1, 1, 0.14));
    }
    archivolt(k, f, id + ".rim", "edge", r, spring, rise, border, 0.37);
    if (k.lod < 2) {
      archivolt(k, f, id + ".bead", "gold", r + border, spring, rise + border, 0.036, 0.395);
      archivolt(k, f, id + ".fan", "edge", r * 0.55, spring, rise * 0.55, 0.065, 0.26);
      // Fanlight spokes radiate from a small boss. Start beyond its radius
      // instead of piling a stack of coincident triangles on one pixel.
      const count = 2 * c.mullions + 2;
      for (let i = 1; i < count; i++) {
        const ray = (w: number, t: number) =>
          f.p(
            r * t * Math.cos(((i + w) * Math.PI) / count),
            spring + rise * t * Math.sin(((i + w) * Math.PI) / count),
            0.223,
          );
        k.face(
          id + ".ray." + String(i),
          "mullion",
          "gold",
          ray(-0.028, 0.02),
          ray(-0.028, 1),
          ray(0.028, 1),
          ray(0.028, 0.02),
        );
      }
    }
  } else k.box(f, id + ".lintel", "lintel", "field", -r, r, spring, h, 0, z, true);
  // Every other bar is slender. A coarse representation retains the frame
  // and one upright so the room still reads as glazed behind other rooms.
  const mx = k.lod === 2 ? 1 : c.mullions,
    my = k.lod === 2 ? 1 : c.transoms;
  for (let i = 1; i <= mx; i++) {
    const t = -r + (2 * r * i) / (mx + 1),
      w = i * 2 === mx + 1 ? 0.043 : 0.017;
    k.box(
      f,
      id + ".mullion." + String(i),
      "mullion",
      "edge",
      t - w,
      t + w,
      sill,
      spring,
      0.16,
      0.247,
    );
  }
  for (let i = 1; i <= my; i++) {
    const t = sill + ((spring - sill) * i) / (my + 1),
      w = i * 2 === my + 1 ? 0.036 : 0.018;
    k.box(f, id + ".transom." + String(i), "mullion", "edge", -r, r, t - w, t + w, 0.17, 0.256);
  }
  k.box(
    f,
    id + ".spring",
    "band",
    "edge",
    -r - border,
    r + border,
    spring - 0.035,
    spring + 0.065,
    0.14,
    0.365,
  );
}
/** Dark split steel leaves, a continuous chassis and independent service
 * lights. Only for sealed bays. A declared Levels mouth never receives one. */
export function serviceDoor(k: PalaceKit, f: Jig, id: string, r: number, h: number) {
  k.box(f, id + ".frame", "door", "door", -r, r, 0, h, 0, 0.19, true);
  for (const s of [-1, 1]) {
    const q = String(s),
      x = s * (r - 0.09);
    k.box(
      f,
      id + ".leaf." + q,
      "door",
      "door",
      s < 0 ? -r + 0.15 : 0.017,
      s < 0 ? -0.017 : r - 0.15,
      0.025,
      h - 0.17,
      0.19,
      0.235,
    );
    k.box(f, id + ".jamb." + q, "band", "dark", x - 0.075, x + 0.075, 0, h, 0.19, 0.34);
    if (k.lod === 2) continue;
    for (let i = 0; i < 6; i++) {
      const y = h * (0.26 + i * 0.074);
      k.box(
        f,
        id + ".led." + q + "." + String(i),
        "signal",
        "lamp",
        x - 0.026,
        x + 0.026,
        y,
        y + 0.087,
        0.34,
        0.351,
      );
    }
    // Two bevelled straps point towards the centre, clear of the sliding seam.
    for (const v of [-1, 1]) {
      const a = s * r * 0.21,
        b = s * r * 0.73,
        H = h * 0.51,
        g = h * v * 0.27;
      k.face(
        id + ".brace." + q + "." + String(v),
        "band",
        "dark",
        f.p(a, H - 0.04, 0.24),
        f.p(b, H + g - 0.04, 0.24),
        f.p(b, H + g + 0.04, 0.24),
        f.p(a, H + 0.04, 0.24),
      );
    }
    if (k.lod === 0)
      for (const t of [-1, 1]) {
        const z = s * r * 0.71,
          y = h * (0.51 + t * 0.26);
        k.box(
          f,
          id + ".bolt." + q + "." + String(t),
          "bolt",
          "gold",
          z - 0.04,
          z + 0.04,
          y - 0.04,
          y + 0.04,
          0.24,
          0.269,
        );
      }
  }
  k.box(f, id + ".top", "lintel", "dark", -r, r, h - 0.16, h, 0.191, 0.35);
  for (let j = 0; j < 8; j++) {
    const x = (j - 3.5) * r * 0.17;
    k.box(
      f,
      id + ".signal." + String(j),
      "signal",
      "lamp",
      x - r * 0.049,
      x + r * 0.049,
      h - 0.115,
      h - 0.053,
      0.35,
      0.365,
    );
  }
}
