import type { Car, V } from "../mesh";
import { beam, endLadder, endName, flank, plate, roof, sides } from "./stock";
import { crate } from "./platform";

/** @param t - Refrigerated stock. @param z - Outside face of the leading wall.
 * @param y - Lower edge of the unit. @param h - Available height.
 * Recess the fans behind their guard rings. The intake below is a separate
 * blackened grille with individually identifiable metal louvres. */
function refrigeration(t: Car, z: number, y: number, h: number) {
  const { reeferFans: n, reeferLouvers: rows } = t.p,
    w = t.d.width * 0.69;
  const pitch = w / n,
    r = Math.min(0.41 * pitch, 0.215 * h),
    fy = y + h * 0.701;
  const at: V = [0, y + h / 2, z + 0.157],
    size: V = [w, h, 0.314];
  t.box("body.cooler", "Cooler", "secondary", at, size);
  t.proxy("body.cooler", at, size);
  t.box(
    "body.cooler.vent",
    "Grille",
    "void",
    [0, y + 0.25 * h, z + 0.32],
    [w * 0.87, 0.327 * h, 0.014],
  );
  for (let i = 0; i < rows; i++)
    t.box(
      "body.cooler.vent.slat" + String(i),
      "Panel",
      "steel",
      [0, y + h * (0.106 + (0.288 * (i + 0.5)) / rows), z + 0.34],
      [0.835 * w, (h * 0.12) / rows, 0.031],
      1,
    );
  for (let i = 0; i < n; i++) {
    const x = pitch * (i + 0.5 - n / 2),
      id = "body.cooler.fan" + String(i);
    t.add(id, "Fan", [x, fy, z + 0.359], ["gunmetal", "void", "steel"], (m) => {
      const sides = m.level === 0 ? 28 : m.level === 1 ? 16 : 8;
      m.rod("gunmetal", [x, fy, z + 0.313], [x, fy, z + 0.348], r, sides);
      m.rod("void", [x, fy, z + 0.348], [x, fy, z + 0.355], 0.886 * r, sides);
      if (m.level === 2) return;
      // Six radial paddles on a shared rotor. Their inner ends sit under the hub.
      for (let j = 0; j < 6; j++) {
        const a = (j * Math.PI) / 3;
        m.beam(
          "steel",
          [x, fy, z + 0.37],
          [x + 0.82 * r * Math.cos(a), fy + 0.82 * r * Math.sin(a), z + 0.37],
          0.016,
          0.186 * r,
        );
      }
      m.rod("gunmetal", [x, fy, z + 0.36], [x, fy, z + 0.4], r * 0.192, 12);
    });
    t.add(
      id + ".guard",
      "Grille",
      [x, fy, z + 0.405],
      ["steel"],
      (m) => {
        for (const u of [-0.5, 0, 0.5]) {
          const dx = r * Math.sqrt(1 - u * u);
          m.box("steel", [x, fy + u * r, z + 0.406], [2 * dx, 0.018, 0.018]);
        }
      },
      0,
    );
  }
}

/** @param t - Work order. @param id - Side and leaf address.
 * @param s - Side sign. @param e - Sliding direction. @param x - Door datum
 * measured outwards from the centreline. @param y - Centre height.
 * @param z - Centre of leaf. @param h - Leaf height. @param w - Leaf width.
 * Keep the handle and locking bar on the leading edge of the same moving
 * part. They travel outboard of both the wall and the external side posts. */
function leaf(
  t: Car,
  id: string,
  s: number,
  e: number,
  x: number,
  y: number,
  z: number,
  h: number,
  w: number,
) {
  const at: V = [s * x, y, z],
    size: V = [0.062, h, w],
    { p } = t;
  t.box(id, "Door", p.vanDoorPaint, at, size);
  t.proxy(id, at, size);
  const inner = z - e * (w / 2 - 0.074);
  t.box(
    id + ".seal",
    "Seal",
    "rubber",
    [s * (x + 0.036), y, z - e * (w / 2 - 0.013)],
    [0.016, h, 0.025],
    1,
  );
  for (const r of sides) {
    t.box(
      id + "." + endName(r),
      "Frame",
      "gear",
      [s * (x + 0.045), y, z + r * (w / 2 - 0.056)],
      [0.035, h, 0.054],
      1,
    );
    t.box(
      id + ".runner" + endName(r),
      "Latch",
      "gunmetal",
      [s * (x + 0.045), y + h / 2 - 0.01, z + r * w * 0.344],
      [0.059, 0.085, 0.122],
      1,
    );
  }
  if (p.vanDoorStyle === "braced") {
    for (const r of sides)
      beam(
        t,
        id + ".diagonal" + endName(r),
        "Brace",
        "frame",
        [s * (x + 0.046), y + r * h * 0.44, z - w * 0.397],
        [s * (x + 0.046), y - r * h * 0.44, z + w * 0.397],
        0.024,
        0.082,
      );
  } else if (p.vanDoorStyle === "ribbed") {
    for (let j = 0; j < 7; j++)
      t.box(
        id + ".rib" + String(j),
        "Rib",
        p.vanDoorPaint,
        [s * (x + 0.042), y + (j - 3) * 0.13 * h, z],
        [0.031, 0.059 * h, w - 0.166],
        1,
      );
  }
  t.add(
    id + ".lock",
    "LockBar",
    [s * (x + 0.073), y, inner],
    ["steel"],
    (m) => {
      m.rod(
        "steel",
        [s * (x + 0.073), y - h * 0.47, inner],
        [s * (x + 0.073), y + h * 0.47, inner],
        0.022,
        m.level === 0 ? 10 : 6,
      );
    },
    1,
  );
  t.box(
    id + ".lock.handle",
    "Handle",
    "accent",
    [s * (x + 0.099), y - h * 0.145, inner + e * 0.135],
    [0.031, 0.042, 0.294],
    1,
  );
  for (let i = 0; i < 3; i++)
    t.box(
      id + ".lock.lug" + String(i),
      "Latch",
      "gunmetal",
      [s * (x + 0.069), y + (i - 1) * h * 0.356, inner],
      [0.056, 0.082, 0.092],
      0,
    );
}

