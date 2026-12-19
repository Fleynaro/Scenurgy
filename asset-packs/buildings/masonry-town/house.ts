import { periodRooms, course } from "../houses/interior/period";
import type { Draft, V } from "../houses/draft";
import { Elevation } from "../merchant/frame";
import type { HillProfile } from "./profile";
import { apron, portal, jamb, galleryPlan, masonryAccess } from "./access";
import { arch, bearing, extrude } from "./shapes";

/** @param d - Detail tier. @param p - Low tiered body.
 * Brace only the rear courses at a downhill site. Keep the street-facing
 * pedestal and recess at the caller's exact y=0 grade. */
export function house(d: Draft, p: HillProfile) {
  const x = p.entryX,
    z = p.bodyFront,
    y = 0.08;
  const clear = portal / 2,
    spring = 1.64,
    rise = 0.61,
    gauge = 0.163,
    top = p.floor - 0.096;
  const { blocks } = masonryAccess(p) ?? { blocks: [] };
  if (p.interior) {
    const lower = -0.238 - p.foundationDrop;
    // The foundation meets the top of the original threshold. A raised
    // solid plinth across the opening would consume the arch headroom.
    for (let i = 0; i < 3; i++) {
      const depth = (p.bodyDepth - 0.42) / 3,
        bottom = i === 2 ? lower : -0.238 - (p.foundationDrop * i) / 2;
      d.box(
        "house.quay." + String(i),
        "Foundation",
        "stone",
        [0, (bottom + y) / 2, z - 0.42 - depth * (i + 0.5)],
        [p.bodyWidth, y - bottom, depth],
        { solid: true },
      );
    }
    for (const s of [-1, 1])
      d.box(
        "entry.jamb" + String(s),
        "DoorJamb",
        "stone",
        [x + s * (clear + gauge / 2), spring / 2, z - 0.21],
        [gauge, spring, 0.42],
        { solid: true },
      );
    periodRooms(d, {
      x: 0,
      front: z - 0.42,
      width: p.bodyWidth - 0.44,
      depth: p.bodyDepth - 0.64,
      hand: p.side,
      floors: p.floors,
      pitch: p.floor,
      grade: y,
      jetty: 0,
      use: "house",
    });
  } else
    for (const [i, b] of blocks.entries()) {
      if (i === 3) continue;
      const wall = p.renderPlaster ? "plaster" : "stone";
      if (i === 0) {
        // Main solid extends to the back of the door, not through the reveal.
        bearing(d, "house.shell", { ...b, bottom: 0 }, "ExteriorWall", wall);
        const width = b.depth / 3;
        for (let k = 0; k < 3; k++)
          bearing(
            d,
            "house.quay." + String(k),
            {
              ...b,
              depth: width,
              z: b.z + (1 - k) * width,
              bottom: -0.238 - (p.foundationDrop * k) / 2,
              top: 0.538,
            },
            "Foundation",
            "stone",
          );
      } else {
        bearing(
          d,
          "entry.cheek." + String(i),
          { ...b, bottom: 0, top: spring },
          "WallPier",
          "stone",
        );
        const edge = i === 1 ? x - clear - gauge : x + clear + gauge;
        const flank = i === 1 ? b.x - b.width / 2 : b.x + b.width / 2;
        bearing(
          d,
          "entry.abutment." + String(i),
          { ...b, x: (edge + flank) / 2, width: Math.abs(edge - flank), bottom: spring, top },
          "Spandrel",
          "stone",
        );
        bearing(d, "house.return." + String(i), { ...b, bottom: top }, "ExteriorWall", wall);
      }
    }
  // Wedges are only above the clear opening. The optional leaf starts 299 mm
  // behind the facade and is cut to the arch, so the jamb is a real recess.
  arch(d, "entry.arch", x, spring, clear, rise, gauge, top, z - 0.42, z);
  if (!p.interior)
    d.box(
      "entry.above",
      "ExteriorWall",
      p.renderPlaster ? "plaster" : "stone",
      [x, (top + p.eaveHeight) / 2, z - 0.21],
      [portal, p.eaveHeight - top, 0.42],
      { solid: true },
    );
  const hingeX = x + (p.left ? -1 : 1) * 0.365;
  const end = 0.735,
    middle = spring - 0.016;
  const points = [
    [x - end, y],
    [x + end, y],
    [x + end, middle],
    ...Array.from({ length: 9 }, (_, i): readonly [number, number] => [
      x + 0.733 * Math.cos((i * Math.PI) / 8),
      middle + 0.57 * Math.sin((i * Math.PI) / 8),
    ]),
  ] as const;
  if (!p.interior) extrude(d, "entry.leaf", points, z - 0.414, z - 0.299, "wood", "DoorLeaf");
  d.box("entry.step", "Threshold", "mortar", [x, 0.04, z - 0.063], [portal + 0.16, 0.08, 0.723], {
    solid: true,
  });
  if (!p.interior && d.level < 2) {
    d.box("entry.pull", "Handle", "metal", [hingeX, 1.12, z - 0.283], [0.075, 0.192, 0.055]);
    for (let i = 0; i < 2; i++)
      d.box(
        "entry.strap." + String(i),
        "Hinge",
        "metal",
        [x, 0.53 + i * 1.033, z - 0.29],
        [1.263, 0.082, 0.038],
      );
  }
  if (!p.interior && d.level === 0)
    for (let i = 1; i < 10; i++)
      d.box(
        "entry.stave." + String(i),
        "Join",
        "beam",
        [x + (i / 10 - 0.5) * 1.45, 0.83, z - 0.299],
        [0.015, 1.47, 0.006],
      );
  if (p.porch) {
    const width = 2.43;
    d.box("entry.lintel", "Lintel", "beam", [x, 2.43, z + 0.303], [width, 0.122, 0.096]);
    for (const s of [-1, 1]) {
      const tag = s < 0 ? "left" : "right",
        u = x + s * (width / 2 - 0.11);
      d.beam(
        "entry.brace." + tag,
        "Bracket",
        "beam",
        [u, 1.94, z + 0.007],
        [u, 2.452, z + 0.38],
        0.099,
        0.094,
      );
    }
    d.beam(
      "entry.visor",
      "RoofPlane",
      "roof",
      [x, 2.616, z + 0.028],
      [x, 2.427, z + 0.541],
      0.119,
      width,
    );
  }
  const sides = [
    new Elevation(d, 0, [0, 0, p.bodyFront]),
    new Elevation(d, 1, [p.bodyWidth / 2, 0, (p.bodyFront + p.bodyBack) / 2]),
    new Elevation(d, 2, [0, 0, p.bodyBack]),
    new Elevation(d, 3, [-p.bodyWidth / 2, 0, (p.bodyFront + p.bodyBack) / 2]),
  ];
  for (const side of sides) {
    const span = side.axis % 2 ? p.bodyDepth : p.bodyWidth,
      count = side.axis % 2 ? Math.max(2, Math.round(span / 2.71)) : p.bays;
    const bay = span / count,
      street = side.axis === 0;
    const id = "wall." + String(side.axis);
    if (d.level !== 2 && p.stoneBands > 0.16) {
      for (let i = 0; i <= p.floors; i++) {
        if (i === 0 && street) continue;
        side.panel(
          id + ".band." + String(i),
          "mortar",
          0,
          i * p.floor + 0.08,
          0.006,
          span - 0.038,
          0.126,
          0.063,
          "Quoin",
        );
      }
      const courses = Math.round(6 + 8 * p.stoneBands);
      for (const s of [-1, 1])
        for (let i = 0; i < courses; i++) {
          const h = 0.816 + ((p.eaveHeight - 0.84) * (i + 0.5)) / courses,
            w = i % 2 ? 0.33 : 0.452;
          side.panel(
            id + ".quoin." + String(s) + "." + String(i),
            "stone",
            (s * (span - w)) / 2,
            h,
            0.004,
            w,
            Math.min(0.38, ((p.eaveHeight - 0.84) * 0.85) / courses),
            d.level === 0 ? 0.074 : 0.035,
            "Quoin",
          );
        }
    }
    for (let floor = 0; floor < p.floors; floor++) {
      const name = id + ".course" + String(floor);
      const bottom = floor * p.floor,
        ceiling = bottom + p.floor;
      const gauge = street ? 0.42 : 0.22;
      const stop = side.axis % 2 ? span / 2 - (side.axis === 1 ? 0.22 : 0.42) : span / 2;
      let start = side.axis % 2 ? -span / 2 + (side.axis === 1 ? 0.42 : 0.22) : -span / 2;
      const strip = (a: number, b: number, lo: number, hi: number) => {
        course(
          d,
          name,
          side.axis,
          side.origin,
          floor && p.renderPlaster ? "plaster" : "stone",
          a,
          b,
          lo,
          hi,
          gauge,
        );
      };
      const apertures: { u: number; w: number; sill: number; h: number }[] = [];
      if (street && !floor) apertures.push({ u: x, w: portal + 0.326, sill: 0, h: top });
      for (let k = 0; k < count; k++) {
        const u = (k + 0.5) * bay - span / 2;
        if (street && floor === 0 && Math.abs(u - x) < 0.99 + bay * 0.229) continue;
        if (!street && floor === 0 && k % 2 === 0) continue;
        const low = floor === 0 ? 1.15 : floor * p.floor + 0.72,
          w = Math.min(floor === 0 ? 0.88 : 1.18, bay * (p.shutters ? 0.42 : 0.53));
        const h = p.floor - (floor === 0 ? 1.62 : 1.14);
        if (p.interior) {
          if (u - w / 2 < start || u + w / 2 > stop) continue;
          if (street && !floor && Math.abs(u - x) < clear + 0.163 + w / 2) continue;
          apertures.push({ u, w, sill: low, h });
        }
        light(
          side,
          id + ".light." + String(floor) + "." + String(k),
          u,
          low,
          w,
          h,
          p.shutters && floor > 0,
          p.doubleLight && floor > 0,
          !!p.interior,
        );
      }
      if (p.interior) {
        for (const hole of apertures.sort((a, b) => a.u - b.u)) {
          const a = hole.u - hole.w / 2,
            b = hole.u + hole.w / 2;
          strip(start, a, bottom, ceiling);
          strip(a, b, bottom, hole.sill);
          strip(a, b, hole.sill + hole.h, ceiling);
          start = b;
        }
        strip(start, stop, bottom, ceiling);
      }
    }
  }
}

