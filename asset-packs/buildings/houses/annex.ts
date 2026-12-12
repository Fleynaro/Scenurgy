import type { Draft, Finish, V } from "./draft";
import type { House } from "./parameters";

/** The side wing is a separate, grade-accessible volume with its own opening. */
export const wingTypes = [
  "Garage",
  "Studio",
  "Carport",
  "WingSlab",
  "Column",
  "ShedRoof",
  "Soffit",
  "Fascia",
  "Bargeboard",
  "Gutter",
  "Downpipe",
  "GableWall",
  "WallPier",
  "ExteriorWall",
  "GarageDoor",
  "DoorPanel",
  "DoorHandle",
  "WindowPane",
  "WindowFrame",
  "Lintel",
  "RoofSeam",
] as const;

/**
 * @param d - Current assembly. Omission creates no placeholder part or contact.
 * @param p - Normalized wing controls. Negative X is the left wing in plan.
 * Use one shed section for three uses. A carport keeps only the posts, a studio
 * has a pedestrian entrance flanked by clear lights, a garage a rolling door.
 */
export function annex(d: Draft, p: House) {
  if (p.annex === "none") return;
  const bay = p.annex === "garage",
    open = p.annex === "carport";
  const side = p.annexSide === "left" ? -1 : 1,
    w = p.annexWidth,
    depth = p.depth * p.annexDepth;
  const x0 = (side * p.width) / 2,
    x1 = x0 + side * w,
    x = (x0 + x1) / 2;
  const face = p.depth / 2,
    z = face - depth / 2;
  const parent = "wing";
  const structural = { parent, solid: true };
  const frame: Finish = Math.max(p.scifi, p.modern, p.industrial) > 0.38 ? "dark" : "beam";
  // Seat the roof under the lowest possible fascia of the main eave.
  // The outer edge must clear a 2.1 m entrance and a 13 cm lintel, including
  // when a wide, single-storey dwelling has a very low storey height.
  const top = Math.min(p.plinth + p.storeyHeight - 0.43, 3.65);
  const fall = p.annexPitch * Math.min(top - 2.23, 0.23 * w);
  const edge = top - fall;
  const slope = Math.atan2(fall, w);
  const high = top + 0.07;
  const projection = 0.28;
  const span = w + projection;
  const end = x1 + side * projection;
  d.group(parent, bay ? "Garage" : open ? "Carport" : "Studio", [x, 0, z]);
  d.box("wing.slab", "WingSlab", "stone", [x, -0.052, z], [w, 0.104, depth], structural);
  const angle = -side * slope;
  const length = span / Math.cos(slope);
  const middle: V = [(end + x0) / 2, high - (span * Math.tan(slope)) / 2, z];
  d.box("wing.roof", "ShedRoof", "roof", middle, [length, 0.14, depth + 0.54], {
    ...structural,
    rotateZ: angle,
  });
  for (const sign of [-1, 1]) {
    const key = "wing.end" + String(sign);
    const station = z + sign * (depth / 2 + 0.275);
    d.box(key + ".edge", "Fascia", frame, [middle[0], middle[1], station], [length, 0.21, 0.1], {
      parent,
      rotateZ: angle,
    });
    if (!open && fall > 0.0001) {
      // Close both end triangles to the common slope. Two separated skins
      // keep the reveal dark without laying a full wall through the entrance.
      for (const inner of [false, true]) {
        const at = z + sign * (depth / 2 - (inner ? 0.18 : 0));
        d.face(
          key + ".gable",
          "GableWall",
          "wall",
          [0, 0, inner ? -sign : sign],
          [
            [x0, edge, at],
            [x1, edge, at],
            [x0, top, at],
          ],
          { parent },
        );
      }
    }
  }
  if (open) {
    const stations = Math.ceil((depth - 0.35) / 3.4);
    for (let j = 0; j <= stations; j++) {
      d.box(
        "wing.post" + String(j),
        "Column",
        frame,
        [x1 - side * 0.14, edge / 2, z + (j / stations - 0.5) * (depth - 0.35)],
        [0.22, edge, 0.22],
        structural,
      );
    }
  } else {
    // The main shell already supplies the shared flank. Keep the floor and
    // all reveals outside it, with no second face over the common wall.
    d.box(
      "wing.outside",
      "ExteriorWall",
      "wall",
      [x1 - side * 0.09, edge / 2, z],
      [0.18, edge, depth - 0.36],
      structural,
    );
    d.box(
      "wing.rear",
      "ExteriorWall",
      "wall",
      [x, edge / 2, face - depth + 0.09],
      [w, edge, 0.18],
      structural,
    );
    const h = Math.min(edge - 0.13, 2.44);
    const door = bay ? w - 0.64 : p.doorWidth;
    d.box(
      "wing.header",
      "Lintel",
      "wall",
      [x, (h + edge) / 2, face - 0.09],
      [w, edge - h, 0.18],
      structural,
    );
    for (const sign of [-1, 1]) {
      const key = "wing.jamb" + String(sign);
      if (bay) {
        d.box(
          key,
          "WallPier",
          "wall",
          [x + (sign * (w - 0.32)) / 2, h / 2, face - 0.09],
          [0.32, h, 0.18],
          structural,
        );
      } else {
        // Fixed jambs and sill leave an actual transparent strip, even on
        // the narrowest studio. No wall or hidden collider lies behind it.
        const section = (w - door) / 2;
        const pane = section - 0.34;
        const cx = x + sign * (door / 2 + 0.1 + pane / 2);
        d.box(
          key,
          "WindowFrame",
          frame,
          [x + sign * (door / 2 + 0.05), h / 2, face - 0.08],
          [0.1, h, 0.16],
          structural,
        );
        d.box(
          key + ".corner",
          "WallPier",
          "wall",
          [x + sign * (w / 2 - 0.12), h / 2, face - 0.09],
          [0.24, h, 0.18],
          structural,
        );
        d.box(
          key + ".sill",
          "WallPier",
          "wall",
          [cx, 0.27, face - 0.09],
          [pane, 0.54, 0.18],
          structural,
        );
        if (d.random(key) > 0.55 * p.abandonment ** 2)
          d.box(
            key + ".glass",
            "WindowPane",
            "glass",
            [cx, (h + 0.54) / 2, face - 0.1],
            [pane, h - 0.54, 0.025],
            structural,
          );
      }
    }
    if (bay || !p.interior) {
      const id = "wing.door";
      d.box(
        id,
        bay ? "GarageDoor" : "DoorLeaf",
        frame,
        [x, h / 2, face - 0.105],
        [door, h, 0.085],
        structural,
      );
      if (d.level < 2) {
        const rows = bay ? 7 : 3;
        for (let i = 0; i < rows; i++) {
          const key = id + ".panel" + String(i);
          if (d.random(key) < p.abandonment ** 2 * 0.3) continue;
          d.box(
            key,
            "DoorPanel",
            d.random(key + ".age") < p.abandonment * 0.5 ? "worn" : bay ? "panel" : "wood",
            [x, (h * (i + 0.5)) / rows, face - 0.043],
            [door - 0.08, h / rows - 0.022, 0.04],
            { parent: id },
          );
        }
        d.box(
          id + ".pull",
          "DoorHandle",
          "metal",
          [x + (bay ? 0 : door * 0.33), bay ? 0.49 : 1, face + 0.022],
          [0.26, 0.045, 0.09],
          { parent: id },
        );
      }
    }
  }
  if (d.level === 0) {
    const n = Math.ceil(depth / 0.53);
    for (let j = 1; j < n; j++)
      d.box(
        "wing.seam" + String(j),
        "RoofSeam",
        "roof",
        [middle[0], middle[1] + 0.08, z + depth * (j / n - 0.5)],
        [length, 0.043, 0.048],
        { parent, rotateZ: angle },
      );
    const eave = high - span * Math.tan(slope) - 0.055;
    d.box("wing.gutter", "Gutter", "metal", [end, eave, z], [0.13, 0.14, depth + 0.58], { parent });
    if (d.random("wing.pipe") >= p.abandonment * 0.7)
      d.box(
        "wing.pipe",
        "Downpipe",
        "metal",
        [end, eave / 2, face - depth + 0.15],
        [0.095, eave, 0.095],
        { parent },
      );
  }
}
