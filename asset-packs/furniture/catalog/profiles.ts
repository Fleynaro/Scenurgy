import type { GalleryGeometryQuality as Tier } from "@scenurgy/asset-sdk";

/** Values are stations on the actual cutting tool, not iterations of a
 * triangle filter. A thin spindle should never cost the same as a table. */
export const tools = {
  eco: { corner: 1, roll: 1, shaft: 8, platter: 16 },
  standard: { corner: 3, roll: 2, shaft: 12, platter: 32 },
  high: { corner: 4, roll: 3, shaft: 16, platter: 48 },
  ultra: { corner: 6, roll: 4, shaft: 20, platter: 72 },
} as const satisfies Record<Tier, unknown>;

// Coordinates are fractional distance along the post and radial displacement
// multiplied by the owner's turn dial. The fine profile softens the bead
// shoulders while retaining the flats at both ends and the original extrema.
// Never round off the foot plane: it owns the support, even on splayed legs.
export type Station = readonly [number, number];
const crown: readonly Station[] = [
  [0, 0],
  [0.07, 0],
  [0.12, 0.28],
  [0.18, -0.08],
  [0.35, -0.16],
  [0.68, 0.08],
  [0.76, -0.13],
  [0.82, 0.32],
  [0.88, 0],
  [1, 0],
];
export const turned: Record<Tier, readonly Station[]> = {
  eco: [
    [0, 0],
    [0.12, 0.28],
    [0.35, -0.16],
    [0.82, 0.32],
    [1, 0],
  ],
  standard: crown,
  high: [
    [0, 0],
    [0.07, 0],
    [0.103, 0.23],
    [0.12, 0.28],
    [0.14, 0.21],
    [0.18, -0.08],
    [0.35, -0.16],
    [0.68, 0.08],
    [0.76, -0.13],
    [0.8, 0.24],
    [0.82, 0.32],
    [0.84, 0.26],
    [0.88, 0],
    [1, 0],
  ],
  ultra: [
    [0, 0],
    [0.07, 0],
    [0.085, 0.04],
    [0.103, 0.23],
    [0.12, 0.28],
    [0.14, 0.21],
    [0.166, -0.045],
    [0.18, -0.08],
    [0.35, -0.16],
    [0.68, 0.08],
    [0.76, -0.13],
    [0.775, -0.07],
    [0.8, 0.24],
    [0.82, 0.32],
    [0.84, 0.26],
    [0.869, 0.03],
    [0.88, 0],
    [1, 0],
  ],
};

/** Roll only the outside lip of broad untapered blanks. Both contact faces
 * keep their exact heights. Use a common scale on each elliptical station so
 * a highly eccentric tray stays concentric and inside its support envelope.
 * The maximum rounding is 7 mm and thin brass bands retain a straight land. */
export function easedLip(radius: number, length: number, steps: number): readonly Station[] {
  const fillet = Math.min(0.007, radius * 0.08, length * 0.2);
  const a: Station[] = [],
    b: Station[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = ((i / steps) * Math.PI) / 2;
    const t = (fillet * (1 - Math.cos(u))) / length;
    const delta = (fillet * (Math.sin(u) - 1)) / radius;
    a.push([t, delta]);
    b.push([1 - t, delta]);
  }
  return a.concat(b.reverse());
}
