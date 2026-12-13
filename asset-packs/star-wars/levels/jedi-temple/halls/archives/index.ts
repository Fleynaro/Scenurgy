import type { Vec3 } from "@scenurgy/contracts";
import type { Socket } from "@scenurgy/levels-pack";
import { controls, type HallDetail } from "../controls";
import { sides, Stock, tau, type Piece } from "../kit/stock";
import { endWall, arch, blindDoor, column, windowBay } from "../kit/masonry";
import { seal } from "../kit/seal";
import { archiveStack, memorial, readingStation } from "./fittings";

export const archiveProfile = controls(
  {
    width: [20, 34, 0.1, 25, "Wall span (m)", "Scale"],
    depth: [27, 66, 0.1, 45, "Archive length (m)", "Scale"],
    height: [10.8, 16, 0.1, 12.6, "Spring height (m)", "Scale"],
    tier: [0.44, 0.55, 0.01, 0.49, "Mezzanine / height", "Section"],
    aisle: [7.8, 11.2, 0.1, 9.4, "Nave width (m)", "Section"],
    vaultRise: [3.2, 6.2, 0.1, 4.6, "Vault rise (m)", "Section"],
    divisions: [3, 11, 1, 9, "Stack pairs per floor", "Stacks"],
    stackDepth: [0.48, 0.89, 0.01, 0.78, "Rack / wing width", "Stacks"],
    shelves: [6, 17, 1, 12, "Data rows", "Stacks"],
    spines: [12, 52, 1, 39, "Crystals per row", "Stacks"],
    lit: [0, 1, 0.01, 0.68, "Illuminated fraction", "Stacks"],
    desks: [0, 4, 1, 3, "Reading stations", "Fittings"],
    deskLength: [2.2, 4, 0.1, 3.1, "Desk length (m)", "Fittings"],
    memorials: [0, 3, 1, 1, "Bust spacing · 0 off", "Fittings"],
    spindles: [5, 19, 1, 12, "Spindles per bay", "Gallery"],
    spokes: [6, 28, 1, 16, "Oculus spokes", "Vault"],
  },
  {
    wall: 0x88817b,
    trim: 0xe2d2b7,
    stone: 0x625b58,
    floor: 0xc4bca5,
    inlay: 0x79695c,
    glass: 0x315270,
    fabric: 0x4b3a39,
    coolLight: 0x66c8ff,
  },
);
type Archive = ReturnType<typeof archiveProfile.resolve>;

/** The occupied upper ring is a set of disjoint slabs. End slabs cross
 * the full nave only outside the stack array. No invisible floor in the void. */
function rail(p: Piece, length: number, count: number) {
  p.child("beam", "rail").box("trim", -length / 2, length / 2, 0.92, 1.03, -0.082, 0.082, "solid");
  p.child("shoe", "ledge").box("stone", -length / 2, length / 2, 0, 0.14, -0.11, 0.11, "solid");
  // A low-detail guardrail still stops a body even between decorative balusters.
  p.box("stone", -length / 2, length / 2, 0.14, 0.92, -0.055, 0.055, "proxy");
  const n = p.steps(count, Math.ceil(count / 1.5), Math.ceil(count / 2.5));
  for (let i = 0; i < n; i++) {
    const x = length * ((i + 0.5) / n - 0.5);
    p.child("bal" + String(i), "spindle", [x, 0, 0]).box(
      "trim",
      -0.051,
      0.051,
      0.14,
      0.92,
      -0.052,
      0.052,
    );
  }
}

/** Sweep the barrel vault on the very same angular samples as its end
 * caps. The crown also includes an actual circular rose at the far end.
 * A radial fan maps that circle against the vault boundary without a dark
 * rectangular backing or a planar wall covering the oculus. */
