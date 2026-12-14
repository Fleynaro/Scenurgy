import type { Draft, Shape, V } from "./draft";
import type { House } from "./parameters";

/** Positive owner-local X/Z limits for the canopy in metres. The Site
 * receiver must still verify the complete house and its actual entrance. */
export interface HouseCanopyReserve {
  /** Exterior half-span of the signed bearing, measured from the local centre. */
  readonly halfWidth: number;
  /** Forward edge of the bearing in the same +Z frame as the exterior door. */
  readonly front: number;
}

const canopy = {
  // Metres. The lip and strip wrap the deck nose; inset joints interrupt it.
  // Each arm anchors just proud of the wall and stops within the projecting
  // rim, leaving space for its service conduit. Reuse the native section
  // dimensions in the reservation check so no coarse box is mistaken for
  // a bound on the tilted load-bearing or polished visual stock.
  lipHalfDepth: 0.09,
  stripAhead: 0.19,
  stripDepth: 0.024,
  jointInset: 0.3,
  jointDepth: 1.1,
  footSide: 0.015,
  footFront: 0.08,
  tipSide: 0.3,
  tipBack: 0.13,
  armTechnical: 0.44,
  armTimber: 0.26,
  armDepth: 0.42,
  conduitOffset: 0.22,
  conduitWidth: 0.065,
  conduitDepth: 0.16,
} as const;

/** Additional optically addressable features introduced by the second exterior edition. */
export const frontageTypes = [
  "Buttress",
  "Pinnacle",
  "Outrigger",
  "Sunshade",
  "RoofVent",
  "Louvre",
  "ExpansionJoint",
] as const;

/**
 * @param d - Current survey in metres, street towards positive Z.
 * @param p - Independent architectural influences. No example name participates.
 * @param reserve - Optional exact envelope for the projecting canopy.
 * The corner zone is free of traffic even at the maximum balcony width, which
 * stops 300 mm short of either side. Keep the inner face of each support inside
 * this strip. The cheek extends forward, away from the garage and the eaves.
 */
export function frontage(d: Draft, p: House, reserve?: HouseCanopyReserve): void {
  const top = p.plinth + p.floors * p.storeyHeight;
  const balcony = d.shapes.find((s) => s.id === "balcony.cover");
  const flat = d.shapes.some((s) => s.id === "roof.deck");
  // The timber band wraps a real slab. A glazed balcony does not imply a flat
  // roof, nor does a flat roof require a balcony. Section depth follows intensity.
  if (balcony && p.modern > 0.45) apron(d, balcony, p);
  if (p.gothic > 0.45) buttresses(d, p, top);
  // Eaves in a pitched section already shelter the upper heads. Only a horizontal
  // parapet can accept this cantilever and the pair of rooftop ventilation banks.
  if (!flat) return;
  const reach = Math.max(p.modern, p.scifi);
  if (reach > 0.45) shade(d, p, top, reach, balcony, reserve);
  if (p.scifi > 0.45) vents(d, p, top);
}

/**
 * @param d - Draft after the terrace pass. @param slab - Actual deck, including any resized door.
 * @param p - Material influence and weathering. The screen sits 90 mm outside
 * the balcony edge. Cover only the lower rail so standing occupants retain a view.
 */
function apron(d: Draft, slab: Shape, p: House): void {
  const width = slab.size[0] + 0.16;
  const z = slab.center[2] + slab.size[2] / 2 + 0.135;
  const low = slab.center[1] - 0.13;
  const height = 0.32 + 0.62 * p.modern;
  const parent = "balcony.apron";
  // The backing folds underneath the edge, touching the 160 mm concrete slab.
  d.box(parent, "Fascia", "beam", [0, low + height / 2, z - 0.031], [width, height, 0.051], {
    parent: "balcony",
  });
  d.box(parent + ".return", "Soffit", "beam", [0, low + 0.025, z - 0.096], [width, 0.05, 0.18], {
    parent,
  });
  if (d.level === 2) return;
  // Divide the available height into whole courses of about 150 mm, with a dark
  // 12 mm reveal. At Mid the screen reads as one continuous surface.
  const rows = d.level === 0 ? Math.ceil(height / 0.15) : 1;
  const rise = height / rows;
  for (let i = 0; i < rows; i++) {
    const id = parent + ".board" + String(i);
    d.box(
      id,
      "Clapboard",
      d.random(id) < p.abandonment * 0.65 ? "worn" : "wood",
      [0, low + rise * (i + 0.5), z + 0.012],
      [width - 0.012, rise - 0.012, 0.036],
      { parent },
    );
  }
}

