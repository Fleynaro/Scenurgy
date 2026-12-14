import type { Finish } from "../../houses/draft";
import type { Cut, Wall } from "./wall";

/** @param wall - Frame and façade controls.
 * @param all - Apertures setting the lowest permissible horizontal band.
 * Keep strong cornice lines, tie beams and high-tech illuminated coves separate from
 * the load-bearing wall. Their projection stops at the slab soffit above. */
export function bands(wall: Wall, all: readonly Cut[]): void {
  const { d, p, edge, tier, height, length } = wall;
  if (!all.length || edge.blocked?.length || d.level === 2) return;
  // In a predominantly vertical elevation a thin slab edge already marks each storey.
  if (p.fins > 0.7 && p.bands < 0.3) return;
  const timber = Math.max(p.medieval, p.alpine, p.pagoda, p.japanese);
  const line = Math.max(p.bands, 0.76 * p.streamline, 0.68 * p.haussmann, 0.6 * timber);
  // The narrowest remaining headroom bounds the entire string course. A 20 mm
  // curtain-wall joint is already a line, so skip stock too thin for a visible lip.
  const h = Math.min(height - Math.max(...all.map((c) => c.head)), 0.046 + 0.15 * line);
  if (h < 0.035 || line < 0.08 || (tier === 3 && line < 0.56)) return;
  const projection = 0.055 + 0.22 * line + 0.12 * p.brutalism;
  const stock: Finish =
    timber > 0.48 ? "beam" : p.panel > 0.55 ? "mortar" : p.roman > 0.5 ? "brick" : "trim";
  wall.box(
    edge.id,
    "band",
    timber > 0.48 ? "TieBeam" : "StringCourse",
    stock,
    [length / 2, height - h / 2, projection / 2],
    [length, h, projection],
  );
  if (d.level === 0 && tier < 3 && line > 0.42) {
    // A second smaller return casts a shadow under the cap. Its luminous insert
    // depends on the actual circuit setting and drops out as abandonment rises.
    const lit =
      p.lighting > 0.45 &&
      Math.max(p.scifi, p.modern) > 0.48 &&
      d.random(edge.id + ".cove") >= p.abandonment;
    wall.box(
      edge.id,
      "lip",
      lit ? "LightStrip" : "StringCourse",
      lit ? "light" : p.artDeco > 0.4 ? "accent" : stock,
      [length / 2, height - h * 0.35, projection + 0.023],
      [length, h * 0.36, 0.046],
    );
  }
}

/** @param wall - Host frame.
 * @param cut - Complete free bay.
 * @param k - Stable local column suffix.
 * @param width - Safe strip either side of the opening, metres.
 * Compose upright pilasters, vertical light blades, timber framing or panel reveals.
 * A full-height fin can never span the entrance because only private pier halves are used. */
