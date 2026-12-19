import { cyrillic3x5 } from "@scenurgy/base-pack";
import type { Elevation } from "../elevation";
import type { Block } from "./parameters";
import type { WalkUpGrocery } from "./site";

/** Replace two adjoining front bays, while leaving the residential core,
 * occupied backing and all slab courses intact. No stock at the rear.
 * @param e - Exterior front frame (+Z faces the street).
 * @param p - Whole building recipe; stone/metal inherit its procedural kit.
 * @param parent - Ground storey, not a second floating storefront asset.
 * @param shop - The same dry-door axis read by the city paving planner. */
export function groceryFront(e: Elevation, p: Block, parent: string, shop: WalkUpGrocery) {
  const { d } = e, { x, width, door, landing, run, steps } = shop;
  const id = parent + ".grocery";
  const base = p.plinth, storeyTop = base + p.storeyHeight;
  const head = base + Math.min(2.15, p.storeyHeight - 0.55);
  const inward = -0.084;
  d.group(id, "GroundFloorGrocery", e.at(x, base), parent);
  const strip = (suffix: string, a: number, b: number, lo: number, hi: number) => {
    if (b - a > 0.0001 && hi - lo > 0.0001)
      e.box(id, id + ".wall." + suffix, "ExteriorWall", "wall",
        (a + b) / 2, (lo + hi) / 2, -0.145, b - a, hi - lo, 0.29, !!p.interior);
  };
  const displayLo = base + 0.32;
  const dw = 1.25, pier = 0.24, side = 0.27;
  const left = x - width / 2, right = x + width / 2;
  const openings = [
    { name: "west", a: left + side, b: door - dw / 2 - pier, lo: displayLo },
    { name: "door", a: door - dw / 2, b: door + dw / 2, lo: base },
    { name: "east", a: door + dw / 2 + pier, b: right - side, lo: displayLo },
  ] as const;
  strip("spandrel", left, right, head, storeyTop);
  let edge = left;
  for (const { name, a, b, lo } of openings) {
    strip(name + ".pier", edge, a, base, head);
    strip(name + ".sill", a, b, base, lo);
    edge = b;
    const type = name === "door" ? "ShopDoor" : "ShopWindow";
    const gizmo = id + "." + name;
    const h = head - lo, u = (a + b) / 2, w = b - a, cy = (lo + head) / 2;
    const frame = d.level === 0 ? 0.065 : 0.076;
    d.group(gizmo, type, e.at(u, cy, inward), id);
    if (p.interior && name==="door") continue;
    if (p.interior) e.box(gizmo,gizmo+".pane","WindowPane","glass",u,cy,inward,w,h,0.012,true);
    else e.face(gizmo, gizmo + ".pane", "WindowPane", "glass", u, cy, inward,
      w - 2 * frame, h - 2 * frame);
    const metal = (key: string, gx: number, gy: number, gw: number, gh: number) =>
      e.box(gizmo, gizmo + "." + key, "ShopJoinery", "dark", gx, gy, inward + 0.025, gw, gh, 0.056);
    metal("left", a + frame / 2, cy, frame, h);
    metal("right", b - frame / 2, cy, frame, h);
    metal("head", u, head - frame / 2, w - 2 * frame, frame);
    metal("sill", u, lo + frame / 2, w - 2 * frame, frame);
    metal(name === "door" ? "push-bar" : "mullion", u, name === "door" ? lo + 1.03 : cy,
      name === "door" ? w * 0.70 : frame, name === "door" ? 0.037 : h - 2 * frame);
    if (name !== "door")
      e.box(gizmo, gizmo + ".drip", "ShopSill", "stone", u, lo - 0.014,
        -0.021, w + 0.05, 0.045, 0.23);
  }
  strip("east-end", edge, right, base, head);

  // The case bears against the real spandrel. These are native raised
  // glyph strokes and do not depend on texture files, lighting or a brand.
  const plateY = (head + storeyTop) / 2, panelH = Math.min(0.39, storeyTop - head - 0.1);
  e.box(id, id + ".fascia", "ShopSign", p.finish === "brick" ? "rail" : "dark",
    x, plateY, 0.042, width - 0.33, panelH, 0.084);
  const word = "ПРОДУКТЫ", unit = panelH / 6.25;
  for (let i = 0; i < word.length; i++) {
    const glyph = cyrillic3x5[word.charAt(i)];
    if (!glyph) continue;
    const u = x + (i + 0.5 - word.length / 2) * 3.4 * unit;
    for (const stroke of glyph.split(" ")) {
      const station = (j: number) => {
        const k = stroke.charCodeAt(j) - 65;
        return e.at(u + (k % 3 - 1) * unit, plateY + (2 - Math.floor(k / 3)) * unit, 0.094);
      };
      for (let j = 1; j < stroke.length; j++)
        d.beam(id + ".letters." + String(i), "SignLetter", "trim",
          station(j - 1), station(j), unit * 0.45, 0.025, { parent: id });
    }
  }

  // Every tread bears on the same raised pedestrian slab as the house.
  // Leave the opposite side clear of the stairway and its original entrance.
  const stairWidth = 1.95, toe = (run - landing) / Math.max(1, steps - 1);
  for (let k = 0; k < steps; k++) {
    const z0 = k ? landing + (k - 1) * toe : -0.085;
    const z1 = k ? landing + k * toe : landing;
    const rise = base * (steps - k) / steps;
    e.box(id, id + ".tread." + String(k), k ? "StairTread" : "StairLanding", "stone", door, rise / 2,
      (z0 + z1) / 2, stairWidth, rise, z1 - z0, true);
  }
  const railX = door + shop.hand * (stairWidth / 2 - 0.082);
  const z = Math.max(landing, run - 0.09);
  const low = steps === 1 ? base : base / steps;
  e.box(id, id + ".rail-top-post", "ShopHandrailPost", "metal", railX,
    base + 0.44, landing - 0.06, 0.05, 0.9, 0.05);
  if (z > landing) {
    e.box(id, id + ".rail-foot-post", "ShopHandrailPost", "metal", railX,
      low + 0.44, z, 0.05, 0.9, 0.05);
    d.beam(id + ".rail", "ShopHandrail", "metal",
      e.at(railX, base + 0.88, landing - 0.06), e.at(railX, low + 0.88, z),
      0.055, 0.05, { parent: id });
  }
}