/** @param side - Façade projection. @param id - Individual window.
 * @param u - Centre along wall. @param y - Sill. @param w - Opening width.
 * @param h - Opening height. @param shutters - Paired shade. @param twin - Twin lights.
 * @param occupied - Replace the opaque backing with a four-sided casing.
 * @returns Nothing. Glazing is physical and never uses a projected room. */
function light(
  side: Elevation,
  id: string,
  u: number,
  y: number,
  w: number,
  h: number,
  shutters: boolean,
  twin: boolean,
  occupied: boolean,
) {
  const d = side.d,
    mid = y + h / 2;
  if (occupied) {
    for (const s of [-1, 1]) {
      side.panel(
        id + ".post" + String(s),
        "mortar",
        u + (s * (w + 0.085)) / 2,
        mid,
        -0.055,
        0.085,
        h + 0.18,
        0.135,
        "WindowFrame",
      );
      side.panel(
        id + ".casing" + String(s),
        "mortar",
        u,
        mid + (s * (h + 0.09)) / 2,
        -0.055,
        w,
        0.09,
        0.135,
        "WindowFrame",
      );
    }
  } else
    side.panel(
      id + ".surround",
      "mortar",
      u,
      mid,
      0.005,
      w + 0.175,
      h + 0.204,
      d.level === 0 ? 0.072 : 0,
      "WindowFrame",
    );
  side.panel(
    id + ".pane",
    "glass",
    u,
    mid,
    occupied ? 0.037 : 0.081,
    w,
    h,
    occupied ? 0.02 : 0,
    occupied ? "WindowPane" : "GlassPane",
  );
  side.panel(id + ".sill", "stone", u, y - 0.051, 0.001, w + 0.216, 0.1, 0.151, "WindowSill");
  if (twin) side.panel(id + ".mullion", "mortar", u, mid, 0.083, 0.092, h, 0.049, "WindowFrame");
  if (shutters)
    for (const s of [-1, 1]) {
      const wing = w * 0.434,
        x = u + s * (w / 2 + wing / 2 + 0.065),
        tag = s < 0 ? ".shutter.left" : ".shutter.right";
      side.panel(id + tag, "accent", x, mid, 0.023, wing, h, d.level === 2 ? 0 : 0.053, "Shutter");
      if (d.level === 0)
        for (const a of [0.19, 0.76])
          side.panel(
            id + tag + ".strap." + String(a),
            "metal",
            x,
            y + h * a,
            0.079,
            wing * 0.86,
            0.048,
            0,
            "Hinge",
          );
    }
  if (d.level === 0) {
    side.panel(id + ".beam", "beam", u, y + h + 0.072, 0.014, w + 0.222, 0.128, 0.079, "Lintel");
    if (!twin)
      side.panel(id + ".cross", "trim", u, y + 0.624 * h, 0.084, w, 0.051, 0.026, "WindowFrame");
  }
}