function upright(wall: Wall, cut: Cut, k: string, width: number): void {
  const { p, d, edge, tier, height } = wall;
  const classical =
    p.ornament * Math.max(p.classical, p.haussmann, p.artDeco, p.roman, p.russian, p.gothic);
  const timber = Math.max(p.medieval, p.alpine, p.japanese, p.pagoda);
  const fins = Math.max(p.fins, 0.54 * p.scifi, 0.35 * p.sustainable);
  const strength = Math.max(fins, classical, timber, p.panel);
  if (strength < 0.2 || width < 0.025) return;
  const fin = fins === strength;
  // Flat-panel joints are dark, shallow lines. A pilaster reads as a thickened pier,
  // while a brise-soleil casts a deep vertical shadow from a narrow metal section.
  const seam = !fin && p.panel === strength;
  const wood = !fin && !seam && timber === strength;
  const w = Math.min(width, seam ? 0.038 : fin ? 0.095 + 0.26 * fins : 0.16 + 0.26 * classical);
  const projection = seam ? 0.014 : fin ? 0.12 + 0.43 * fins : 0.068 + 0.12 * strength;
  const x = cut.u - cut.width / 2 - width / 2;
  const key = "post" + k;
  const finish: Finish = seam
    ? "mortar"
    : wood
      ? "beam"
      : fin
        ? "panel"
        : p.russian > 0.4
          ? "brick"
          : "stone";
  // A blade crosses the slab outside its perimeter. Extending it to the next
  // floor plane aligns both the support and lens without piercing the clear interior.
  const extent = fin ? p.storeyHeight : height;
  const lit = fin && p.lighting > 0.3 && d.random(edge.id + "." + key + ".lamp") >= p.abandonment;
  const lens = Math.min(0.14, w * 0.64);
  if (d.level === 2) {
    if (lit)
      wall.sheet(
        edge.id,
        edge.id + "." + key + "Line",
        "LightStrip",
        "light",
        [x, extent / 2, projection + 0.016],
        lens,
        extent,
      );
    return;
  }
  wall.box(
    edge.id,
    key,
    seam ? "CladdingCourse" : fin ? "SunFin" : "Pilaster",
    finish,
    [x, extent / 2, projection / 2],
    [w, extent, projection],
  );
  if (lit) {
    // The 140 mm upper bound makes a thin luminous line legible at a whole-tower scale.
    wall.box(
      edge.id,
      key + "Line",
      "LightStrip",
      "light",
      [x, extent / 2, projection + 0.008],
      [lens, extent, 0.016],
    );
  }
  if (d.level === 0 && tier < 2 && !fin && !seam) {
    if (wood && width > 0.38) {
      // The diagonal is wholly within the spare jamb. End offsets keep it clear
      // of the next floor band and sill even on the shortest storey.
      wall.beam(
        edge.id,
        key + "Brace",
        "TimberBrace",
        "beam",
        [x, 0.32, projection / 2],
        [x + 0.39 * width, height - 0.26, projection / 2],
        0.09,
        projection,
      );
    } else {
      // Stepped capital and plinth. A narrower recessed central fillet produces
      // contrasting flutes without tessellating the entire shaft as a cylinder.
      for (const y of [0.12, height - 0.2]) {
        wall.box(
          edge.id,
          key,
          "Pilaster",
          finish,
          [x, y, projection / 2],
          [Math.min(width, w * 1.38), 0.16, projection + 0.09],
        );
      }
      if (p.artDeco > 0.22 || p.classical > 0.4)
        wall.box(
          edge.id,
          key + "Fillet",
          "WindowCasing",
          p.artDeco > 0.22 ? "accent" : "mortar",
          [x, height / 2, projection + 0.009],
          [w * 0.27, height - 0.56, 0.018],
        );
    }
  }
}

/** @param wall - Host frame.
 * @param cut - Rough opening whose top remains rectangular.
 * @param id - Parent window.
 * @param span - Outer trim width in metres.
 * @param arch - Relative influence of arcuated masonry.
 * The hood is a fitted elliptical arc. Mix in a tent profile to sharpen the apex
 * for pointed tracery. Segment endpoints have mathematical reflection symmetry,
 * including at medium detail where the number of chords is halved. */
function hood(wall: Wall, cut: Cut, id: string, span: number, arch: number): void {
  const { d, p, tier, height } = wall;
  const available = height - cut.head;
  const rise = Math.min(0.73 * available, 0.31 * span) * arch;
  if (rise < 0.065) return;
  const stock: Finish = Math.max(p.russian, p.roman) > 0.46 ? "brick" : "stone";
  const segments = d.level === 0 && tier === 0 ? 10 : 4;
  const thickness = 0.061 + 0.072 * arch;
  const center = cut.head + 0.02;
  const point = p.gothic;
  // theta in [0,pi] spans one half-ellipse. Blending sin(theta) with
  // 1-|cos(theta)| retains the same springing points and crown height.
  for (let i = 0; i < segments; i++) {
    const a = (Math.PI * i) / segments,
      b = (Math.PI * (i + 1)) / segments;
    const x = Math.cos(a),
      z = Math.cos(b);
    const y0 = center + rise * ((1 - point) * Math.sin(a) + point * (1 - Math.abs(x)));
    const y1 = center + rise * ((1 - point) * Math.sin(b) + point * (1 - Math.abs(z)));
    wall.beam(
      id,
      "hood",
      "WindowPediment",
      stock,
      [cut.u + (x * span) / 2, y0, 0.074],
      [cut.u + (z * span) / 2, y1, 0.074],
      thickness,
      0.148,
    );
  }
  if (d.level === 0 && tier < 2) {
    wall.box(
      id,
      "key",
      "Keystone",
      "trim",
      [cut.u, center + rise, 0.102],
      [0.14, thickness * 1.42, 0.204],
    );
    if (Math.max(p.gothic, p.artNouveau) > 0.26) {
      // Two narrow diagonals under the actual lintel meet at the head of the light.
      // Their depth overlaps the recessed glazing grid to avoid floating tracery.
      const depth = p.wallThickness * (0.15 + 0.55 * p.frameDepth);
      for (const sign of [-1, 1])
        wall.beam(
          id,
          "tracery",
          "Tracery",
          "trim",
          [cut.u + sign * cut.width * 0.46, cut.head - 0.36, -depth + 0.05],
          [cut.u, cut.head, -depth + 0.05],
          0.045,
          0.063,
        );
    }
  }
}