function vault(w: Stock, c: Archive, a: number, d: number) {
  const p = w.room.child("roof", "vault", [0, c.height, 0], 0, true);
  const n = 48;
  for (const s of sides) {
    p.child("slab" + String(s), "roof").box(
      "wall",
      s < 0 ? -c.width / 2 : a,
      s < 0 ? -a : c.width / 2,
      0,
      0.19,
      -d,
      d,
      "solid",
    );
  }
  const edge = (i: number, z: number): Vec3 => [
    a * Math.cos((Math.PI * i) / n),
    c.vaultRise * Math.sin((Math.PI * i) / n),
    z,
  ];
  const mid = c.vaultRise * 0.43,
    r = c.vaultRise * 0.305;
  for (let i = 0; i < n; i++)
    p.face("wall", edge(i, -d), edge(i + 1, -d), edge(i + 1, d), edge(i, d), "solid");
  for (const s of sides) {
    const cap = p.child("cap" + String(s), "rose", [0, 0, s * d]);
    const glass = cap.child("pane", "glazing");
    const eye = cap.child("ring", "frame", [0, 0, -s * 0.025]);
    // Walk the upper elliptical boundary then its flat baseline. Project
    // each perimeter vertex toward the centre to find the cut radius.
    const rim = (v: Vec3, k: number): Vec3 => {
      const theta = Math.atan2(v[1] - mid, v[0]);
      return [k * Math.cos(theta), mid + k * Math.sin(theta), 0];
    };
    for (let i = 0; i < 2 * n; i++) {
      const at = (j: number): Vec3 => (j <= n ? edge(j, 0) : [((2 * (j - n)) / n - 1) * a, 0, 0]);
      const v = at(i),
        u = at(i + 1);
      cap.face("wall", v, u, rim(u, r), rim(v, r), "solid");
      eye.face("bronze", rim(v, r + 0.15), rim(u, r + 0.15), rim(u, r - 0.06), rim(v, r - 0.06));
      glass.face("glass", [0, mid, 0], rim(v, r), rim(u, r), undefined, "solid");
    }
    const spokes = cap.child("tracery", "spoke", [0, mid, -s * 0.04]);
    for (let i = 0; i < c.spokes; i++) {
      const t = (i * tau) / c.spokes,
        dx = Math.cos(t),
        dy = Math.sin(t);
      const point = (k: number, delta: number): Vec3 => [
        k * dx - delta * dy,
        k * dy + delta * dx,
        0,
      ];
      spokes.face(
        "gold",
        point(0.12 * r, -0.026),
        point(r, -0.026),
        point(r, 0.026),
        point(0.12 * r, 0.026),
      );
      spokes.face("cool", [0, 0, 0], point(0.13 * r, 0), [
        0.13 * r * Math.cos(t + tau / c.spokes),
        0.13 * r * Math.sin(t + tau / c.spokes),
        0,
      ]);
    }
  }
}

/** One separately buildable archive room, in local metres. The lower
 * entry remains free even when adding all allowed desks. The upper entry
 * exists over a real landing; it is not a claim of internal stair access. */
