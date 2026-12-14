import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { stampHardware } from "./hardware";
import { tooling } from "../fittings";
import type { Vec3 } from "@scenurgy/contracts";
import { galleryArticulation } from "@scenurgy/asset-sdk/gallery-provider";
import { MECHANISM_TICKS_PER_SECOND } from "@scenurgy/asset-sdk/mechanisms";
import { port } from "../plan";
import { Jig, signs } from "../stock";
import { controls, type Detail, type Edits } from "../controls";

/** One freestanding crate. The base datum stays on the support; changing
 * the cap fraction never changes the support pitch of the next tier.
 * Stamp into a common material writer when composing dozens of identical
 * cases to avoid separate GPU draws per latch or per crate. */
export function stampCase(w: Jig, name: string, at: Vec3, inspect = false, relief = 0) {
  const [x, y, z] = at;
  const { caseWidth: width, caseDepth: depth, caseHeight: h, cap, clasps, inset } = w.c;
  const lid = h * cap;
  w.partAt(name, "case", at);
  const low = h - lid - 0.01;
  if (inspect) {
    // A real hollow crate for Models. Keep the old solid stacking surrogate
    // for existing room layouts. Five fitted plates form the usable liner.
    const wall = Math.max(0.033, 0.036 * Math.min(width, depth));
    const floor = Math.max(0.048, h * 0.07);
    w.box(name + ".base", "case", "frame", [x, y + floor / 2, z], [width, floor, depth], true);
    for (const s of signs) {
      const suffix = s < 0 ? "left" : "right";
      const centreY = y + (low + floor) / 2;
      w.box(
        name + ".liner.side." + suffix,
        "case",
        "frame",
        [x + (s * (width - wall)) / 2, centreY, z],
        [wall, low - floor, depth],
        true,
      );
      w.box(
        name + ".liner.end." + suffix,
        "case",
        "frame",
        [x, centreY, z + (s * (depth - wall)) / 2],
        [width - 2 * wall, low - floor, wall],
        true,
      );
    }
    // Nonmoving hinge barrels sit behind the mouth. The lid's underside
    // meets the wall exactly and sweeps up, never into the usable volume.
    for (const s of signs)
      w.box(
        name + (s < 0 ? ".hinge.left" : ".hinge.right"),
        "handle",
        "steel",
        [x + s * width * 0.28, y + low, z + depth / 2 + 0.025],
        [0.13, 0.054, 0.065],
      );
    if (relief) {
      stampHardware(w, name, at, low, lid, relief);
      return;
    }
  } else w.box(name + ".body", "case", "frame", [x, y + h / 2, z], [width, h, depth], true);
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
        const latchY = y + (inspect ? low - h * 0.087 : h - lid);
        w.box(id, "latch", "guide", [cx, latchY, plane + s * 0.044], [0.11, h * 0.16, 0.07]);
        if (!w.lod)
          w.box(
            id + ".pin",
            "handle",
            "steel",
            [cx, latchY, plane + s * 0.084],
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

/** Independent Models edition; no signed or piled room case is substituted. */
export async function buildTempleCargoCaseInspection(
  lod: Detail = 0,
  edits: Edits = {},
  quality: GalleryGeometryQuality = "standard",
) {
  const c = controls({ ...edits, lod });
  const w = new Jig(c, lod, "case");
  const result = await w.make(() => {
    stampCase(w, "case", [0, 0, 0], true, tooling(lod, quality));
  }, [
    port("sole", "cargoSeat", [0, 0, 0], "down"),
    port("lid", "cargoSeat", [0, c.caseHeight, 0], "up"),
  ]);
  const articulation = galleryArticulation([
    {
      id: "lid",
      label: "Cargo lid",
      initial: 0,
      durationTicks: MECHANISM_TICKS_PER_SECOND,
      motions: [
        {
          root: "case.lid",
          kind: "hinge",
          axis: [1, 0, 0],
          pivot: [0, c.caseHeight * (1 - c.cap) - 0.01, c.caseDepth / 2 + 0.025],
          radians: Math.PI * 0.58,
        },
      ],
    },
  ]);
  articulation.capture(result.construction);
  return articulation.publish(result);
}