/** @param wall - Host frame and constrained visual tier.
 * @param cut - Unprojected window.
 * @param k - Stable column ordinal.
 * Reuse each fitted module's unoccupied half-pier for details. A shutter, shade
 * or moulding therefore cannot obscure adjacent balcony doors or party walls. */
export function relief(wall: Wall, cut: Cut, k: string): void {
  const { p, d, edge, tier } = wall;
  const id = edge.id + ".w" + k;
  const width = cut.margin * 0.94;
  const shade = Math.max(p.shutters, 0.73 * p.mediterranean);
  const shutters = shade > 0.12 && width > 0.16 && tier < 3;
  // An opened shutter consumes the spare jamb and displaces a projecting pilaster.
  if (!shutters) upright(wall, cut, k, width);
  if (d.level === 2) return;
  const span = cut.width + Math.min(0.26, width);
  const h = cut.head - cut.sill;
  const y = (cut.head + cut.sill) / 2;
  if (shutters) {
    const leaf = Math.min(width, cut.width * 0.5) * shade;
    for (const sign of [-1, 1]) {
      const u = cut.u + (sign * (cut.width + leaf)) / 2;
      const key = sign < 0 ? "shutterA" : "shutterB";
      const material: Finish = p.alpine > 0.4 ? "wood" : "accent";
      wall.box(id, key, "Shutter", material, [u, y, 0.034], [leaf, h, 0.068]);
      if (d.level === 0 && tier === 0) {
        // Raised slats occupy the middle 80 percent, leaving a solid top and bottom rail.
        for (let i = 0; i < 6; i++)
          wall.box(
            id,
            key,
            "Shutter",
            material,
            [u, y + h * (i - 2.5) * 0.135, 0.075],
            [leaf * 0.85, 0.053, 0.02],
          );
      }
    }
  }
  if (tier === 3) return;
  const arch = p.ornament * Math.max(p.gothic, p.roman, p.russian, p.artNouveau);
  const classical = p.ornament * Math.max(p.classical, p.haussmann, p.artDeco, p.russian);
  if (arch > 0.16) hood(wall, cut, id, span, arch);
  if (classical > 0.17 || p.industrial > 0.45) {
    const relief = 0.064 + 0.12 * Math.max(classical, p.industrial);
    const finish: Finish = p.industrial > 0.48 ? "brick" : "trim";
    wall.box(
      id,
      "lintel",
      "WindowCasing",
      finish,
      [cut.u, cut.head + 0.049, relief / 2],
      [span, 0.098, relief],
    );
    if (d.level === 0 && tier < 2) {
      for (const sign of [-1, 1]) {
        const u = cut.u + (sign * (cut.width + span)) / 4;
        wall.box(
          id,
          "case",
          "WindowCasing",
          finish,
          [u, y, 0.042],
          [Math.min(width / 2, 0.1), h, 0.084],
        );
      }
      // Successive shoulders narrow toward the centre of an Art Deco crown.
      const steps = Math.ceil(3 * p.artDeco);
      for (let i = 1; i <= steps; i++)
        wall.box(
          id,
          "lintel",
          "WindowCasing",
          finish,
          [cut.u, cut.head + 0.068 + 0.06 * i, relief / 2],
          [span * (1 - 0.18 * i), 0.06, relief + i * 0.032],
        );
    }
  }
  const louvres = Math.max(p.tropical, p.sustainable, p.pagoda, p.japanese);
  if (louvres > 0.18) {
    const depth = 0.16 + 0.48 * louvres;
    const n = d.level === 0 ? 1 + Math.round(p.tropical * 2) : 1;
    for (let i = 0; i < n; i++)
      wall.box(
        id,
        "shade",
        "SunFin",
        p.tropical > 0.5 ? "trim" : "wood",
        [cut.u, cut.head - 0.14 * i, depth / 2],
        [span, 0.062, depth],
      );
  }
}