/**
 * @param d - Output. @param p - Eave depth and independent pointed/technical influences.
 * @param top - Finished bearing height, metres above grade.
 * Each front pier steps down in section above its coping. The point is beyond the
 * roof overhang, so even a deep hip or an explicit flat roof cannot clip its faces.
 */
function buttresses(d: Draft, p: House, top: number): void {
  const radius = 0.2 + 0.085 * p.gothic;
  const reach = p.overhang + 2 * radius + 0.18;
  const crown = top + 0.34 + p.ornament * 0.65;
  for (const sign of [-1, 1]) {
    const x = sign * (p.width / 2 + 0.08);
    const z = p.depth / 2 + reach - radius;
    const parent = "buttress" + String(sign);
    // The shaft carries the projecting nose back to the building. A horizontal
    // string course divides floors without widening the contact proxy into a rail.
    const h = top - 0.29;
    d.box(
      parent,
      "Buttress",
      "stone",
      [x, h / 2, p.depth / 2 + reach / 2],
      [2 * radius, h, reach],
      { solid: true },
    );
    d.box(
      parent + ".neck",
      "WallPier",
      "stone",
      [x, (h + crown) / 2, z],
      [radius * 1.88, crown - h, radius * 1.88],
      { parent },
    );
    if (d.level < 2) {
      for (let floor = 0; floor < p.floors; floor++) {
        const y = p.plinth + floor * p.storeyHeight + 0.23;
        d.box(
          parent + ".band" + String(floor),
          "Cornice",
          "trim",
          [x, y, p.depth / 2 + reach / 2 + 0.04],
          [radius * 2 + 0.105, 0.18, reach + 0.08],
          { parent },
        );
      }
      d.box(
        parent + ".cap",
        "Coping",
        "trim",
        [x, crown - 0.09, z],
        [radius * 2.6, 0.18, radius * 2.6],
        { parent },
      );
    }
    // Four planar triangles share one apex. Supply the exterior face direction
    // independently of corner winding so reflected towers remain front-facing.
    const r = radius * 1.16;
    const apex: V = [x, crown + 0.8 + 1.5 * p.gothic * p.ornament, z];
    for (const side of [-1, 1]) {
      const id = parent + ".spire";
      d.face(
        id,
        "Pinnacle",
        "roof",
        [side, 0, 0],
        [[x + side * r, crown, z - r], [x + side * r, crown, z + r], apex],
        { parent },
      );
      d.face(
        id,
        "Pinnacle",
        "roof",
        [0, 0, side],
        [[x - r, crown, z + side * r], [x + r, crown, z + side * r], apex],
        { parent },
      );
    }
  }
}

/** @param p - Fixed native building envelope in metres.
 * @param limit - The independently reserved lateral and forward extents.
 * @param tech - Use the native technical sections. @param end - Desired Z rim.
 * @param half - Desired lateral rim. @returns The supported pair of rim positions.
 * Both tiers reserve the near representation's largest section even where a
 * distance level omits the added electrical or expansion-joint stock. */
