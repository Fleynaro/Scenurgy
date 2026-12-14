import type { Vec3 } from "@scenurgy/contracts";
import type { Paint } from "./identity";
import type { QuartersPlan } from "./plan";
import type { Shell } from "./stock";
import { tau } from "./stock";

const down: Vec3 = [0, -1, 0];
/** @param k - Room writer. @param p - Actual outline. The roof shares the
 * very same stations as the sill, including both tangent transitions. In
 * particular we do not close the bow with an oversized rectangular slab. */
export function appendCeiling(k: Shell, p: QuartersPlan) {
  const { c, walk } = p,
    H = c.height;
  k.layer = "quarters.roof";
  k.scope("quarters.ceiling", "crown", [0, H, 0]);
  const centre: Vec3 = [0, H, 0];
  for (const [i, a] of walk.entries()) {
    const b = walk[(i + 1) % walk.length];
    if (!b) throw RangeError("Open ceiling outline");
    k.face(
      "pressure",
      "crown",
      "shade",
      centre,
      [a[0], H, a[2]],
      [b[0], H, b[2]],
      undefined,
      true,
      down,
    );
    if (k.lod !== 2) {
      const ends = (u: number, f: number): Vec3 => [
        (a[0] + u * (b[0] - a[0])) * f,
        H - 0.025,
        (a[2] + u * (b[2] - a[2])) * f,
      ];
      k.face(
        "edge." + String(i),
        "panel",
        "shell",
        ends(0.012, 0.995),
        ends(0.988, 0.995),
        ends(0.988, 0.826),
        ends(0.012, 0.826),
        false,
        down,
      );
    }
  }
  // Reserve a central crown below the fan. All forward corners are well
  // inside the innermost bow chord, even at the shortest nose setting.
  const z0 = c.aft * 0.8,
    z1 = c.shoulder + c.bowRadius * 0.485,
    z = (z0 + z1) / 2,
    L = z1 - z0;
  const w = c.halfWidth * 0.705;
  k.box("coffer", "liner", "iron", [0, H - 0.095, z], [2 * w, 0.14, L]);
  for (let i = 0; i < c.ceilingRibs; i++) {
    const s = L / c.ceilingRibs;
    k.box(
      "rib." + String(i),
      "panel",
      i % 2 ? "shade" : "shell",
      [0, H - 0.177, z0 + (i + 0.5) * s],
      [2 * w - 0.032, 0.036, s - 0.072],
    );
  }
  const spot = (id: string, x: number, Z: number, r: number, paint: Paint, drop = 0) => {
    // Concentric disks face down. Avoid stacked subpixel rings at a distance.
    for (const [name, y, R, m] of [
      ["well", 0.24, r, "ink"],
      ["lens", 0.259, r * 0.69, paint],
    ] as const) {
      if (k.lod === 2 && name === "well") continue;
      const n = k.lod === 0 ? 14 : 7;
      const point = (i: number): Vec3 => [
        x + R * Math.sin((tau * i) / n),
        H - y - drop,
        Z + R * Math.cos((tau * i) / n),
      ];
      for (let i = 0; i < n; i++)
        k.face(
          id + "." + name,
          name === "well" ? "lampWell" : "lamp",
          m,
          [x, H - y - drop, Z],
          point(i),
          point(i + 1),
          undefined,
          false,
          down,
        );
    }
  };
  k.box("keel", "circuit", "ink", [0, H - 0.211, z], [0.92, 0.059, L]);
  // Recessed round housings project below the central spine. Each has
  // separate, folded cooling vanes around the visible aperture, never a
  // stack of full cylinders or unnecessary internal end caps.
  const pitchAmber = Math.min(1.02, L / (c.roofLights + 1));
  for (let i = 0; i < c.roofLights; i++) {
    const id = "amber." + String(i),
      Z = z + (i + 0.5 - c.roofLights / 2) * pitchAmber,
      drop = 0.58;
    const n = k.lod === 0 ? 18 : 9;
    const rim = (j: number, dep: number, r: number): Vec3 => [
      r * Math.cos((tau * j) / n),
      H - 0.226 - dep,
      Z + r * Math.sin((tau * j) / n),
    ];
    for (let j = 0; j < n; j++) {
      k.face(
        id + ".can",
        "lampWell",
        j % 2 ? "iron" : "shade",
        rim(j, 0, 0.31),
        rim(j, drop, 0.26),
        rim(j + 1, drop, 0.26),
        rim(j + 1, 0, 0.31),
      );
      if (!k.lod && j % 2 === 0)
        k.box(
          id + ".fin." + String(j),
          "vent",
          "iron",
          rim(j, drop * 0.48, 0.299),
          [0.134, drop * 0.96, 0.044],
          (tau * j) / n,
        );
    }
    spot(id, 0, Z, 0.274, "ember", drop);
  }
  for (const s of [-1, 1]) {
    const x = c.rackSpacing * s,
      tag = s < 0 ? "left" : "right";
    for (let i = 0; i < c.spotCount; i++)
      spot(
        tag + ".spot." + String(i),
        w * 0.819 * s,
        z0 + ((i + 0.5) * L) / c.spotCount,
        0.206,
        "white",
      );
    if (k.lod !== 2) {
      const X = w * 0.819 * s;
      for (let i = 0; i < c.spotCount; i++) {
        const Z = z0 + ((i + 0.5) * L) / c.spotCount;
        k.box(
          tag + ".coffer." + String(i),
          "panel",
          "shell",
          [X, H - 0.204, Z],
          [w * 0.286, 0.041, L / c.spotCount - 0.048],
        );
      }
      for (const t of [-1, 1])
        k.box(
          tag + ".rim." + String(t),
          "circuit",
          "ink",
          [X + t * w * 0.146, H - 0.212, z],
          [0.036, 0.027, L],
        );
    }
    const pitch = L / c.panels;
    for (let row = 0; row < c.panels; row++) {
      const id = tag + ".group." + String(row),
        Z = z0 + (row + 0.5) * pitch,
        width = c.rackWidth;
      const f = k.lod === 0 ? 3 : k.lod === 1 ? 2 : 1,
        n = k.lod === 0 ? c.slats : k.lod === 1 ? Math.ceil(c.slats * 0.58) : 1;
      k.box(id, "grille", "ink", [x, H - 0.233, Z], [width + 0.11, 0.086, pitch * 0.928]);
      // Blue perforated strips are cheap coplanar openings over a black backing;
      // row count changes subdivision, not the position of the light bank.
      for (let j = 0; j < f; j++)
        for (let i = 0; i < n; i++) {
          const X = x + ((i + 0.5) / n - 0.5) * width,
            D = Z + ((j + 0.5) / f - 0.5) * pitch * 0.46;
          const dx = (width * (k.lod === 2 ? 0.44 : 0.276)) / n,
            dz = (pitch * (k.lod === 2 ? 0.105 : 0.125)) / f,
            y = H - 0.283;
          k.face(
            id + ".slots",
            "lamp",
            "cold",
            [X - dx, y, D - dz],
            [X + dx, y, D - dz],
            [X + dx, y, D + dz],
            [X - dx, y, D + dz],
            false,
            down,
          );
        }
      if (!k.lod)
        for (const side of [-1, 1])
          k.box(
            id + ".cap." + String(side),
            "frame",
            "pewter",
            [x + side * (width / 2 + 0.04), H - 0.251, Z],
            [0.037, 0.083, pitch * 0.891],
          );
    }
  }
}
