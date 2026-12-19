import { bookGate } from "@scenurgy/buildings-pack/architecture";
import type { Elevation } from "../elevation";
import type { Brezhnevka } from "./parameters";
import { liftPorch } from "./site";

/** @param e - Entry elevation. @param p - Physical dimensions.
 * @param owner - Section identity. @param x - Entrance centre.
 * @param z - Outer face after a shopfront extension or stairwell setback.
 * @param inner - Shared core plane.
 * The shell lobby retains its rear stop. Occupied jambs continue to the first
 * landing and only Models needs the movable leaf in its initial open pose. */
export function entrance(
  e: Elevation,
  p: Brezhnevka,
  owner: string,
  x: number,
  z: number,
  inner: number,
) {
  const { d } = e,
    id = owner + ".entry",
    w = p.coreWidth,
    y = p.plinth,
    h = p.storeyHeight,
    door = p.doorWidth,
    path = liftPorch(p);
  d.group(id, "Entrance", e.at(x, y, z), owner);
  const height = 2.15,
    lobby = p.interior ? z - inner : 0.81;
  if (!p.interior)
    e.box(
      id,
      id + ".back",
      "ExteriorWall",
      "plaster",
      x,
      y + h / 2,
      (inner + z - lobby) / 2,
      w,
      h,
      z - lobby - inner,
    );
  for (const s of [-1, 1])
    e.box(
      id,
      id + (s === 1 ? ".right" : ".left"),
      "DoorJamb",
      "plaster",
      x + (s * (w + door)) / 4,
      y + height / 2,
      z - lobby / 2,
      (w - door) / 2,
      height,
      lobby,
    );
  e.box(
    id,
    id + ".header",
    "DoorLintel",
    "plaster",
    x,
    y + (h + height) / 2,
    z - lobby / 2,
    w,
    h - height,
    lobby,
  );
  const leaf = id + ".leaf",
    moving = new Set([leaf]),
    from = d.shapes.length;
  if (!p.interior || d.interactive) {
    e.box(id, leaf, "EntranceDoor", "dark", x, y + height / 2, z + path.leaf, door, height, 0.064);
    if (d.level < 2) {
      const handle = leaf + ".handle",
        inset = leaf + ".panel";
      e.box(
        leaf,
        handle,
        "DoorHandle",
        "metal",
        x + door * 0.34,
        y + 1.11,
        z + 0.118,
        0.046,
        0.321,
        0.121,
      );
      e.box(leaf, inset, "DoorPanel", "rail", x, y + 1.66, z + 0.068, door - 0.13, 0.58, 0.016);
      moving.add(handle);
      moving.add(inset);
    }
  }
  // The left jamb is the pivot. A -Y quarter turn takes +X to +Z (street)
  // so even a wide leaf clears the lobby and neighbouring side walls.
  bookGate(d, [owner, "entry"], "Entrance " + owner, p.interior ? 1 : 0, [
    { pivot: e.at(x - door / 2, y, z + 0.065), radians: -Math.PI / 2, from, parts: moving },
  ]);
  const awning = path.landingWidth,
    landing = path.landingDepth,
    roof = y + 2.39;
  e.box(
    id,
    id + ".canopy",
    "Canopy",
    "stone",
    x,
    roof,
    z + p.porchDepth / 2,
    awning,
    0.158,
    p.porchDepth,
  );
  e.box(
    id,
    id + ".cap",
    "CanopyTrim",
    "dark",
    x,
    roof + 0.04,
    z + p.porchDepth,
    awning + 0.062,
    0.206,
    0.13,
  );
  e.box(
    id,
    id + ".platform",
    "StairLanding",
    "stone",
    x,
    y / 2,
    z + landing / 2,
    awning,
    y,
    landing,
    true,
  );
  // Work down from the exact uniform threshold rise; do not round each step
  // separately. The last riser bottoms out at grade even after a plinth edit.
  const n = path.steps,
    rise = y / n;
  for (let i = 1; i < n; i++) {
    const top = (n - i) * rise;
    e.box(
      id,
      id + ".step" + String(i),
      "StairTread",
      "stone",
      x,
      top / 2,
      z + landing + (i - 0.5) * path.toe,
      awning,
      top,
      path.toe,
      true,
    );
  }
  if (d.level) return;
  e.box(
    id,
    id + ".intercom",
    "Intercom",
    "rail",
    x + door / 2 + 0.21,
    y + 1.24,
    z + 0.036,
    0.16,
    0.28,
    0.074,
  );
  for (const s of [-1, 1]) {
    const at = x + (s * (awning - 0.12)) / 2;
    for (let k = 0; k < 2; k++)
      e.box(
        id,
        id + ".post" + String(s) + String(k),
        "Baluster",
        "metal",
        at,
        y + 0.44,
        z + 0.2 + (landing - 0.26) * k,
        0.047,
        0.88,
        0.045,
      );
    e.box(
      id,
      id + ".rail" + String(s),
      "Handrail",
      "metal",
      at,
      y + 0.89,
      z + landing / 2,
      0.062,
      0.058,
      landing,
    );
    e.d.beam(
      id + ".slope" + String(s),
      "Handrail",
      "metal",
      e.at(at, y + 0.89, z + landing),
      e.at(at, 0.89 + rise, z + landing + (n - 1) * 0.296),
      0.054,
      0.052,
      { parent: id },
    );
    e.box(
      id,
      id + ".foot" + String(s),
      "Baluster",
      "metal",
      at,
      rise + 0.445,
      z + landing + (n - 1) * 0.296 - 0.025,
      0.047,
      0.89,
      0.045,
    );
  }
}