function fitCanopy(p: House, limit: HouseCanopyReserve, tech: boolean, end: number, half: number) {
  if (
    !Number.isFinite(limit.front) ||
    !Number.isFinite(limit.halfWidth) ||
    limit.front <= 0 ||
    limit.halfWidth <= 0
  )
    throw RangeError("Invalid native canopy reserve");
  // Vertices eventually enter Float32 buffers. Two relative binary ULPs
  // inside the grant avoid rounding a fitted face into a spill.
  const frontLimit = limit.front - Math.max(1, limit.front) * 2 ** -22;
  const sideLimit = limit.halfWidth - Math.max(1, limit.halfWidth) * 2 ** -22;
  const front = p.depth / 2;
  const edge = p.width / 2;
  const arms = p.gothic <= 0.45;
  let beyondFront = 2 * canopy.lipHalfDepth;
  let beyondSide = 0;
  if (tech) beyondFront = Math.max(beyondFront, canopy.stripAhead + canopy.stripDepth / 2);
  if (arms) {
    // A rotated rectangular beam stays inside the radius of its section.
    // The conduit centre can shift up to the full perpendicular offset.
    const beam = Math.hypot(
      (tech ? canopy.armTechnical : canopy.armTimber) / 2,
      canopy.armDepth / 2,
    );
    const conduit =
      canopy.conduitOffset + Math.hypot(canopy.conduitWidth / 2, canopy.conduitDepth / 2);
    const radius = tech ? Math.max(beam, conduit) : beam;
    if (
      edge + canopy.footSide + radius > sideLimit ||
      front + canopy.footFront + radius > frontLimit
    )
      throw RangeError("Site canopy has no room for its fixed wall bearings");
    beyondFront = Math.max(beyondFront, radius - canopy.tipBack);
    if (tech) {
      beyondFront = Math.max(beyondFront, canopy.jointDepth / 2 - canopy.jointInset);
      beyondSide = Math.max(0, radius - canopy.tipSide);
    }
  }
  // Clamp to the available space, not a global trim factor. In particular
  // the wall and roof datums, eave and rear edge of the shade cannot move.
  const frontEnd = Math.min(end, frontLimit - beyondFront);
  const sideEnd = Math.min(half, sideLimit - beyondSide);
  // The tip centre must still enter the deck body, not stop short of its
  // start at the eave. A back-facing, zero-area or disconnected arm is
  // not a smaller shade;
  // only the ordinary planner may try a wider parcel or another offer.
  const deckStart = front + p.overhang;
  if (
    frontEnd <= deckStart ||
    sideEnd <= edge ||
    (arms && frontEnd - canopy.tipBack <= Math.max(deckStart, front + canopy.footFront))
  )
    throw RangeError("Site canopy has no room for a complete attached span");
  return { end: frontEnd, half: sideEnd };
}

/**
 * @param d - Flat-roof assembly. @param p - Envelope and influence controls.
 * @param top - Wall height. @param reach - Stronger influence sizes the shared canopy.
 * @param balcony - Installed deck, if any. @param reserve - Available positive X/Z extents.
 * Projection is measured from the deck nose
 * or from the eave when no deck is present. The soffit stays above the top door.
 */