/** Door runners are sized using the clear body, not coupler length. */
export function vanAperture(length: number, cold: boolean, percent: number) {
  const rear = -length / 2 + 0.18,
    front = length / 2 - (cold ? 0.45 : 0.18);
  const span = front - rear;
  return { rear, front, span, opening: (span * percent) / 100 };
}

/** @param t - Assigned closed van or reefer. @param floor - Finished loading plane.
 * Both side walls are cut into separate segments around the doorway, with
 * independent box colliders. The moving leaves expose a genuine aperture
 * at all levels. A 40% maximum opening reserves over one leaf's length of
 * clear travel beyond each jamb, including on the shortest stock. */
export function boxVan(t: Car, floor: number) {
  const { p, d } = t,
    cold = d.kind === "reefer";
  // The condenser needs 415 mm beyond the front wall. Reserve 180 mm for
  // access hardware at both ends. All geometry uses the resulting centre.
  const { rear, front, span, opening } = vanAperture(d.length, cold, p.vanDoorWidth);
  const centre = (rear + front) / 2,
    half = d.width / 2 - 0.213,
    h = d.deck + d.height - floor - p.vanRoofRise - 0.025,
    mid = floor + h / 2;
  const travel = (opening * p.vanDoorTravel) / 200,
    w = opening / 2 + 0.042,
    bay = (span - opening) / 2 - 0.066;
  roof(t, "body.roof", half + 0.12, centre, span + 0.09, floor + h, p.vanRoofRise, p.vanRoofSeams);
  for (const e of sides) {
    const z = e < 0 ? rear : front,
      id = "body." + endName(e);
    const at: V = [0, mid, z - e * 0.033],
      size: V = [half * 2, h, 0.066];
    t.box(id, "Panel", "body", at, size);
    t.proxy(id, at, size);
    if (cold && e > 0) refrigeration(t, z, floor + h * 0.122, h * 0.786);
    else {
      for (let i = 0; i < 7; i++)
        t.box(
          id + ".press" + String(i),
          "Rib",
          "body",
          [0, floor + h * (0.11 + i * 0.13), z + e * 0.026],
          [half * 1.91, 0.078, 0.062],
          1,
        );
      if (e < 0) endLadder(t, id + ".ladder", half * 0.553, z, floor, floor + h);
    }
  }
  for (const s of sides) {
    const id = "body." + flank(s);
    t.add(id, "Frame", [s * half, mid, centre], ["frame", "steel"], (m) => {
      // The runners fill the remaining 50 mm strips above and below the door.
      for (const r of sides)
        m.box(
          r < 0 ? "frame" : "steel",
          [s * (half + 0.041), mid + r * (h / 2 - 0.025), centre],
          [0.15, 0.05, span],
        );
    });
    if (travel > 0) t.port(id, "entry", [s * half, floor + 0.05, centre]);
    for (const e of sides) {
      const wall = id + "." + endName(e),
        z = centre + (e * (opening + bay)) / 2;
      const at: V = [s * (half - 0.028), mid, z],
        size: V = [0.056, h, bay];
      t.box(wall, "Panel", p.vanCladding === "wood" ? "wood" : "body", at, size);
      t.proxy(wall, at, size);
      if (p.vanCladding === "wood") {
        for (let i = 1; i <= 8; i++)
          t.box(
            wall + ".joint" + String(i),
            "FloorStrip",
            "bark",
            [s * half, floor + (h * i) / 9, z],
            [0.009, 0.012, bay],
            0,
          );
      }
      const n = p.vanCladding === "flat" ? 1 : p.vanPosts;
      if (e < 0) {
        const pitch = (bay - 0.085) / n;
        // One bay in from the rear. On a smooth wall this is the first
        // uninterrupted field between the two jamb posts.
        plate(
          t,
          wall + ".plate",
          s,
          half,
          floor + h * 0.643,
          z - bay / 2 + 0.0425 + pitch * 0.5,
          pitch - 0.096,
        );
      }
      for (let i = 0; i <= n; i++) {
        // The shell stands proud by 54 mm at each post. A small return on
        // the outer face catches a specular line at oblique viewing angles.
        const q = z + (i / n - 0.5) * (bay - 0.085),
          edge = i === 0 || i === n;
        const paint = edge || p.vanCladding === "wood" ? "frame" : "body";
        t.add(
          wall + ".post" + String(i),
          "Post",
          [s * (half + 0.024), mid, q],
          [paint],
          (m) => {
            m.box(paint, [s * (half + 0.024), mid, q], [0.049, h - 0.1, 0.058]);
            if (!m.level) m.box(paint, [s * (half + 0.049), mid, q], [0.011, h - 0.11, 0.085]);
          },
          edge ? 2 : 1,
        );
      }
      leaf(
        t,
        id + ".door" + endName(e),
        s,
        e,
        half + 0.094,
        mid,
        centre + e * (w / 2 + travel),
        h - 0.1,
        w,
      );
    }
  }
  if (p.vanCrates > 0) {
    const pitch = (span - 0.35) / p.vanCrates;
    for (let i = 0; i < p.vanCrates; i++) {
      const l = Math.min(pitch - 0.08, 2.2),
        z = centre + pitch * (i + 0.5 - p.vanCrates / 2);
      crate(t, "body.crate" + String(i), floor, z, 1.46 * half, 0.53 * h, l);
    }
  }
}
