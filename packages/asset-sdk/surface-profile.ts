/** Linear light factors, before any lighting, tone mapping, or output transfer. */
export type LinearRgb = readonly [number, number, number];

/** A constant authored color explicitly identifies which transfer function applies. */
export type SurfaceColor =
  | { readonly space: "srgb8"; readonly hex: string }
  | { readonly space: "linear"; readonly rgb: LinearRgb };

/** Linked, constant-factor metallic/roughness material. It does not describe collision or optics. */
export interface SurfaceProfile {
  /** Stable named appearance the geometry slot actually requests. */ readonly appearance: string;
  /** Bump when changing an existing profile's interpretation or factors. */ readonly version: number;
  /** Outer surface albedo, not the color of a buried substrate. */ readonly albedo: SurfaceColor;
  /** Linear microfacet roughness; zero is meaningful. */ readonly roughness: number;
  /** Linear metallic factor of the outer surface. */ readonly metallic: number;
  /** Optional emitted chromaticity; no lights or physics are implied. */ readonly emission?: SurfaceColor;
}
