import type { Finish, V } from "../../houses/draft";
import { arched, grid } from "./glazing";
import type { Elevation, Opening } from "./wall";

/** @param wall - Host frame.
 * @param cut - Full aperture. A single curtain cut can have several arched lights.
 * @param index - Stable cut ordinal.
 * @param owner - The window assembly or, for a continuous screen, the casting.
 * Install a shaped head in front of the glazing rebate. A rectangular insulated
 * sheet remains sealed behind both shoulders. Glazing and its contact therefore
 * have exactly the same dimensions even on the pointed and round profiles. */
export function arch(wall: Elevation, cut: Opening, index: number, owner: string): void {
  const { d, p, compact } = wall;
  const { windowStyle: style } = p;
  if (!arched(wall)) return;
  const point = style === "lancet" ? 1 : style === "arched" ? 0 : p.gothic;
  const { modules, pier, step } = grid(cut, compact);
  // Sample an even number of chords so the apex is a vertex in every profile.
  // The exposed infill stays at least 65 mm thick at its crown. No vanishing
  // triangles occur when the curve touches the underside of the rough lintel.
  const pieces = compact ? (d.level === 0 ? 6 : 4) : ([14, 8, 4][d.level] ?? 4);
  const radius = (step - pier) / 2;
  const rise = Math.min((cut.head - cut.sill) * 0.42, radius * (0.86 + 0.64 * point));
  const spring = cut.head - 0.065 - rise;
  const key = "arch" + String(index);
  const trim: Finish = p.artNouveau > 0.4 ? "accent" : p.gothic > 0.5 ? "stone" : "trim";
  const fillet = Math.min(radius * 0.25, 0.06 + 0.11 * p.ornament);
  const out: V = [Math.sin(wall.yaw), 0, Math.cos(wall.yaw)];
  for (let bay = 0; bay < modules; bay++) {
    const center = cut.u + (bay - (modules - 1) / 2) * step;
    // One moulding surrounds each light. The two flanks of the same head and
    // its inner face share a material range when consecutive in the draw.
    const root = compact ? key : key + "." + String(bay);
    const id = owner + "." + root;
    /** @param t - Fraction along the half ellipse, from left to right.
     * @param n - Local depth.
     * @returns Station at the springing, intrados or apex. The lancet blends
     * the sine rise with a linear fall on either side of the crown. Blending
     * in cos(angle) preserves a rounded shoulder at each vertical jamb. */
    function arc(t: number, n: number): V {
      const x = -Math.cos(Math.PI * t);
      const y = Math.sin(Math.PI * t) * (1 - 0.74 * point) + 0.74 * point * (1 - Math.abs(x));
      return [center + radius * x, spring + rise * y, n];
    }
    const facing = 0.012;
    // At street distance give the visible edge depth. The rear cheek lies
    // just outside the frame, avoiding an extra opaque wall behind the glass.
    const inset = -p.wallThickness * (0.32 + 0.31 * p.frameDepth) + 0.018;
    for (let j = 0; j < pieces; j++) {
      const a = arc(j / pieces, facing),
        b = arc((j + 1) / pieces, facing);
      const left = wall.at(...a),
        right = wall.at(...b);
      d.face(
        id,
        "WindowArch",
        "wall",
        out,
        [left, right, wall.at(b[0], cut.head, facing), wall.at(a[0], cut.head, facing)],
        { parent: owner },
      );
      if (d.level === 0 && !compact) {
        const l = wall.at(a[0], a[1], inset),
          r = wall.at(b[0], b[1], inset);
        d.face(id, "WindowArch", "wall", [0, -1, 0], [left, right, r, l], { parent: owner });
        if (p.interior)
          d.face(
            id,
            "WindowArch",
            "wall",
            [-out[0], 0, -out[2]],
            [l, r, wall.at(b[0], cut.head, inset), wall.at(a[0], cut.head, inset)],
            { parent: owner },
          );
      }
      if (d.level < 2 && !compact) {
        // Extrude the visible curve on a common depth plane. A small cap over
        // the apex covers the transition between opposite slopes of a lancet.
        wall.beam(owner, root, "WindowArch", trim, a, b, fillet, 0.11 + 0.12 * p.ornament);
      }
    }
    if (d.level === 2 || compact) continue;
    for (const s of [-1, 1])
      wall.box(
        owner,
        root,
        "WindowArch",
        trim,
        [center + s * radius, (spring + cut.sill) / 2, facing],
        [fillet, spring - cut.sill, 0.11 + 0.12 * p.ornament],
      );
    if (p.ornament > 0.35) {
      wall.box(
        id,
        "key",
        "Keystone",
        p.luxury > 0.55 ? "accent" : "stone",
        [center, cut.head - 0.055, 0.075],
        [fillet * 1.55, fillet * 1.7, 0.21],
      );
      if (d.level === 0) {
        // Fanlight spokes stay below the curve, with a spring bar receiving
        // each inner tip. The cut never moves when tracery disappears at Mid.
        const n = -0.007;
        wall.box(id, "fan", "Tracery", trim, [center, spring, n], [2 * radius, 0.034, 0.04]);
        for (const t of [0.25, 0.5, 0.75])
          wall.beam(id, "fan", "Tracery", trim, [center, spring, n], arc(t, n), 0.026, 0.04);
      }
    }
  }
}
