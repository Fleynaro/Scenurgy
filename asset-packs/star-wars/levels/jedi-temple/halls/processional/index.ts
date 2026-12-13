import type { Socket } from "@scenurgy/levels-pack";
import { controls, type HallDetail } from "../controls";
import { endWall, column, effigy, windowBay, arch } from "../kit/masonry";
import { sides, Stock } from "../kit/stock";
import { seal } from "../kit/seal";
import { pavement, standard, votive } from "./ornament";

export const processionProfile = controls(
  {
    width: [24, 45, 0.1, 32, "Hall width (m)", "Scale"],
    depth: [29, 68, 0.1, 46, "Processional length (m)", "Scale"],
    height: [12.4, 21, 0.1, 15.4, "Ceiling (m)", "Scale"],
    upper: [4.8, 7.4, 0.1, 5.9, "Crossing lift (m)", "Walkway"],
    bridgeWidth: [7, 12, 0.1, 9.6, "Crossing width (m)", "Walkway"],
    bays: [4, 11, 1, 8, "Crossing bays", "Walkway"],
    lanes: [2, 9, 1, 5, "Floor tracery lanes", "Walkway"],
    radius: [0.42, 0.84, 0.01, 0.64, "Column radius (m)", "Columns"],
    flutes: [5, 18, 1, 11, "Column flutes", "Columns"],
    angle: [0, 1.1, 0.05, 0.75, "Sash inclination ΔY / ΔZ", "Columns"],
    windowCount: [5, 16, 1, 11, "Tall lights per side", "Clerestory"],
    windowRatio: [0.32, 0.78, 0.01, 0.71, "Light span / bay", "Clerestory"],
    fabrics: [0, 4, 1, 2, "Standard pitch · 0 off", "Hangings"],
    drop: [0.34, 0.92, 0.01, 0.78, "Banner / headroom", "Hangings"],
    widthRatio: [0.35, 0.88, 0.01, 0.72, "Banner / bay", "Hangings"],
    points: [5, 12, 1, 8, "Woven star points", "Hangings"],
    figures: [0, 3, 1, 1, "Monuments per side", "Fittings"],
    scale: [0.7, 1.15, 0.01, 0.95, "Figure / upper deck", "Fittings"],
    beacons: [0, 3, 1, 2, "Light bowl pitch · 0 off", "Fittings"],
  },
  {
    wall: 0x574b45,
    stone: 0x794333,
    trim: 0xbfa981,
    floor: 0xbe9a7a,
    inlay: 0x6d5045,
    gold: 0xe2a757,
    fabric: 0x193449,
    coolLight: 0x58e8d1,
    softLight: 0x6bdcd6,
    glass: 0x274664,
    grain: 0.46,
  },
);

/** Central crossing and lower nave are independently attachable. A clear
 * axial path on both floors is mandatory: piers, statues and luminous
 * posts are placed on flanking datums rather than in a doorway. */
