import type { GalleryCameraLocation } from "@scenurgy/asset-sdk";
import type { Draft, V } from "../houses/draft";
import { closeDecks } from "../apartments/interior/tiles";
import type { Circus } from "./index";
import { ringPoint, roofAt } from "./layout";

/** @param p - Measured rotunda. @returns A circular sand ring and symmetric
 * banks fitted inside the short axis. Rear dressing rooms are reserved
 * separately. The widest aisle can never make a negative terrace. */
function programme(p: Circus) {
  const radius = Math.min(p.width, p.depth) / 2;
  const ring = Math.min(6.5, 0.43 * radius);
  const start = ring + 0.93,
    rows = Math.min(9, Math.floor((radius - start - 1.42) / 0.67));
  const backstage = (0.59 * p.depth) / 2,
    wing = Math.min(6, p.width * 0.17);
  return { ring, start, rows, backstage, wing };
}

/** @param d - Worker draft. @param p - Survey controls. @param floor - Finished datum.
 * @param gap - Entry half-angle in radians. @param n - Drum chord count.
 * @returns Nothing. Close the convex ring right up to the portal chord. The
 * shared slab cutter uses solid scan strips plus exact thin edge cheeks. */
function foundation(d: Draft, p: Circus, floor: number, gap: number, n: number) {
  const points = Array.from({ length: n + 1 }, (_, i) =>
    ringPoint(p, gap + ((2 * Math.PI - 2 * gap) * i) / n, 1, 0),
  );
  for (const y of [0, floor])
    d.face(
      "concourse.base",
      "FloorSlab",
      "floor",
      [0, y ? 1 : -1, 0],
      points.map(([x, , z]): V => [x, y, z]),
      { parent: "concourse" },
    );
  closeDecks(d);
}

/** @param d - Worker draft. @param p - Shell. @param floor - Concourse height.
 * @returns Nothing. Two backstage suites sit within the rear chord. The
 * streetward returns stop at an open door, and a common partition admits
 * a new room-to-room passage when its stock is removed. */
function dressingRooms(d: Draft, p: Circus, floor: number) {
  const { backstage, wing } = programme(p),
    depth = Math.min(4, p.depth * 0.115);
  const h = Math.min(3.35, p.eaves - floor - 0.42),
    z = -backstage;
  const o = { parent: "concourse", solid: true };
  d.box(
    "service.party",
    "Partition",
    "plaster",
    [0, floor + h / 2, z - depth / 2],
    [0.12, h, depth],
    o,
  );
  d.box(
    "service.back",
    "Partition",
    "plaster",
    [0, floor + h / 2, z - depth],
    [2 * wing + 0.12, h, 0.12],
    o,
  );
  d.box(
    "service.lid",
    "RoofDeck",
    "wood",
    [0, floor + h + 0.08, z - depth / 2],
    [2 * wing + 0.24, 0.16, depth + 0.24],
    o,
  );
  for (const side of [-1, 1]) {
    const id = side < 0 ? "service.left" : "service.right";
    d.box(
      id + ".side",
      "Partition",
      "plaster",
      [side * wing, floor + h / 2, z - depth / 2],
      [0.12, h, depth - 0.12],
      o,
    );
    const length = (wing - 1.16) / 2;
    for (const sign of [-1, 1]) {
      const x = (side * wing) / 2 + sign * (length / 2 + 0.58);
      d.box(id + ".front", "Partition", "plaster", [x, floor + h / 2, z], [length, h, 0.12], o);
      if (!d.level)
        d.box(
          id + ".trim",
          "DoorJamb",
          "accent",
          [(side * wing) / 2 + sign * 0.566, floor + 1.055, z + 0.052],
          [0.106, 2.11, 0.125],
          o,
        );
    }
    d.box(
      id + ".head",
      "DoorLintel",
      "accent",
      [(side * wing) / 2, floor + (h + 2.11) / 2, z],
      [1.16, h - 2.11, 0.15],
      o,
    );
  }
}

/** @param d - Working stock. @param p - Validated venue. @param floor - Concourse datum.
 * @param gap - Street portal half-angle. @param n - Wall stations.
 * @returns Eye-level camera stations. Stairs and aisles follow the same
 * polar frame regardless of detail. The sand finish is recessed into the
 * plane of the apron with a low painted curb interrupted on both axes. */
