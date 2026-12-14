import type { Draft } from "@scenurgy/buildings-pack/houses/draft";
import { Elevation } from "../elevation";
import type { ShoppingCentre as P } from "./parameters";
import { bay, panel } from "./facade";
import { marquee, outlet, plaque } from "./signs";

/** Vertical rhythm. Unlike a residential grid, the ground floor is generally
 * taller and may recede behind the upper floors. */
export function datum(p: P, level: number) {
  return p.plinth + (level ? p.base + (level - 1) * p.storey : 0);
}

/** The tower is one raised end of a wing with real return faces. Omit
 * the corresponding upper windows rather than covering arbitrary glass
 * by an opaque stack of tenant plates. */
function directory(
  e: Elevation,
  p: P,
  id: string,
  x: number,
  w: number,
  y: number,
  h: number,
  first: number,
  detail: number,
) {
  const { d } = e;
  if (p.directory === 0 || h < 0.51) return;
  const n = Math.min(p.directory, Math.max(1, Math.floor(h / 0.66)));
  const pitch = Math.min(h / n, w * 0.36);
  for (let j = 0; j < n; j++) {
    const label = id + ".tenant" + String(j + 1);
    const u = y + h * 0.5 + pitch * ((n - 1) / 2 - j);
    plaque(e, p, id, label, x, u, 0.06, w * 0.86, pitch * 0.82, outlet(e, first + j));
    if (d.level === 0 && detail >= 2)
      for (const s of [-1, 1]) {
        e.box(
          id,
          label + ".clip" + String(s + 2),
          "SignBrace",
          "metal",
          x + s * w * 0.29,
          u,
          0.022,
          0.105,
          pitch * 0.94,
          0.1,
        );
      }
  }
}

/** Grid of shop, advertising and upper bays. A signs-only floor has
 * no false room windows; a glazed floor has a real opaque lintel for its
 * sign band. Adjacent wing heights and setbacks never depend on LOD. */
