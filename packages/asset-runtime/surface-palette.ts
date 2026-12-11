import { ContractFault } from "@scenurgy/contracts";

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

/** Detached and immutable. A GPU adapter copies these factors; no Babylon objects live here. */
export interface ResolvedSurface {
  readonly version: number;
  readonly albedo: LinearRgb;
  readonly roughness: number;
  readonly metallic: number;
  readonly emission: LinearRgb;
}

/** @returns A physically admitted factor, without silently clipping invalid provider data. */
function factor(n: number, path: string): number {
  if (!Number.isFinite(n) || n < 0 || n > 1)
    throw new ContractFault("InvalidAsset", path, "Expected a finite linear factor in [0, 1]");
  return n;
}

/** @returns IEC sRGB transfer to scene-linear light (not the approximate gamma-2.2 curve). */
function channel(byte: string): number {
  const encoded = Number.parseInt(byte, 16) / 255;
  return encoded <= 0.04045 ? encoded / 12.92 : ((encoded + 0.055) / 1.055) ** 2.4;
}

/** @returns A frozen copy even for already-linear input: author edits must not recolor live instances. */
function resolveColor(color: SurfaceColor, path: string): LinearRgb {
  if (color.space === "linear") {
    const [r, g, b] = color.rgb;
    return Object.freeze([factor(r, path), factor(g, path), factor(b, path)] as const);
  }
  if (!/^#[a-f0-9]{6}$/iu.test(color.hex))
    throw new ContractFault("InvalidAsset", path, "Expected a six-digit tagged sRGB color");
  return Object.freeze([
    channel(color.hex.slice(1, 3)),
    channel(color.hex.slice(3, 5)),
    channel(color.hex.slice(5, 7)),
  ] as const);
}

/**
 * Resolve a closed, trusted linked palette once, independent of mesh count and scene lifetime.
 * It is a presentation adapter, not a substitute for the authoritative asset catalog: neither an
 * unknown finish nor a changed pack lock can be repaired here by guessing a similar-looking color.
 * @param profiles - Versioned ordinary surface definitions installed by this host.
 * @returns Immutable lookup by prepared slot appearance. Missing entries fail before GPU allocation.
 */
export function createSurfacePalette(
  profiles: readonly SurfaceProfile[],
): (appearance: string) => ResolvedSurface {
  const result = new Map<string, ResolvedSurface>();
  for (const [i, profile] of profiles.entries()) {
    const path = "/surfaces/" + String(i);
    if (
      result.has(profile.appearance) ||
      profile.appearance.length === 0 ||
      !Number.isSafeInteger(profile.version) ||
      profile.version < 1
    )
      throw new ContractFault(
        "InvalidAsset",
        path,
        "Duplicate or invalid versioned surface profile",
      );
    result.set(
      profile.appearance,
      Object.freeze({
        version: profile.version,
        albedo: resolveColor(profile.albedo, path + "/albedo"),
        roughness: factor(profile.roughness, path + "/roughness"),
        metallic: factor(profile.metallic, path + "/metallic"),
        emission: resolveColor(
          profile.emission ?? { space: "linear", rgb: [0, 0, 0] },
          path + "/emission",
        ),
      }),
    );
  }
  return (appearance) => {
    const found = result.get(appearance);
    if (found === undefined)
      throw new ContractFault(
        "InvalidAsset",
        "/appearance",
        "No linked surface profile for this appearance",
      );
    return found;
  };
}
