import type { Vec3 } from "@scenurgy/contracts";
import { port } from "../plan";
import { Jig, signs } from "../stock";
import { controls, type Detail, type Edits } from "../controls";

/** One freestanding crate. The base datum stays on the support; changing
 * the cap fraction never changes the support pitch of the next tier.
 * Stamp into a common material writer when composing dozens of identical
 * cases to avoid separate GPU draws per latch or per crate. */
export function stampCase(w: Jig, name: string, at: Vec3) {
  const [x, y, z] = at;
  const { caseWidth: width, caseDepth: depth, caseHeight: h, cap, clasps, inset } = w.c;
  const lid = h * cap;
  w.partAt(name, "case", at);
  w.box(name + ".body", "case", "frame", [x, y + h / 2, z], [width, h, depth], true);
  // 25 mm lid overhang and 1 cm head space keep stacked seams readable.
  w.box(
    name + ".lid",
    "plate",
    "wall",
    [x, y + h - lid / 2 - 0.01, z],
    [width + 0.05, lid, depth + 0.05],
  );
  for (const s of signs) {
    const side = name + (s < 0 ? ".front" : ".back"),
      plane = z + (s * depth) / 2;
    w.box(
      side,
      "insert",
      "shadow",
      [x, y + h * 0.43, plane + s * 0.012],
      [width * inset, h * 0.39, 0.025],
    );
    if (w.lod !== 2) {
      w.box(
        side + ".handle",
        "handle",
        "steel",
        [x, y + h * 0.56, plane + s * 0.04],
        [width * inset * 0.65, 0.067, 0.11],
      );
      for (let j = 0; j < clasps; j++) {
        const cx = x + width * 0.78 * ((j + 0.5) / clasps - 0.5) * 1.16;
        const id = side + ".latch" + String(j);
        w.box(id, "latch", "guide", [cx, y + h - lid, plane + s * 0.044], [0.11, h * 0.16, 0.07]);
        if (!w.lod)
          w.box(
            id + ".pin",
            "handle",
            "steel",
            [cx, y + h - lid, plane + s * 0.084],
            [0.078, 0.05, 0.02],
          );
      }
    }
  }
}
/** Two opposite floor-normal seats permit independent stacking. */
export function buildTempleCargoCase(lod: Detail = 0, edits: Edits = {}) {
  const c = controls({ ...edits, lod }),
    w = new Jig(c, lod, "case");
  return w.make(() => {
    stampCase(w, "case", [0, 0, 0]);
  }, [
    port("sole", "cargoSeat", [0, 0, 0], "down"),
    port("lid", "cargoSeat", [0, c.caseHeight, 0], "up"),
  ]);
}
