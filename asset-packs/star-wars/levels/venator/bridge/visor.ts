import type { Vec3 } from "@scenurgy/contracts";
import { type TowerStock, forward } from "./stock";
import type { VenatorBridgeControls as Bridge } from "./controls";

/** @param i - Zero-based bay. The first/last edge stays plumb; a shared
 * alternating displacement of interior lines makes broad and narrow brows
 * alternate without opening wedge cracks. Coordinates span the FULL opening
 * reserved in the ship's forward visor, not an image mapped onto it. */
function light(f: TowerStock, c: Bridge, i: number) {
  const id = "bridge.visor.bay." + String(i);
  const pitch = c.width / c.panes;
  const foot = c.sill,
    head = c.height - c.transom,
    H = head - foot,
    D = c.depth / 2;
  const x = (j: number, y: number) => {
    const taper = j === 0 || j === c.panes ? 0 : (j % 2 ? 1 : -1) * c.splay;
    return (j - c.panes / 2 + taper * (2 * y - 1)) * pitch;
  };
  // Coordinates u,v parameterize a trapezoid. Keep jamb thickness in
  // metres rather than UVs so narrow panes do not inherit razor-thin posts.
  const at = (u: number, v: number, z: number, inset: number): Vec3 => {
    const y = v + ((1 - 2 * v) * inset) / H;
    const a = x(i, y) + inset,
      b = x(i + 1, y) - inset;
    return [a + (b - a) * u, foot + y * H, z];
  };
  const centre = at(0.5, 0.5, D - c.glassInset, 0);
  f.name(id, "window", centre);
  // Two vertices per clipped corner. On the outer loop each pair coincides,
  // so use a *triangle* at the return rather than a zero-area second face.
  const loop = (z: number, margin: number, chamfer: number) => {
    const p = (u: number, v: number) => at(u, v, z, margin);
    return [
      p(chamfer, 0),
      p(1 - chamfer, 0),
      p(1, chamfer),
      p(1, 1 - chamfer),
      p(1 - chamfer, 1),
      p(chamfer, 1),
      p(0, 1 - chamfer),
      p(0, chamfer),
    ];
  };
  const rim = c.frame * Math.min(pitch, H);
  const outer = loop(D, 0, 0),
    inner = loop(D - 0.62, 0, 0);
  const land = loop(D, rim, 0.05),
    reveal = loop(D - 0.62, rim, 0.05);
  const gasket = loop(D - c.glassInset, rim + 0.038, 0.065);
  const behind: Vec3 = [0, 0, -1];
  for (let j = 0; j < 8; j++) {
    const k = (j + 1) % 8;
    const point = (ring: readonly Vec3[], idx: number) => {
      const p = ring[idx];
      if (!p) throw RangeError("Missing viewport corner");
      return p;
    };
    const a = point(land, j),
      b = point(land, k),
      u = point(gasket, j),
      v = point(gasket, k);
    const m = point(reveal, j),
      n = point(reveal, k);
    // The faces on either side of each aluminium member are independently
    // addressable. Inner and outer reveals meet at the same pane vertices.
    const frame = id + ".mullion." + String(j);
    if (j % 2) {
      f.faceOf(frame, "mullion", "shell", forward, point(outer, j), b, a, undefined, true);
      f.faceOf(frame, "mullion", "rib", behind, point(inner, j), m, n, undefined, true);
    } else {
      f.faceOf(frame, "mullion", "shell", forward, point(outer, j), point(outer, k), b, a, true);
      f.faceOf(frame, "mullion", "rib", behind, point(inner, j), point(inner, k), n, m, true);
    }
    const inward: Vec3 = [centre[0] - (u[0] + v[0]) / 2, centre[1] - (u[1] + v[1]) / 2, 0];
    f.faceOf(frame + ".outer", "seal", "panel", inward, a, b, v, u, true);
    f.faceOf(frame + ".inner", "seal", "panel", inward, m, n, v, u, true);
    f.faceOf(id + ".pane", "pane", "glass", behind, centre, u, v, undefined, true);
  }
}

/** @param f - Bridge writer. The stock glass cassette is 620 mm deep:
 * enough for the maximum recess, fixed behind the trim at every LOD. */
export function visor(f: TowerStock, c: Bridge) {
  const D = c.depth / 2;
  f.name("bridge.visor", "visor", [0, 0, D]);
  f.box(
    "bridge.visor.sill",
    "sill",
    "shell",
    [0, c.sill / 2, D - 0.31],
    [c.width, c.sill, 0.62],
    true,
  );
  f.box(
    "bridge.visor.head",
    "crown",
    "rib",
    [0, c.height - c.transom / 2, D - 0.31],
    [c.width, c.transom, 0.62],
    true,
  );
  // Each end of the visor is a 620 mm-deep return. Closing these two
  // exposed jambs matters for oblique views of the standalone module:
  // there is no neighbouring hull to hide an open contour.
  for (const side of [-1, 1]) {
    const x = (side * c.width) / 2;
    const y = c.height - c.transom;
    f.faceOf(
      "bridge.visor.return." + String(side),
      "jamb",
      "shell",
      [side, 0, 0],
      [x, c.sill, D - 0.62],
      [x, y, D - 0.62],
      [x, y, D],
      [x, c.sill, D],
      true,
    );
  }
  for (let i = 0; i < c.panes; i++) light(f, c, i);
}