export async function buildJediArchives(lod: HallDetail = 0, edits: Partial<Archive> = {}) {
  const c = archiveProfile.resolve({ ...edits, lod });
  const w = new Stock(c, lod),
    sockets: Socket[] = [];
  const x = c.width / 2,
    d = c.depth / 2,
    a = c.aisle / 2,
    t = c.height * c.tier;
  const margin = 3.35,
    pitch = (c.depth - 2 * margin) / (c.divisions - 1),
    wing = x - a;
  const span = (wing - 1.35) * c.stackDepth,
    inner = a + 1.12;
  const deck = w.room.child("floor", "pavement");
  deck.box("floor", -x, x, -0.24, 0, -d, d, "solid");
  endWall(w, sockets, -1, [0, t]);
  const rear = endWall(w, sockets, 1, c.rearExit ? [0] : [], t + 0.02);
  // The three high windows continue beyond the barrel shoulders as
  // blind stone wings. They are not passage sockets.
  const pitchGlass = a * 0.66,
    upperH = c.height - t - 0.02;
  for (const side of [-1, 0, 1]) {
    const bay = rear.child("lancet" + String(side), "clerestory", [side * pitchGlass, t + 0.02, 0]);
    const rad = pitchGlass * (side ? 0.24 : 0.36),
      sill = upperH * 0.24;
    windowBay(bay, pitchGlass, upperH, sill, upperH * (side ? 0.59 : 0.72), rad, upperH * 0.22, 2);
    if (lod < 2)
      bay
        .child("mullion", "frame")
        .box("bronze", -0.036, 0.036, sill, upperH * (side ? 0.81 : 0.94), 0.1, 0.29);
  }
  for (const s of sides) {
    rear.box(
      "wall",
      s < 0 ? -x : pitchGlass * 1.5,
      s < 0 ? -pitchGlass * 1.5 : x,
      t + 0.02,
      c.height,
      0,
      0.23,
      "solid",
    );
    blindDoor(rear.child("door" + String(s), "door", [s * 3.35, 0, 0.245]), 0.98, 3.06);
    const side = w.room.child("side" + String(s), "wall", [s * x, 0, 0], (-s * Math.PI) / 2, s > 0);
    side.box("wall", -d, d, 0, c.height, 0, 0.16, "solid");
    for (let i = 0; i < c.divisions; i++) {
      const z = -d + margin + i * pitch;
      const pilaster = side.child("trim" + String(i), "frame", [z, 0, 0.16]);
      pilaster.box("trim", -0.09, 0.09, 0, c.height, 0, 0.18);
      for (const j of [0, t]) {
        const lamp = pilaster.child(j ? "up" : "down", "sconce", [0, j + 2.21, 0.18]);
        lamp.box("bronze", -0.18, 0.18, 0, 0.12, 0, 0.32);
        lamp.child("lens", "lamp").box("light", -0.14, 0.14, 0.12, 0.34, 0, 0.25);
      }
    }
    const gallery = w.room.child("walk" + String(s), "gallery", [s * a, t, 0], (-s * Math.PI) / 2);
    gallery.box("floor", -d, d, -0.51, 0, -wing, 0, "solid");
    gallery.child("mould", "ledge").box("stone", -d, d, -0.65, -0.1, 0, 0.13);
    gallery.child("gilt", "inlay").box("gold", -d, d, -0.47, -0.4, 0.13, 0.18);
    const cross = w.room.child(
      "cross" + String(s),
      "landing",
      [0, t, s * (d - 1.12)],
      s > 0 ? Math.PI : 0,
    );
    cross.box("floor", -a, a, -0.51, 0, -1.12, 1.12, "solid");
    rail(cross.child("guard", "rail", [0, 0, 1.02]), 2 * a, 2 * c.spindles);
    const edge = d - 2.24;
    for (let i = 0; i < c.divisions - 1; i++) {
      const z = -edge + ((i + 0.5) * 2 * edge) / (c.divisions - 1);
      rail(
        gallery.child("r" + String(i), "rail", [z, 0, -0.07]),
        (2 * edge) / (c.divisions - 1),
        c.spindles,
      );
    }
  }
  const path = deck.child("path", "runner");
  path.tile("inset", -1.95, 1.95, -d + 0.62, d - 0.62);
  path.tile("stone", -1.83, 1.83, -d + 0.63, d - 0.63, 0.008);
  for (let i = 0; i < c.divisions; i++) {
    const z = -d + margin + i * pitch;
    const id = "bay" + String(i);
    const beam = w.room.child(id, "rib", [0, c.height, z - 0.22], 0, true);
    arch(beam, "trim", a - 0.19, c.vaultRise - 0.19, 0.19, 0.44, 48);
    if (!lod)
      arch(
        beam.child("band", "inlay", [0, 0, 0.036]),
        "bronze",
        a - 0.22,
        c.vaultRise - 0.22,
        0.035,
        0.046,
        48,
      );
    path.child("seam" + String(i), "joint").tile("inset", -a, a, z - 0.04, z + 0.04, 0.012);
    for (const s of sides) {
      const key = id + "-" + String(s);
      const columnX = s * (a + 0.13);
      const floor = deck.child(key, "structure", [columnX, 0, z]);
      const half = pitch * 0.24;
      floor
        .child("slab", "inlay")
        .tile("inset", s < 0 ? 0.35 - wing : -1.32, s < 0 ? 1.32 : wing - 0.35, -half, half);
      for (const j of [0, 1]) {
        const h = j ? c.height - t : t - 0.51;
        const owner = j ? w.room.child("high-" + key, "gallery", [columnX, t, z]) : floor;
        const offset = s * (inner + span / 2) - columnX;
        archiveStack(
          owner.mount("shelf", "stack", [offset, 0, 0], 0, 3500),
          span,
          h - 0.07,
          c.shelves,
          c.spines,
          c.lit,
          c.seed + i * 193 + j * 11 + s * 37,
        );
        column(owner.mount("pier", "column", [0, 0, 0], 0, 12000), h, 0.302, "shade", 10);
        // Tapered corbels carry the cantilevered edge towards the nave.
        // The large face sits on the side of the black shaft, not in it.
        const brace = owner.child("corbel", "cheek", [0, h, 0], s < 0 ? 0 : Math.PI);
        for (const edge of sides)
          brace.face(
            "wall",
            [0, -1.27, edge * 0.22],
            [0.77, -0.26, edge * 0.22],
            [0.77, 0, edge * 0.22],
            [0, 0, edge * 0.22],
          );
        brace.face(
          "trim",
          [0, -1.27, 0.22],
          [0.77, -0.26, 0.22],
          [0.77, -0.26, -0.22],
          [0, -1.27, -0.22],
        );
        brace.box("wall", 0, 0.79, -0.26, 0, -0.23, 0.23);
        if (!j && c.memorials && i % c.memorials === 0)
          memorial(owner.mount("mem", "plinth", [-s * 0.74, 0, 0], (-s * Math.PI) / 2), 1.14);
      }
    }
  }
  for (let i = 0; i < c.desks; i++) {
    const z = (c.depth - 4.6) * ((i + 0.5) / c.desks - 0.5);
    readingStation(deck.mount("desk" + String(i), "desk", [0, 0, z]), c.deskLength);
  }
  vault(w, c, a, d);
  return seal(w, sockets);
}
