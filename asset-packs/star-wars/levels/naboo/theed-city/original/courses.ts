import type { Mason } from "../kit";
import type { Finish, Role } from "../identity";
import { survey, datum } from "./survey";
import { facade, platform, type Span } from "./registers";
import type { OriginalControls } from "./controls";
import type { District, Install, Plate, Wall, Pitch } from "./schema";

/** Stable addresses: removing a piece of trim does not renumber the
 * adjacent walls or alter the random streams of the garden modules. */
export function install<T extends Plate | Wall | Pitch>(
  schedule: Install<T>,
  district: District,
  prefix: string,
  build: (piece: T, stock: Finish, id: string) => void,
) {
  const groups = schedule[district];
  if (!groups) return;
  for (const stock of Object.keys(groups) as Finish[]) {
    for (const [index, piece] of (groups[stock] ?? []).entries()) {
      const name = district + "." + prefix + "." + stock + "." + index;
      const last = piece.at(-1);
      if (!last || typeof last === "number") build(piece, stock, name);
      else {
        const [count, dx, dy, dz] = last;
        // Regular flights, wall strips and panel rows have one owner and
        // variable pitch, not an independently expanded list of mesh files.
        for (let i = 0; i < count; i++)
          build(
            [
              piece[0] + i * dx,
              piece[1] + i * dy,
              piece[2] + i * dz,
              ...piece.slice(3, -1),
            ] as unknown as T,
            stock,
            name,
          );
      }
    }
  }
}
const span = (u: number, w: number, t: number, L = 0, R = 0): Span => ({
  start: 0,
  stop: t / u,
  leftStart: 0,
  rightStart: w / u,
  leftEnd: L / u,
  rightEnd: (w + R) / u,
});
/** The fan is split at section changes, never at texture boundaries. */
export function lay(k: Mason, c: OriginalControls, p: Plate, stock: Finish, id: string) {
  const [x, y, z, width, length, left, right] = p;
  const u = c.units;
  const f = survey(x, y, z, 0, datum.units / u);
  const b = span(u, width, Math.abs(length), left, right);
  if (stock === "pool") {
    k.face(
      id,
      "water",
      stock,
      f.at,
      f.p(b.leftEnd, 0, b.stop),
      f.p(b.rightEnd, 0, b.stop),
      f.p(b.rightStart, 0, 0),
    );
    return;
  }
  const purpose: Role =
    length < 0 ? "vault" : stock === "copper" ? "cornice" : stock === "spray" ? "bed" : "deck";
  platform(k, f, b, { id, stock, purpose, thickness: c.slab, contact: true }, 0, 0, length < 0);
}
/** Install from the weather face, extruding inward so a thicker wall
 * cannot move a street or push the jamb into a neighbouring portal. */
export function raise(k: Mason, c: OriginalControls, p: Wall, stock: Finish, id: string) {
  const [x, y, z, yaw, width, height, left = 0, right = 0] = p;
  const f = survey(x, y, z, (yaw * Math.PI) / 180, datum.units / c.units);
  const b = span(c.units, width, height, left, right);
  const trim = stock === "rib" && height < 36;
  facade(k, f, b, {
    id,
    stock,
    purpose: trim ? "course" : "wall",
    thickness: trim ? Math.min(c.masonry, c.projection) : c.masonry,
    contact: true,
  });
}

/** Derive a true sloped walking surface from the two rises. A long
 * inclined street must not become dozens of tiny horizontal treads. */
export function climb(k: Mason, c: OriginalControls, p: Pitch, stock: Finish, id: string) {
  const [x, y, z, w, d, hx, hz] = p;
  const f = survey(x, y, z, 0, datum.units / c.units);
  platform(
    k,
    f,
    span(c.units, w, d),
    { id, stock, purpose: "platform", thickness: c.slab, contact: true },
    hx / w,
    hz / d,
  );
}