function shade(
  d: Draft,
  p: House,
  top: number,
  reach: number,
  balcony?: Shape,
  reserve?: HouseCanopyReserve,
): void {
  const tech = p.scifi > 0.45;
  const front = p.depth / 2;
  const start = front + p.overhang;
  const nativeEnd =
    front + Math.max(p.overhang + 0.55, balcony?.size[2] ?? 0) + 0.24 + reach * 0.32;
  const nativeHalf = p.width / 2 + p.overhang + (tech ? 0.54 * p.scifi : 0);
  const { end, half } = reserve
    ? fitCanopy(p, reserve, tech, nativeEnd, nativeHalf)
    : { end: nativeEnd, half: nativeHalf };
  const parent = "roof.shade";
  const y = top + 0.21;
  // Sit the projecting plane against the existing parapet. Its outer beam and
  // the dark recess under its lip are distinct targets at inspection distance.
  d.box(
    parent,
    "Sunshade",
    tech ? "panel" : "trim",
    [0, y, (start + end) / 2],
    [half * 2, 0.46, end - start],
    { parent: "roof" },
  );
  d.box(
    parent + ".lip",
    "Fascia",
    "trim",
    [0, y + 0.05, end + canopy.lipHalfDepth],
    [half * 2, 0.55, 2 * canopy.lipHalfDepth],
    {
      parent,
    },
  );
  if (tech && d.level < 2) {
    d.box(
      parent + ".strip",
      "LightStrip",
      "light",
      [0, y - 0.13, end + canopy.stripAhead],
      [half * 1.85, 0.084, canopy.stripDepth],
      { parent },
    );
  }
  for (const sign of [-1, 1]) {
    // A masonry buttress already carries this corner when influences are combined.
    if (p.gothic > 0.45) continue;
    // The strut never enters an aperture. It runs out and up from a corner,
    // leaving the balcony path clear even at the minimum 2.8 m storey height.
    const id = parent + ".arm" + String(sign);
    const offset = sign * (p.width / 2 + canopy.footSide);
    const foot: V = [offset, top - (tech ? p.storeyHeight * 0.83 : 0.48), front + canopy.footFront];
    const tip: V = [
      tech ? sign * (half - canopy.tipSide) : offset,
      top + 0.025,
      end - canopy.tipBack,
    ];
    d.beam(
      id,
      "Outrigger",
      tech ? "dark" : "trim",
      foot,
      tip,
      tech ? canopy.armTechnical : canopy.armTimber,
      canopy.armDepth,
      {
        parent,
        solid: true,
      },
    );
    if (!tech || d.level === 2) continue;
    // Seat the strip in the lower face of the raking beam. In the vertical
    // plane of the arm the downward normal is (rise, -run) / length. Project
    // the first component back into XZ, keeping the 65 mm conduit centre on
    // the 220 mm half-depth plane at every roof projection and storey height.
    const dx = tip[0] - foot[0],
      dy = tip[1] - foot[1],
      dz = tip[2] - foot[2];
    const run = Math.hypot(dx, dz);
    const offsetPerMetre = canopy.conduitOffset / Math.hypot(run, dy);
    const horizontal = (offsetPerMetre * dy) / run;
    /** @param point - Arm endpoint. @returns Station on the underside. */
    const shifted = (point: V): V => [
      point[0] + horizontal * dx,
      point[1] - offsetPerMetre * run,
      point[2] + horizontal * dz,
    ];
    d.beam(
      id + ".conduit",
      "LightStrip",
      "light",
      shifted(foot),
      shifted(tip),
      canopy.conduitWidth,
      canopy.conduitDepth,
      {
        parent: id,
      },
    );
    // Segmented outriggers and dark sockets articulate the long edge of the
    // wing without inserting mechanical detail into the occupied storey.
    d.box(
      id + ".joint",
      "ExpansionJoint",
      "dark",
      [sign * (half - 0.58), y + 0.05, end - canopy.jointInset],
      [0.78, 0.68, canopy.jointDepth],
      { parent: id },
    );
  }
}

/**
 * @param d - Output roof. @param p - Technical intensity and weathering.
 * @param top - Top wall bearing. Both banks live on the positive X half,
 * clear of the chimney, whose flashing is on the negative side.
 */
function vents(d: Draft, p: House, top: number): void {
  const x = p.width * 0.205;
  const w = p.width * 0.32;
  const depth = p.depth * 0.23;
  const height = 0.44 + 0.64 * p.scifi;
  for (const side of [-1, 1]) {
    const parent = "roof.vent" + String(side);
    const z = side * p.depth * 0.16;
    // The case grows from the upper deck face. The shallow black grille sits
    // beneath the louvres and survives their omission at long range.
    const y = top + 0.2 + height;
    d.box(parent, "RoofVent", "metal", [x, y - height / 2, z], [w, height, depth], {
      parent: "roof",
      solid: true,
    });
    d.box(parent + ".rim", "Fascia", "trim", [x, y - 0.12, z], [w + 0.24, 0.24, depth + 0.24], {
      parent,
    });
    d.box(
      parent + ".grille",
      "Infill",
      "dark",
      [x, y + 0.014, z],
      [w - 0.22, 0.028, depth - 0.22],
      { parent },
    );
    if (d.level === 2) continue;
    d.box(
      parent + ".stripe",
      "LightStrip",
      "light",
      [x + w / 2 + 0.012, y - 0.37, z],
      [0.025, 0.08, depth * 0.78],
      { parent },
    );
    // One serviceable blade per 0.4 m, omit alternate blades at Mid. The first
    // and last centres leave half a bay plus the 110 mm case return on each end.
    const n = Math.ceil(w / 0.4);
    const spacing = (w - 0.22) / n;
    for (let i = 0; i < n; i += d.level === 0 ? 1 : 2) {
      const id = parent + ".fin" + String(i);
      if (d.random(id) < p.abandonment ** 2 * 0.6) continue;
      d.box(
        id,
        "Louvre",
        "metal",
        [x + (i + 0.5 - n / 2) * spacing, y + 0.095, z],
        [spacing * 0.49, 0.11, depth - 0.27],
        { parent, rotateZ: 0.37 },
      );
    }
  }
}
