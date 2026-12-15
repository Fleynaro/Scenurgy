import { chart, sides, type Kit, type Quality, type Survey } from "./sections";
type Printer = ReturnType<typeof chart>;

/** The two slotted banks continue over the bevel, unlike a box stuck on
 * the centreline. Each has a trim flange, a dark return and finer blades. */
function vents(m: Kit, ref: Survey, fine: boolean) {
  const roof = chart(
    ref,
    1,
    1,
    (key) => key === "hull.spine" || key.endsWith(".fairing") || key.endsWith(".skirt"),
  );
  const n = m.p.spineVents,
    step = 6.65 / Math.max(1, n);
  for (const [k, id] of sides) {
    for (let j = 0; j < n; j++) {
      const z = -12.84 + (j + 0.5) * step;
      for (const [bank, station] of [
        ["upper", 1.26],
        ["lower", 3.42],
      ] as const) {
        m.partId("hull.spine." + id + "." + String(j) + "." + bank, "grille");
        const x = k * station;
        if (m.lod < 2) roof(m, "strut", [x, z], [1.08, 0.69 * step], 0.022);
        roof(m, "joint", [x, z], [0.91, 0.58 * step], 0.038);
        if (fine)
          for (const t of [-0.17, 0, 0.17])
            roof(m, "detail", [x, z + t * step], [0.88, 0.063 * step], 0.054);
      }
    }
    if (!fine) continue;
    m.partId("hull.spine." + id + ".border", "seam");
    roof(m, "trim", [k * 2.32, -9.52], [0.07, 7.43]);
    for (let j = 0; j < 5; j++)
      roof(m, "gloss", [k * 2.32, -12.6 + 1.56 * j], [0.088, 0.16], 0.029);
  }
}

/** Inset inspection blocks on the long cheek above the articulated
 * belly runners. The number of panels scales, not the physical span. */
function access(m: Kit, id: string, paint: Printer, fine: boolean) {
  const { p } = m;
  m.partId(id + ".band", "rib");
  paint(m, "trim", [p.seamZ, 5.17], [p.seamWidth, 4.72]);
  if (m.lod === 2) return;
  paint(m, "strut", [p.seamZ - p.seamWidth * 0.4, 5.17], [p.seamWidth * 0.071, 4.72], 0.029);
  const dx = 2.25 / p.sideColumns,
    dy = 1.36 / p.sideRows;
  for (let i = 0; i < p.sideColumns; i++)
    for (let j = 0; j < p.sideRows; j++) {
      m.partId(id + ".panel." + String(i) + "." + String(j), "latch");
      const x = -2.54 + dx * (i + 0.5),
        y = 4.56 + dy * (j + 0.5);
      paint(m, "inset", [x, y], [0.8 * dx, 0.76 * dy]);
      if (fine) paint(m, "strut", [x, y + 0.19 * dy], [0.48 * dx, 0.09 * dy], 0.029);
    }
  for (let j = 0; j < p.sensorCount; j++) {
    const x = 3.12 + ((j + 0.5) * 4.24) / p.sensorCount;
    m.partId(id + ".porthole." + String(j), "porthole");
    paint(m, "strut", [x, 6.84], [0.37, 0.29], 0.038);
    paint(m, "window", [x, 6.84], [0.26, 0.18], 0.052);
  }
}

/** Broad continuous side panels step over the original hard folds.
 * The central stripe and window row are intentionally cut out of this
 * drawing so the old sliders remain independent, including at max width.
 * @param m - Active writer. @param id - Side. @param paint - Side projector.
 * @param fine - Edge clips and seals are only worthwhile up close. */
function platingCourses(m: Kit, id: string, paint: Printer, fine: boolean) {
  if (m.lod === 2) return;
  const p = m.p;
  // Preserve a margin on either side of the movable service band.
  const before = p.seamZ - p.seamWidth * 0.5 - 0.13,
    after = p.seamZ + p.seamWidth * 0.5 + 0.13;
  for (const [name, left, right] of [
    ["waist", -0.08, before],
    ["prow", after, 9.32],
  ] as const) {
    const wide = right - left;
    const mid = (left + right) / 2;
    m.partId(id + ".joint." + name, "seam");
    paint(m, "detail", [mid, 6.29], [wide, 0.058], 0.016);
    paint(m, "detail", [mid, 4.03], [wide, 0.044], 0.016);
    const cells = name === "waist" ? Math.ceil(p.panelCount * 0.33) : Math.ceil(wide / 2.45);
    for (let j = 0; j < cells; j++) {
      const step = wide / cells;
      const z = left + step * (j + 0.5);
      m.partId(id + ".joint." + name + "." + String(j), "panel");
      paint(m, "detail", [z - step * 0.5, 5.16], [0.036, 2.19], 0.018);
      if (fine) {
        paint(m, "strut", [z - step * 0.5 + 0.043, 5.16], [0.014, 2.16], 0.021);
        paint(m, "trim", [z - 0.22 * step, 4.23], [0.24 * step, 0.098], 0.018);
        paint(m, "gloss", [z - 0.22 * step, 4.25], [0.155 * step, 0.033], 0.029);
        for (const y of [4.19, 6.14])
          paint(m, "inset", [z + step * 0.35, y], [0.061, 0.065], 0.018);
      }
    }
  }
  // Separate maintenance recess on the lower level, below the hatch.
  m.partId(id + ".joint.fender", "latch");
  paint(m, "detail", [8.89, 3.59], [1.29, 0.45], 0.019);
  if (fine)
    for (let j = 0; j < 5; j++) paint(m, "inset", [8.47 + 0.21 * j, 3.59], [0.076, 0.35], 0.031);
}

