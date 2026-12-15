/** Two footprints, not a single box around the canopy. The inset corner
 * remains a real forecourt on the way from the adjacent public walk. */
export interface Block {
  /** Transverse centre in asset metres. */ readonly x: number;
  /** Forward centre, +Z toward the public entry. */ readonly z: number;
  /** Total X span, not a radius. */ readonly width: number;
  /** Total Z run. */ readonly depth: number;
  /** Clear eave datum above the common slab. */ readonly height: number;
}

/**
 * @param p - Admitted commercial value object, untouched by projection.
 * @returns An elementary sports centre with a double-height playing volume
 * and a single-height entrance bar. A multi-storey sports complex can still
 * use the ordinary programmable campus, floor plate and bridge machinery.
 */
export function gymPlan(p: Readonly<Record<string, unknown>>) {
  if (p.purpose !== "sports" || p.floors !== 1 || p.towers !== 1 || p.composition !== "linear")
    return;
  const width = Number(p.width),
    depth = Number(p.depth),
    h = Number(p.storeyHeight),
    rise = Number(p.sportRise),
    inset = Number(p.clubInset),
    offset = Number(p.clubOffset),
    lights = Number(p.highLights);
  if (
    !Number.isFinite(width + depth + h + rise + inset + offset + lights) ||
    width < 22 ||
    depth < 18 ||
    h < 3.2 ||
    rise < 1 ||
    inset < 0.5 ||
    inset > 0.9 ||
    Math.abs(offset) > 1
  )
    return;
  // Leave a real drop-off corner clear, not a passage painted over the
  // envelope. The entrance is centred so the approach always meets the
  // spine of the public walk. The two jambs must remain in the short return.
  // Use about one fifth of the site for reception (3.78 m on an 18 m
  // plot). Cap at 7 m so a deep gym does not acquire a second court for
  // a foyer. The 28 cm side clearance carries a wrap and the outer fin;
  // 3.7 m either side of the door fits a 6 m canopy plus two jambs.
  const apron = Math.min(7, depth * 0.21),
    pad = width * inset,
    shift = Math.min((width - pad) / 2 - 0.28, pad / 2 - 3.7),
    lobby: Block = {
      width: pad,
      depth: apron,
      height: h,
      x: shift * offset,
      z: (depth - apron) / 2,
    },
    hall: Block = { width, depth: depth - apron, height: 2 * h, x: 0, z: -apron / 2 };
  // Keep a high continuous opening even at zero aperture. At full
  // aperture and the 6.4 m minimum eave this still leaves 3.8 m of
  // cladding, above the tallest pass-through (2.8 m).
  const sill = hall.height - (0.84 + lights * 1.76),
    top = hall.height + rise;
  // Every roof node is represented in the horizon and all native levels.
  // Curvature follows a shallow parabola; the folded alternative has two
  // long north-facing daylight strips with a steeper return to the gutter.
  const vault = p.sportRoof === "vault";
  const nodes = vault ? 12 : 4;
  const section: (readonly [number, number])[] = [];
  for (let i = 0; i <= nodes; i++) {
    const t = i / nodes;
    // On the folded roof the high point sits 3/4 of the way along
    // each half-span: i=1 lands at 3/8 and i=3 at 7/8.
    const x = width * (t - 0.5 + (vault || i % 2 === 0 ? 0 : 0.125));
    const y = hall.height + rise * (vault ? 4 * t * (1 - t) : i % 2);
    section.push([x, y]);
  }
  return { hall, lobby, section, sill, top, vault };
}
export type GymPlan = NonNullable<ReturnType<typeof gymPlan>>;