export function frontage(
  d: Draft,
  p: P,
  side: "west" | "east",
  x: number,
  w: number,
  z: number,
  count: number,
  levels: number,
  detail: number,
) {
  const roof = datum(p, levels),
    riser = levels > 1 ? p.cantilever : 0;
  const street = new Elevation(d, 0, z),
    upper = new Elevation(d, 0, z + riser);
  const tower = p.towerEnd === side && p.towerRise > 0;
  const west = side === "west";
  for (let i = 0; i < count; i++) {
    const id = side + ".b" + String(i + 1);
    const u = x + (west ? -1 : 1) * p.bay * (i + 0.5 - count / 2);
    d.group(id, "RetailBay", street.at(u, 0), side);
    const hasTower = tower && i === count - 1;
    const occupied = hasTower || (i < p.stacks && p.directory > 0);
    for (let k = 0; k < levels; k++) {
      const base = k === 0,
        e = base ? street : upper;
      const key = id + ".f" + String(k + 1);
      const y = datum(p, k),
        h = base ? p.base : p.storey;
      const low = base ? p.fasciaHeight : 0;
      const ext = base ? p.streetGlass : occupied || k >= levels - p.blindFloors ? 0 : p.wingGlass;
      bay({ e, p, detail, id: key, parent: id, x: u, y, w: p.bay, h: h - low }, ext);
      if (base) {
        e.box(
          id,
          key + ".soffit",
          "Spandrel",
          "plaster",
          u,
          y + h - low / 2,
          -0.16,
          p.bay,
          low,
          0.32,
        );
        if (d.random(id + ".signed") < p.shopSigns)
          plaque(
            e,
            p,
            id,
            key + ".sign",
            u,
            y + h - low / 2,
            0.038,
            p.bay - 0.12,
            low * 0.94,
            outlet(e, west ? p.leftBays - 1 - i : p.leftBays + i),
          );
      }
      if (k > 0 && p.ribbon > 0)
        e.box(
          id,
          key + ".belt",
          "BeltCourse",
          "beam",
          u,
          y + Math.min(p.ribbon, 0.24) / 2,
          0.065,
          p.bay,
          p.ribbon,
          0.132,
        );
    }
    if (hasTower) {
      const ext = Math.min(p.towerDepth, p.depth * 0.38);
      const depth = ext + riser,
        mid = roof + p.towerRise / 2;
      d.box(
        id + ".head",
        "ExteriorWall",
        "wall",
        [u, mid, z + riser - (depth + 0.32) / 2],
        [p.bay, p.towerRise, depth - 0.32],
        { parent: id, solid: true },
      );
      panel(
        {
          e: upper,
          p,
          parent: id,
          id: id + ".tower",
          x: u,
          y: mid,
          w: p.bay,
          h: p.towerRise,
          detail,
        },
        "plaster",
      );
      upper.box(
        id,
        id + ".cap",
        "Coping",
        "rail",
        u,
        roof + p.towerRise + 0.16,
        -depth / 2,
        p.bay + 0.14,
        0.32,
        depth + 0.12,
      );
    }
    if (hasTower && p.spire > 0) {
      // The open pylon lattice is real on both faces of the roof tower.
      const base = roof + p.towerRise + 0.32;
      const span = p.bay * 0.88;
      for (const s of [-1, 1]) {
        const end = u + (s * span) / 2;
        upper.box(
          id,
          id + ".leg" + String(s + 2),
          "SignPost",
          "metal",
          end,
          base + p.spire / 2,
          -0.28,
          0.13,
          p.spire,
          0.13,
        );
        if (d.level !== 2)
          d.beam(
            id + ".truss" + String(s + 2),
            "SignBrace",
            "metal",
            upper.at(end, base, -0.3),
            upper.at(u, base + p.spire, -0.3),
            0.09,
            0.1,
            { parent: id },
          );
      }
      upper.box(
        id,
        id + ".truss",
        "SignBrace",
        "metal",
        u,
        base + p.spire,
        -0.28,
        span + 0.13,
        0.13,
        0.18,
      );
      marquee(
        upper,
        { ...p, marquee: p.spire * 0.92, signSpan: 0.96 },
        id,
        u,
        span,
        base + p.spire,
        detail,
      );
    }
    if (occupied)
      directory(
        upper,
        p,
        id,
        u,
        p.bay,
        datum(p, 1) + 0.16,
        roof - datum(p, 1) + (hasTower ? p.towerRise : 0) - 0.37,
        p.leftBays + p.rightBays + (i * 2 + (west ? 0 : 1)) * p.directory,
        detail,
      );
    if (p.bladeInterval && (i + 1) % p.bladeInterval === 0) {
      const sign = west ? -1 : 1,
        height = roof - p.plinth + (hasTower ? p.towerRise : 0);
      upper.box(
        id,
        id + ".fin",
        "FacadeBlade",
        "beam",
        u + sign * (p.bay / 2 - 0.115),
        p.plinth + height / 2,
        p.blade / 2,
        0.23,
        height,
        p.blade,
      );
    }
  }
  if (riser > 0)
    upper.box(
      side,
      side + ".roofReturn",
      "RoofDeck",
      "roof",
      x,
      roof + 0.055,
      -(riser + 0.32) / 2,
      w,
      0.11,
      riser + 0.32,
    );
  upper.box(
    side,
    side + ".trim",
    "Coping",
    "rail",
    x,
    roof + p.parapet / 2,
    0.045,
    w,
    p.parapet,
    0.19,
  );
  // The anchor tenant board may project across several blind or glass
  // bays. Standoffs place it beyond the ends of all opaque vertical blades.
  const cells = count - p.stacks - (tower ? 1 : 0);
  if (p.billboard > 0 && levels >= 2 && cells > 0) {
    const u = x + ((west ? -1 : 1) * p.bay * (p.stacks - (tower ? 1 : 0))) / 2;
    const width = cells * p.bay * 0.88;
    const h = (roof - datum(p, 1)) * p.billboard * 0.83;
    const y = (roof + datum(p, 1)) / 2;
    for (const s of [-1, 1])
      upper.box(
        side,
        side + ".arm" + String(s + 2),
        "SignBrace",
        "metal",
        u + s * width * 0.37,
        y,
        (p.blade - 0.32) / 2,
        0.18,
        Math.max(0.05, h * 0.86),
        p.blade + 0.42,
      );
    plaque(upper, p, side, side + ".screen", u, y, p.blade + 0.05, width, h, "КИНО", "accent");
  }
}

/** Repeat the storefront grid around an end. The exterior contact plane
 * aligns with the core; the envelope is at most 32 cm outside the core. */
export function flank(
  e: Elevation,
  p: P,
  id: string,
  x: number,
  width: number,
  levels: number,
  detail: number,
) {
  const n = Math.min(10, Math.max(1, Math.round(width / p.bay)));
  const bayWidth = width / n;
  for (let i = 0; i < n; i++) {
    const u = x + bayWidth * (i + 0.5 - n / 2);
    const key = id + ".e" + String(i + 1);
    bay(
      { e, p, id: key, parent: id, x: u, y: p.plinth, w: bayWidth, h: p.base, detail },
      p.returnGlass,
    );
    if (levels > 1) {
      const high = (levels - 1) * p.storey;
      const upper = {
        e,
        p,
        id: key + ".up",
        parent: id,
        x: u,
        y: datum(p, 1),
        w: bayWidth,
        h: high,
        detail,
      };
      if (p.returnGlass > 0.61) {
        for (let j = 1; j < levels; j++)
          bay(
            { ...upper, id: key + ".u" + String(j), y: datum(p, j), h: p.storey },
            j >= levels - p.blindFloors ? 0 : p.returnGlass * 0.72,
          );
      } else panel({ ...upper, y: datum(p, 1) + high / 2 });
    }
  }
  e.box(
    id,
    id + ".coping",
    "Coping",
    "rail",
    x,
    datum(p, levels) + p.parapet / 2,
    -0.1,
    width,
    p.parapet,
    0.32,
  );
}