export function arena(
  d: Draft,
  p: Circus,
  floor: number,
  gap: number,
  n: number,
): readonly GalleryCameraLocation[] {
  foundation(d, p, floor, gap, n);
  dressingRooms(d, p, floor);
  const { start, rows, ring, backstage, wing } = programme(p);
  const options = { parent: "concourse", solid: true };
  const polar = (a: number, r: number, y: number): V => [
    Math.sin(a) * r,
    floor + y,
    Math.cos(a) * r,
  ];
  // The circular inlay stands only 8 mm above its supporting slab.
  // The two radial openings line up with the lobby and backstage.
  for (let k = 0; k < 48; k++) {
    const a = (k * Math.PI) / 24,
      b = ((k + 1) * Math.PI) / 24;
    d.face(
      "ring.surface",
      "Inlay",
      "worn",
      [0, 1, 0],
      [[0, floor + 0.008, 0], polar(a, ring, 0.008), polar(b, ring, 0.008)],
      { parent: "concourse" },
    );
    if (Math.min(Math.abs(Math.sin(a)), Math.abs(Math.sin(b))) * ring < 1.08) continue;
    d.beam(
      "ring.curb",
      "Partition",
      "accent",
      polar(a, ring, 0.132),
      polar(b, ring, 0.132),
      0.264,
      0.17,
      options,
    );
    if (d.level < 2)
      d.beam(
        "ring.cap",
        "Skirting",
        "wood",
        polar(a, ring, 0.285),
        polar(b, ring, 0.285),
        0.052,
        0.21,
        { parent: "concourse" },
      );
  }
  for (const side of [-1, 1]) {
    const sweep = 0.86;
    for (let j = 0; j < rows; j++) {
      const radius = start + 0.67 * (j + 0.5),
        height = 0.172 * (j + 1);
      // Keep the entire wedge out of the service doorway approach. Both
      // ends shorten together, retaining a central flight in the widest bay.
      const reach = Math.min(sweep, Math.asin(Math.min(1, (backstage - 1.17) / (radius + 0.34))));
      for (let k = 0; k < 12; k++) {
        // Merge the two central chords. A joint exactly on the access
        // axis leaves a triangular crack at the outside of every riser.
        if (k === 6) continue;
        const end = k === 5 ? 7 : k + 1;
        const a = side * (Math.PI / 2 - reach + (2 * reach * k) / 12),
          b = a + (side * 2 * reach * (end - k)) / 12;
        const key = "terrace." + String(j);
        d.beam(
          key,
          "StairTread",
          j % 2 ? "wood" : "stone",
          polar(a, radius, height / 2),
          polar(b, radius, height / 2),
          height,
          0.685,
          options,
        );
        if (d.level === 0 && k !== 5)
          d.beam(
            key + ".edge",
            "Skirting",
            "accent",
            polar(a, radius - 0.343, height - 0.04),
            polar(b, radius - 0.343, height - 0.04),
            0.055,
            0.025,
            { parent: "concourse" },
          );
      }
    }
  }
  // The crown and radial soffits frame the ring without baking light.
  for (let k = 0; k < 16; k++) {
    const a = (k * Math.PI) / 8,
      b = ((k + 1) * Math.PI) / 8,
      y = p.eaves - floor - 0.45;
    const key = "rig." + String(k);
    d.beam(key, "RoofRib", "rail", polar(a, ring, y), polar(b, ring, y), 0.14, 0.16, {
      parent: "roof-frame",
    });
    if (d.level < 2) {
      const at = polar((a + b) / 2, ring, y - 0.13);
      d.box(key + ".light", "CanopyLight", "light", at, [0.44, 0.13, 0.23], {
        parent: "roof-frame",
        rotateY: (a + b) / 2,
      });
      const r = ring / (p.width / 2);
      const anchor = Math.min(1, Math.hypot(r * Math.sin(a), (ring * Math.cos(a)) / (p.depth / 2)));
      const top = roofAt(p, Math.max(anchor, p.lantern));
      d.box(
        key + ".rod",
        "RoofRib",
        "metal",
        polar(a, ring, (top - floor + y) / 2),
        [0.054, top - floor - y, 0.054],
        { parent: "roof-frame" },
      );
    }
  }
  return [
    {
      id: "ring",
      label: "Performance ring",
      description: "Concourse, ring and backstage entrances",
      eye: [0, floor + 1.62, ring + 1.26],
      target: [0, floor + 1.45, -1],
      fov: 1.55,
      owners: ["ring.surface"],
    },
    {
      id: "bank",
      label: "Side terrace",
      description: "Stepped public gallery",
      eye: [-Math.min(ring * 0.62, wing), floor + 1.61, -backstage + 0.6],
      target: [start + 1, floor + 1.12, 1.3],
      fov: 1.5,
      owners: ["terrace.0"],
    },
  ];
}