export async function buildTempleProcessionalHall(
  lod: HallDetail = 0,
  edits: Partial<ReturnType<typeof processionProfile.resolve>> = {},
) {
  const c = processionProfile.resolve({ ...edits, lod });
  const w = new Stock(c, lod),
    sockets: Socket[] = [];
  const x = c.width / 2,
    d = c.depth / 2,
    u = c.upper,
    h = c.height,
    a = c.bridgeWidth / 2;
  const pitch = (c.depth - 4.6) / c.bays,
    offset = a - 0.27;
  if (offset - c.radius * 1.42 < c.portalWidth / 2 + 0.24 || pitch < 3.0 || x - a < 6.1)
    throw RangeError("Temple crossing: fitted columns need a clear walk and plinth margin");
  endWall(w, sockets, -1, [0, u]);
  endWall(w, sockets, 1, c.rearExit ? [0, u] : []);
  const deck = w.room.child("ground", "pavement");
  deck.box("inset", -x, x, -0.25, 0, -d, d, "solid");
  const gallery = w.room.child("walk", "gallery", [0, u, 0]);
  gallery.box("floor", -a, a, -0.62, 0, -d, d, "solid");
  for (let j = 0; j < c.bays; j++) {
    const z = (j + 0.5 - c.bays / 2) * pitch;
    pavement(gallery.child("slab" + String(j), "pavement", [0, 0, z]), a, pitch / 2, c.lanes);
  }
  const roof = w.room.child("roof", "roof", [0, h, 0], 0, true);
  roof.box("wall", -x, x, 0, 0.32, -d, d, "solid");
  const relief = roof.child("ribs", "rib");
  for (let i = 0; i <= c.bays; i++) {
    const z = (i - c.bays / 2) * pitch;
    relief.box("stone", -x, x, -0.16, 0, z - 0.21, z + 0.21);
    if (lod !== 2) relief.box("gold", -x, x, -0.182, -0.16, z - 0.031, z + 0.031);
  }
  for (const s of sides) {
    const side = w.room.child("wall" + String(s), "wall", [s * x, 0, 0], (-s * Math.PI) / 2, s > 0);
    const bay = c.depth / c.windowCount;
    for (let i = 0; i < c.windowCount; i++) {
      const z = -d + (i + 0.5) * bay;
      const window = side.child("bay" + String(i), "window", [z, 0, 0]);
      windowBay(window, bay, h, 0.92, h - 3.25, (bay * c.windowRatio) / 2, 2.32);
      const border = window.child("bead", "inlay", [-bay / 2, 0, 0.2]);
      border.box("gold", -0.04, 0.04, 0, h, 0, 0.09);
      if (!lod)
        arch(
          window.child("border", "arch", [0, h - 3.25, 0.2]),
          "bronze",
          (bay * c.windowRatio) / 2 + 0.16,
          2.52,
          0.07,
          0.24,
        );
    }
    const edge = gallery.child("edge" + String(s), "rail", [s * (a - 0.08), 0, 0]);
    edge.box("gold", -0.07, 0.07, 0, 0.19, -d, d, "solid");
    edge.child("guard", "rail").box("bronze", -0.045, 0.045, 0.7, 0.79, -d, d, "solid");
    edge.child("cornice", "ledge").box("bronze", -0.25, 0.25, -0.51, -0.17, -d, d);
    for (let i = 0; i <= c.bays; i++) {
      const z = (i - c.bays / 2) * pitch,
        id = "line" + String(s) + "-" + String(i);
      const lower = deck.mount(id, "pier", [s * offset, 0, z], 0, 18000);
      lower.box("stone", -0.68, 0.68, 0, u - 0.62, -0.65, 0.65, "solid");
      lower.child("shoe", "foot").box("gold", -0.75, 0.75, 0, 0.31, -0.72, 0.72, "solid");
      const upper = gallery.mount(id, "column", [s * offset, 0, z], 0, 12500);
      column(upper, h - u, c.radius, "stone", c.flutes, s * c.angle);
      // A bearing pad under the overhanging edge matches the full turned
      // foot. The middle walking band never protrudes into the column seat.
      const pad = c.radius * 1.45;
      // The inner load is already carried by the main deck; emit only
      // the outer overhang at tread height to avoid coplanar top faces.
      const bearing = gallery.child(id + "-base", "plinth", [s * offset, 0, z]);
      bearing.box("floor", -pad, pad, -0.72, -0.62, -pad, pad, "solid");
      bearing.box("floor", s > 0 ? 0.27 : -pad, s > 0 ? pad : -0.27, -0.62, 0, -pad, pad, "solid");
      if (c.beacons && i % c.beacons === 0) {
        const pedestal = deck.mount("light" + id, "podium", [s * (a + 1.14), 0, z], 0, 3400);
        votive(pedestal, u + 0.16, 0.49);
      }
      if (i < c.bays && c.fabrics && i % c.fabrics === 0) {
        const length = Math.min((h - u) * c.drop, 1.9 * pitch);
        const width = Math.min(0.69 * length, c.widthRatio * pitch);
        // Hang a little outside the shaft ring so the textile is visible
        // both from the nave and through the crossing's intercolumniation.
        const cloth = roof.child(
          "banner" + id,
          "banner",
          [s * (a + 1.47), -0.05, z + pitch / 2],
          (s * Math.PI) / 2,
          false,
        );
        standard(cloth, width, length, c.points);
      }
    }
    for (let i = 0; i < c.figures; i++) {
      const z = ((i + 0.5 - c.figures / 2) * c.depth) / (c.figures + 0.32);
      const pos = a + 0.59 * (x - a);
      const stage = deck.mount(
        "effigy" + String(s) + "-" + String(i),
        "podium",
        [s * pos, 0, z],
        (-s * Math.PI) / 2,
        16000,
      );
      stage.box("stone", -1.96, 1.96, 0, 0.26, -1.96, 1.96, "solid");
      stage.child("leaf", "inlay").box("gold", -1.91, 1.91, 0.26, 0.34, -1.91, 1.91, "solid");
      stage.child("bearing", "plinth").box("trim", -1.87, 1.87, 0.34, 0.64, -1.87, 1.87, "solid");
      effigy(stage.child("figure", "sculpture", [0, 0.64, 0]), c.scale * u);
    }
  }
  return seal(w, sockets);
}
