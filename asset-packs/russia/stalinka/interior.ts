import type { Draft, V } from "@scenurgy/buildings-pack/houses/draft";
import type { GalleryCameraLocation } from "@scenurgy/asset-sdk";
import type { BuildingSurvey } from "@scenurgy/buildings-pack/architecture";
import { installSection } from "../interiors/install";
import type { Stalinka } from "./parameters";

/** @param p - Measured street elevation. @param floor - Storey starting at zero.
 * @returns Finished walking height over the foundation. */
const datum = (p: Stalinka, floor: number) =>
  floor === 0 ? 0 : p.groundHeight + (floor - 1) * p.storeyHeight;

/** @param p - Street module. @param width - Clear span between party walls.
 * @returns Reserved dogleg width. Leave room for both side galleries even
 * at the minimum two-bay corner where each gallery is a communicating suite. */
const shaft = (p: Stalinka, width: number) => Math.min(3.8, p.bayWidth, width - 2.96);

/** @param d - Worker drawing. @param p - Street controls. @param x - Corner axis.
 * @param width - Inside span. @param leg - Return length measured from the corner.
 * @param core - Landing span. @returns Nothing. Two communicating wings share
 * the corner stair. Continue their separating wall to the rear elevation and
 * put the openings on the approach lines outside the stair enclosure. */
function extend(d: Draft, p: Stalinka, x: number, width: number, leg: number, core: number) {
  const bays = Math.max(1, Math.ceil(leg / 5.6));
  for (let f = 0; f < p.floors; f++) {
    const id = "return.f" + String(f + 1),
      y = p.plinth + datum(p, f);
    const clear = datum(p, f + 1) - datum(p, f) - 0.16;
    const at = (u: number, h: number, inward: number): V => [
      x + u,
      y + h,
      -p.depth / 2 + 0.28 - inward,
    ];
    d.group(id, "Apartment", at(0, 0, 0), "wing");
    d.box(
      id + ".deck",
      "FloorSlab",
      "wood",
      at(0, f ? -0.08 : 0.005, leg / 2),
      [width, f ? 0.16 : 0.01, leg],
      { parent: id, solid: true },
    );
    d.box(id + ".spine", "Partition", "worn", at(0, clear / 2, leg / 2), [0.14, clear, leg], {
      parent: id,
      solid: true,
    });
    for (let j = 1; j < bays; j++)
      for (const side of [-1, 1]) {
        const key = id + ".room" + String(j) + "." + String(side),
          z = (j * leg) / bays;
        const door = core / 2 + 0.74;
        for (const [suffix, lo, hi, base] of [
          ["in", 0.07, door - 0.5, 0],
          ["out", door + 0.5, width / 2, 0],
          ["head", door - 0.5, door + 0.5, 2.14],
        ] as const) {
          d.box(
            key + "." + suffix,
            base ? "DoorLintel" : "Partition",
            "worn",
            at((side * (lo + hi)) / 2, (base + clear) / 2, z),
            [hi - lo, clear - base, 0.14],
            { parent: id, solid: true },
          );
        }
      }
  }
}

/** @param d - Survey after openings have been resolved. @param p - Dimensions and controls.
 * @param corner - Signed tower centre, zero for a straight street. @param leg - Return length.
 * @returns One measured port per street axis and one for the taller pavilion if present. */
export function occupy(
  d: Draft,
  p: Stalinka,
  corner: number,
  leg: number,
): BuildingSurvey["entries"] {
  const module = (2 * p.flankBays + 1) * p.bayWidth;
  const entries: BuildingSurvey["entries"][number][] = [];
  const shops = new Set(
    [...d.groups.values()].filter((g) => g.type === "ShopWindow").map((g) => g.parent),
  );
  for (let i = 0; i < p.sections + Number(!!corner); i++) {
    const tower = i === p.sections;
    const id = tower ? "inside.pavilion" : "inside.s" + String(i);
    const x = tower ? corner : module * (i + 0.5 - p.sections / 2);
    const width = (tower ? p.pavilionBays * p.bayWidth : module) - 0.56;
    const core = shaft(p, width),
      depth = p.depth - 0.56;
    const floors = p.floors + (tower ? p.extraFloors : 0);
    const at = (u: number, y: number, z: number): V => [x + u, p.plinth + y, depth / 2 - z];
    // Read the exact frontage decision (including seeded shop rhythm), so
    // altering one shop window affects the programme only in that half-wing.
    const retail = (side: number) => {
      const n = tower ? p.pavilionBays : 2 * p.flankBays + 1;
      const start = tower ? 0 : i * n;
      for (let k = 0; k < n; k++)
        if (
          (k + 0.5 - n / 2) * side > 0 &&
          shops.has((tower ? "corner" : "street") + ".front.b" + String(start + k))
        )
          return true;
      return false;
    };
    const left = retail(-1),
      right = retail(1);
    installSection(
      d,
      id,
      {
        width,
        depth,
        core,
        groundRise: p.groundHeight,
        rise: p.storeyHeight,
        floors,
        gallery: tower,
        use: (f, s) => (!f && (s < 0 ? left : right) ? "shop" : "flat"),
        sample: (k) => d.random(id + "." + k),
      },
      at,
    );
    const span = (width - core) / 2;
    for (let f = 0; f < floors; f++)
      for (const side of [-1, 1]) {
        const shop = !f && (side < 0 ? left : right);
        d.box(
          id + ".finish" + String(f) + "." + String(side),
          "FloorSlab",
          shop ? "stone" : "wood",
          at((side * (core + span)) / 2, datum(p, f) + 0.005, depth / 2),
          [span, 0.01, depth],
          { parent: "building" },
        );
      }
    if (!tower && i + 1 < p.sections) {
      const height = datum(p, p.floors);
      d.box(
        id + ".party",
        "Partition",
        "worn",
        at(module / 2, height / 2, depth / 2),
        [0.56, height, depth],
        { parent: "building", solid: true },
      );
    }
    if (tower && leg) extend(d, p, x, width, leg, core);
    entries.push({
      id: id + ".threshold",
      position: at(0, 0, -0.28 - (tower ? 0 : p.projection)),
      yaw: 0,
    });
  }
  return entries;
}

/** @param p - Built assignment. @returns Entry and upper apartment views along the first axis. */
export function views(p: Stalinka): readonly GalleryCameraLocation[] {
  const module = (2 * p.flankBays + 1) * p.bayWidth,
    x = module * (0.5 - p.sections / 2),
    z = p.depth / 2 - 0.28;
  const y = p.plinth + p.groundHeight;
  const u = x + shaft(p, module - 0.56) / 2 + 0.66;
  return [
    {
      id: "stairs",
      label: "Raised vestibule",
      description: "First apartment landing",
      eye: [x, p.plinth + 1.58, z - 0.09],
      target: [x - 0.65, p.plinth + 1.61, z - 4],
      fov: 1.26,
      owners: ["inside.s0.f1.hall.step0"],
    },
    {
      id: "flat",
      label: "Upstairs flat",
      description: "Residential floor above the shop level",
      eye: [u, y + 1.58, z - 0.48],
      target: [u + 0.58, y + 1.39, z - 4],
      fov: 1.32,
      owners: ["inside.s0.f2.right.flat.entry.head"],
    },
  ];
}
