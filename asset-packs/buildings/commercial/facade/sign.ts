import { legend, tenantName } from "./lettering";
import type { Elevation, Opening } from "./wall";

/** @param wall - Exterior face with a designated entrance.
 * @param door - Clear opening fixing the horizontal sign axis.
 * @param n - Forward face of the canopy, or the bare wall if none was built.
 * @param y - Height of the support above the walking surface.
 * @param support - Width available for the backing plate, metres.
 * @param lit - The installed lamps still work in this seeded condition.
 * Fit the whole use label on a backing plate. Each occurrence owns its strokes.
 * Plates use cropped, flat paint at distance only on named street programmes. */
export function sign(
  wall: Elevation,
  door: Opening,
  n: number,
  y: number,
  support: number,
  lit: boolean,
): void {
  const { d, p, edge, length } = wall;
  if (!p.signage) return;
  const tenant = tenantName(p.groundUse, d.random(edge.id + ".occupant"), p.tenant, p.signScript);
  // These are civic entrances, not tenants. A club plate and an outpatient
  // clinic use different names even when they share the same facade kit.
  const title = p.signScript === "cyrillic" && p.purpose === "clinic" ? "ПОЛИКЛИНИКА"
    : p.signScript === "cyrillic" && p.purpose === "community" ? "ДК" : p.purpose.toUpperCase();
  const text = tenant ?? title;
  const id = edge.id + ".sign";
  const span = Math.min(
    support,
    door.width + 0.4 + 3 * p.signage,
    2 * Math.min(door.u, length - door.u) - 0.06,
  );
  // A nominal 0.3–0.8 m plate projects just 90 mm. At the shortest storey
  // reduce its height to clear both the soffit and a 2.25 m opening below.
  const height = Math.min(
    0.3 + 0.5 * p.signage,
    2 * (y - door.head - 0.05),
    2 * (wall.height - y - 0.025),
  );
  wall.box(
    edge.id,
    "sign",
    "Sign",
    p.abandonment > 0.8 ? "worn" : "panel",
    [door.u, y, n + 0.045],
    [span, height, 0.09],
  );
  if (d.level === 2 && !tenant && p.groundUse !== "lobby") return;
  const unit = legend(wall, id, text, door.u, y, n + 0.09, span, height, lit);
  const offset = door.u - ((text.length * 3 - 1) * unit) / 2;
  // Carry a short rule from each edge towards the title on wider signs.
  const lengthFree = offset - door.u + span / 2 - 2 * unit;
  if (lengthFree > unit && d.level === 0)
    for (const s of [-1, 1])
      wall.box(
        edge.id,
        "sign",
        "Sign",
        "accent",
        [door.u + s * ((span - lengthFree) / 2 - unit), y, n + 0.102],
        [lengthFree, unit * 0.48, 0.024],
      );
}