/** @param d - Native geometry. @param p - Measured gallery.
 * Mirrored stair attaches to the upper landing at its flank. Passage remains
 * open at grade through both stone screens. Only bounded carrier components. */
export function loggia(d: Draft, p: HillProfile) {
  const { columns, spacing, treads, deck, bridge, left, right } = galleryPlan(p);
  const soffit = p.floor - 0.24,
    gauge = 0.17,
    gap = (spacing - jamb) / 2;
  const spring = soffit - p.arcadeRise - gauge - 0.11;
  bearing(d, "gallery.deck", deck, "FloorSlab", "floor");
  bearing(d, "gallery.bridge", bridge, "FloorSlab", "floor");
  d.box(
    "gallery.ground",
    "Foundation",
    "stone",
    [p.bodyX, -0.096, (p.bodyFront + p.bodyBack) / 2],
    [p.bodyWidth, 0.236, p.bodyDepth],
    { solid: true },
  );
  for (const [i, b] of treads.entries()) {
    bearing(d, "gallery.stair." + String(i), b, "StairTread", i % 2 ? "stone" : "mortar");
    if (i !== 0 && d.level === 0) {
      const z = b.z + b.depth / 2 - 0.034;
      d.box(
        "gallery.nose." + String(i),
        "StairNosing",
        "mortar",
        [b.x, b.top - 0.023, z],
        [b.width, 0.046, 0.098],
      );
    }
  }
  for (const side of [-1, 1]) {
    const a = treads[0],
      b = treads.at(-2);
    if (!a || !b) throw Error("Missing stair gate");
    const x = a.x + side * (a.width / 2 - 0.09);
    // Handrail runs only over the inclined stair, never across the top landing.
    const top: V = [x, b.top + 0.79, b.z - b.depth / 2],
      base: V = [x, 0.79, a.z - a.depth / 2];
    d.beam("gallery.rail." + String(side), "Handrail", "wood", base, top, 0.087, 0.084);
    for (let i = 1; i < treads.length - 1; i += d.level === 0 ? 2 : 5) {
      const step = treads[i];
      if (!step) break;
      d.box(
        "gallery.railpost." + String(side) + "." + String(i),
        "RailPost",
        "beam",
        [x, step.top + 0.391, step.z],
        [0.086, 0.782, 0.086],
      );
    }
  }
  for (const face of [0, 1]) {
    const z = face === 0 ? p.bodyFront - 0.295 : p.bodyBack + 0.295;
    const name = "arcade." + String(face);
    d.beam(
      name + ".wallPlate",
      "TieBeam",
      "beam",
      [left, p.eaveHeight - 0.105, z],
      [right, p.eaveHeight - 0.105, z],
      0.218,
      0.386,
    );
    for (const [i, x] of columns.entries()) {
      const pier = name + ".pier." + String(i);
      d.box(pier, "WallPier", "stone", [x, (soffit - 0.2) / 2, z], [jamb, soffit + 0.2, 0.59], {
        solid: true,
      });
      if (d.level !== 2) {
        d.box(pier + ".foot", "Plinth", "worn", [x, 0.092, z], [jamb + 0.089, 0.184, 0.654]);
        d.box(
          pier + ".cornice",
          "Capital",
          "mortar",
          [x, spring - 0.114, z],
          [jamb + 0.088, 0.154, 0.644],
        );
      }
      // Gallery upper colonnade is open and has a 0.85 m solid parapet.
      d.box(
        name + ".upper." + String(i),
        "Column",
        "mortar",
        [x, p.floor + 1.435, z],
        [0.335, 2.87, 0.358],
        { solid: true },
      );
      d.box(
        name + ".capital." + String(i),
        "Capital",
        "mortar",
        [x, p.eaveHeight - 0.228, z],
        [0.467, 0.184, 0.472],
      );
      if (d.level !== 2)
        d.box(
          name + ".neck." + String(i),
          "Capital",
          "stone",
          [x, p.eaveHeight - 0.373, z],
          [0.402, 0.126, 0.413],
        );
      if (i === columns.length - 1) continue;
      arch(
        d,
        name + ".arch." + String(i),
        x + spacing / 2,
        spring,
        gap,
        p.arcadeRise,
        gauge,
        soffit,
        z - 0.295,
        z + 0.295,
      );
      d.box(
        name + ".rail." + String(i),
        "Parapet",
        "stone",
        [x + spacing / 2, p.floor + 0.424, z],
        [spacing - 0.28, 0.848, 0.31],
        { solid: true },
      );
      if (d.level < 2)
        d.box(
          name + ".cap." + String(i),
          "Coping",
          "mortar",
          [x + spacing / 2, p.floor + 0.85, z],
          [spacing - 0.23, 0.091, 0.369],
        );
    }
  }
  for (const s of [-1, 1]) {
    const access = s === p.side;
    const x = s > 0 ? right - 0.15 : left + 0.15,
      back = p.bodyBack + (access ? apron : 0);
    d.box(
      "gallery.guard." + String(s),
      "Parapet",
      "stone",
      [x, p.floor + 0.424, (p.bodyFront + back) / 2],
      [0.3, 0.848, p.bodyFront - back],
      { solid: true },
    );
  }
}