/** Port/starboard service panels share a drawing but keep separate IDs.
 * Neither the spacing nor the natural rake is guessed after deformation. */
function skirt(m: Kit, id: string, paint: Printer, quality: Quality) {
  const { p } = m;
  const detail = m.lod === 0 && quality !== "eco";
  for (let j = 0; j < p.lightCount; j++) {
    m.partId(id + ".signal." + String(j), "eye");
    const z = -13.12 + 1.36 * j;
    paint(m, "joint", [z, 3.43], [0.96, 0.24], 0.031);
    paint(m, "light", [z, 3.43], [0.85, 0.13], 0.046);
  }
  const cells = m.lod === 2 ? 2 : p.grilleCount;
  for (const [j, z] of [-12.36, -7.4].entries()) {
    m.partId(id + ".skirt.vent." + String(j), "frame");
    paint(m, "trim", [z, 4.25], [3.14, p.recessHeight + 0.18], 0.028);
    for (let i = 0; i < cells; i++) {
      m.partId(id + ".skirt.vent." + String(j) + "." + String(i), "grille");
      const x = z - 1.48 + ((i + 0.5) * 2.96) / cells;
      paint(m, "joint", [x, 4.25], [2.49 / cells, p.recessHeight], 0.042);
      if (detail)
        paint(m, "strut", [x, 4.25 + p.recessHeight * 0.36], [2.43 / cells, 0.037], 0.057);
    }
  }
  if (m.lod === 2) return;
  m.partId(id + ".skirt.welt", "seam");
  paint(m, "detail", [-6.64, 2.53], [14.11, 0.125]);
  for (let j = 0; j < p.panelCount; j++) {
    const z = -13.96 + ((j + 0.5) * 14.63) / p.panelCount;
    m.partId(id + ".skirt.seam." + String(j), "seam");
    paint(m, "trim", [z, 3.53], [0.055, 2.94], 0.021);
    if (detail) {
      paint(m, "strut", [z + 0.135, 2.36], [0.115, 0.56], 0.023);
      paint(m, "inset", [z + 0.135, 2.36], [0.054, 0.36], 0.039);
    }
    if (quality === "ultra" && m.lod === 0) {
      m.partId(id + ".skirt.bolts." + String(j), "socket");
      for (let i = 0; i < 5; i++)
        paint(m, "gloss", [z + 0.094, 2.78 + 0.21 * i], [0.052, 0.055], 0.062);
    }
  }
}

/** @param m - Active pass. @param ref - Fully fitted shell.
 * @param quality - Geometry cost independent of texture and distance. */
export function plating(m: Kit, ref: Survey, quality: Quality) {
  const fine = m.lod === 0 && (quality === "high" || quality === "ultra");
  vents(m, ref, fine);
  const bridge = chart(ref, 2, 1, (k) => k === "tower.crest" || k === "tower" || k === "nose");
  m.partId("tower.visor", "slit");
  bridge(m, "joint", [0, 8.86], [2.76, m.p.visorHeight + 0.125]);
  bridge(m, "window", [0, 8.86], [2.51, m.p.visorHeight], 0.033);
  for (const [k, id] of sides) {
    const side = chart(
      ref,
      0,
      k,
      (name) =>
        name === "hull.stern" ||
        name === "tower" ||
        name === "tower.crest" ||
        name === id + ".fairing" ||
        name === id + ".skirt" ||
        name === id + ".cheek" ||
        name === "nose",
    );
    access(m, id, side, fine);
    skirt(m, id, side, quality);
    platingCourses(m, id, side, fine);
    m.partId("tower.visor." + id, "frame");
    bridge(m, "strut", [k * 0.65, 8.86], [0.074, m.p.visorHeight + 0.125], 0.05);
    if (m.lod === 2) continue;
    for (let j = 0; j < m.p.cheekGrille; j++) {
      m.partId(id + ".cheek.blade." + String(j), "grille");
      side(
        m,
        "joint",
        [10.6 + (1.28 * (j + 0.5)) / m.p.cheekGrille, 2.37],
        [0.74 / m.p.cheekGrille, 0.6],
        0.023,
      );
    }
    // Slender cap comb and maintenance stencil, following the curved roof.
    m.partId("tower.crest." + id, "seam");
    for (let i = 0; i < 5; i++) side(m, "detail", [0.47 + 1.84 * i, 9.45], [0.054, 1.9]);
    side(m, "trim", [3.6, 8.72], [9.69, 0.12]);
    if (fine) for (let j = 0; j < 9; j++) side(m, "inset", [0.67 + 0.275 * j, 9.22], [0.156, 0.44]);
  }
}
