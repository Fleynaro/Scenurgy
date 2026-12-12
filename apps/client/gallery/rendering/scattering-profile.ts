import type { GalleryMesh } from "@scenurgy/asset-sdk";

/** Density and thickness, independent of scene coordinates, units or pack identity. */
export type Shell = NonNullable<GalleryMesh["scatteringShell"]>;

/** A projected atmospheric envelope encloses 2.55 exponential scale heights.
 * The last 35% fades the residual column to zero at the finite polygon boundary.
 * Peak gain maps the density control to tangent optical depth, not emitted light.
 * Both the CPU card and the per-fragment program use these visual parameters. */
export const profile = {
  scaleHeights: 2.55,
  taper: 0.65,
  // The cubic path correction approximates the second half of a grazing
  // air column. Normal incidence stays thin instead of veiling the disk.
  tangentGain: 0.46,
  peak: 3.94,
  twilight: -0.24,
  daylight: 0.32,
} as const;

/** @param a - Lower edge. @param b - Upper edge. @param x - Signed cosine or altitude.
 * @returns Cubic smoothstep matching the fragment implementation. */
function smooth(a: number, b: number, x: number): number {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

/** @param shell - Optical controls, not a physical volume.
 * @param view - Outward normal dotted with the unit direction to the eye.
 * @param sun - Outward normal dotted with the unit direction to the key source.
 * @returns Single front-face visibility in straight-alpha space. At radius one,
 * b = sin(theta) is the ray's impact parameter. For b > r the nearest altitude
 * is b-r, otherwise the sightline ends at the inner surface with cosine
 * sqrt(1-(b/r)^2). The bounded secant approximates increasing path length
 * toward tangency; above the limb the column falls off exponentially instead.
 * This is not multispectral radiative transport or an orbital lighting solve. */
export function scatteringOpacity(shell: Shell, view: number, sun: number): number {
  if (view <= 0 || sun <= profile.twilight) return 0;
  const radius = 1 - shell.thickness;
  const b = Math.sqrt(Math.max(0, 1 - view * view));
  const h = shell.thickness / profile.scaleHeights;
  const altitude = Math.max(0, b - radius) / shell.thickness;
  const mu2 = Math.max(0, 1 - (b * b) / (radius * radius));
  const slant = Math.sqrt(h / (h + mu2));
  const column =
    slant *
    (1 + profile.tangentGain * slant * slant) *
    Math.exp(-profile.scaleHeights * altitude) *
    (1 - smooth(profile.taper, 1, altitude));
  const lighting =
    smooth(profile.twilight, profile.daylight, sun) * (0.54 + 0.46 * Math.min(1, Math.max(0, sun)));
  return lighting * (1 - Math.exp(-profile.peak * shell.density * column));
}
