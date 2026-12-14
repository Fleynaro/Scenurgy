import type { Deck } from "../layout";
import type { Bus, V } from "../mesh";
import type { Bank, Span } from "./plan";
import { wall } from "./plan";

/** @param b - Section assembly.
 * @param id - Unoccupied bay path. @param deck - Current floor.
 * @param bank - Bank orientation. @param bay - Available run.
 * @param berth - Request bedding where a full berth fits, cabinetry elsewhere.
 * @returns True when a usable module fits. Never shorten a bunk below its
 * design length to fill a gap between an entrance and the next wheel. */
export function camp(
  b: Bus,
  id: string,
  deck: Deck,
  bank: Bank,
  bay: Span,
  berth: boolean,
): boolean {
  const { side } = bank;
  const length = berth ? 1.86 : Math.min(1.28, bay.hi - bay.lo - 0.08);
  const w = Math.min(berth ? 0.74 : 0.53, bank.width - 0.065);
  if (length < 0.68 || length > bay.hi - bay.lo - 0.08 || w < (berth ? 0.54 : 0.35)) return false;
  const x = side * (wall(b) - w / 2),
    z = (bay.hi + bay.lo) / 2,
    y = deck.floor;
  if (berth) {
    const base: V = [x, y + 0.18, z];
    b.box(id, "Berth", "timber", base, [w, 0.36, length]);
    b.proxy(id, base, [w, 0.36, length]);
    b.box(id + ".pad", "Mattress", "trim", [x, y + 0.426, z], [w, 0.132, length], 1);
    b.box(
      id + ".sheet",
      "Blanket",
      "fabric",
      [x, y + 0.515, z - 0.17],
      [w + 0.018, 0.046, length - 0.31],
      1,
    );
    b.box(
      id + ".pillow",
      "Pillow",
      "trim",
      [x, y + 0.543, z + length / 2 - 0.19],
      [w * 0.82, 0.102, 0.286],
      1,
    );
  } else {
    const base: V = [x, y + 0.414, z];
    b.add(id, "Galley", base, ["timber", "trim"], (m) => {
      m.box("timber", base, [w, 0.828, length]);
      m.box("trim", [x, y + 0.85, z], [w + 0.024, 0.044, length]);
    });
    b.proxy(id, base, [w, 0.828, length]);
    const edge = x - (side * w) / 2;
    for (const s of [-1, 1]) {
      const name = id + (s < 0 ? ".front" : ".rear");
      b.box(
        name,
        "CupboardDoor",
        "trim",
        [edge, y + 0.422, z + (s * length) / 4],
        [0.024, 0.722, length / 2 - 0.024],
        1,
      );
      b.box(
        name + ".pull",
        "DrawerPull",
        "steel",
        [edge - side * 0.023, y + 0.66, z + s * 0.067],
        [0.027, 0.125, 0.022],
        0,
      );
    }
    b.add(
      id + ".basin",
      "Sink",
      [x, y + 0.874, z],
      ["steel", "dash"],
      (m) => {
        m.box("steel", [x, y + 0.878, z], [w * 0.76, 0.012, 0.41]);
        m.box("dash", [x, y + 0.885, z], [w * 0.66, 0.004, 0.35]);
      },
      1,
    );
    b.add(
      id + ".tap",
      "Tap",
      [x, y + 0.874, z + 0.249],
      ["chrome"],
      (m) => {
        m.rod("chrome", [x, y + 0.872, z + 0.249], [x, y + 1.084, z + 0.249], 0.012);
        m.rod("chrome", [x, y + 1.084, z + 0.249], [x, y + 1.084, z + 0.09], 0.012);
      },
      0,
    );
  }
  return true;
}
