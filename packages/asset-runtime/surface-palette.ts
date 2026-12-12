import { canonicalHash, ContractFault, parseSymbol } from "@scenurgy/contracts";
import type { Catalog, CatalogScope } from "@scenurgy/contracts";
import type { AssetProviderPack, LinearRgb, SurfaceProfile } from "@scenurgy/asset-sdk";

/** Detached and immutable. A GPU adapter copies these factors; no Babylon objects live here. */
export interface ResolvedSurface {
  readonly version: number;
  readonly albedo: LinearRgb;
  readonly roughness: number;
  readonly metallic: number;
  readonly emission: LinearRgb;
}

/** @param value - Installed descriptor or nested constant-factor color.
 * @param path - Original source pointer. @returns A data-only candidate field bag. */
function surfaceRecord(value: unknown, path: string): Readonly<Record<string, unknown>> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new ContractFault("InvalidAsset", path, "Expected a constant surface record");
  return value as Readonly<Record<string, unknown>>;
}

/** @param n - Raw authored channel. @param path - Color or factor pointer.
 * @returns A physically admitted factor, without silently clipping invalid provider data. */
function factor(n: unknown, path: string): number {
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 1)
    throw new ContractFault("InvalidAsset", path, "Expected a finite linear factor in [0, 1]");
  return n;
}

/** @returns IEC sRGB transfer to scene-linear light (not the approximate gamma-2.2 curve). */
function channel(byte: string): number {
  const encoded = Number.parseInt(byte, 16) / 255;
  return encoded <= 0.04045 ? encoded / 12.92 : ((encoded + 0.055) / 1.055) ** 2.4;
}

/** @param value - Raw color from the exact profile record. @param path - Source pointer.
 * @returns A frozen copy even for linear input: author edits must not recolor live instances. */
function resolveColor(value: unknown, path: string): LinearRgb {
  const color = surfaceRecord(value, path);
  if (color.space === "linear") {
    const { rgb } = color;
    if (!Array.isArray(rgb) || rgb.length !== 3 || Object.keys(color).length !== 2)
      throw new ContractFault("InvalidAsset", path, "Expected three tagged linear channels");
    return Object.freeze([
      factor(rgb[0], path),
      factor(rgb[1], path),
      factor(rgb[2], path),
    ] as const);
  }
  if (
    color.space !== "srgb8" ||
    Object.keys(color).length !== 2 ||
    typeof color.hex !== "string" ||
    !/^#[a-f0-9]{6}$/iu.test(color.hex)
  )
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
  for (const [i, value] of profiles.entries()) {
    const path = "/surfaces/" + String(i);
    const profile = surfaceRecord(value, path);
    const { appearance, version } = profile;
    if (
      typeof appearance !== "string" ||
      appearance.length === 0 ||
      result.has(appearance) ||
      Object.keys(profile).some(
        (key) =>
          !["appearance", "version", "albedo", "roughness", "metallic", "emission"].includes(key),
      ) ||
      typeof version !== "number" ||
      !Number.isSafeInteger(version) ||
      version < 1
    )
      throw new ContractFault(
        "InvalidAsset",
        path,
        "Duplicate or invalid versioned surface profile",
      );
    result.set(
      appearance,
      Object.freeze({
        version,
        albedo: resolveColor(profile.albedo, path + "/albedo"),
        roughness: factor(profile.roughness, path + "/roughness"),
        metallic: factor(profile.metallic, path + "/metallic"),
        emission: resolveColor(
          profile.emission === undefined ? { space: "linear", rgb: [0, 0, 0] } : profile.emission,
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

/** A scene-owned exact mapping; undefined is absence, never a substitute finish. */
export type SurfaceLookup = (appearance: string) => ResolvedSurface | undefined;

/** @param catalog - Catalog rebuilt from the authority's original manifest pins.
 * @param scope - Authorized setting for the presentation.
 * @param packs - Locally installed asset declarations, not paths or records supplied by a draft.
 * @returns One bounded, immutable lookup of the exact installed appearance factors.
 * Manifests without these data add no material capability and retain their original bytes. */
export async function linkSurfaceProfiles(
  catalog: Catalog,
  scope: CatalogScope,
  packs: readonly AssetProviderPack[],
): Promise<SurfaceLookup> {
  const claimed = new Set<string>();
  const all: SurfaceProfile[] = [];
  const eligible = new Set<string>();
  for (const pack of packs)
    for (const { manifest } of [pack.current, ...(pack.families ?? []), ...(pack.retained ?? [])]) {
      if (manifest.surfaceProfiles === undefined) continue;
      const pin = catalog.packPin(manifest.namespace);
      if (!pin || pin.version !== manifest.version) continue;
      // Hash and use the same detached data. A later change to an installation
      // object cannot recolor the active or restored World under its old pin.
      const captured = structuredClone(manifest);
      if ((await canonicalHash(captured)) !== pin.digest) continue;
      if (claimed.has(pin.namespace))
        throw new ContractFault("InvalidAsset", "/surfaceProfiles", "Duplicate surface edition");
      claimed.add(pin.namespace);
      const declared = new Map(
        captured.symbols
          .filter((entry) => entry.kind === "profile")
          .map((entry) => [entry.id, entry]),
      );
      for (const profile of captured.surfaceProfiles ?? []) {
        if (all.length >= 256)
          throw new ContractFault(
            "BudgetExceeded",
            "/surfaceProfiles",
            "Surface profile limit exceeded",
          );
        const row = surfaceRecord(profile, "/surfaceProfiles");
        const id = parseSymbol(row.appearance, "/surfaceProfiles/appearance");
        const definition = declared.get(id);
        if (!id.startsWith(pin.namespace + ":") || !definition)
          throw new ContractFault("InvalidAsset", "/surfaceProfiles", "Undeclared surface profile");
        all.push(profile);
        if (definition.settings && !definition.settings.includes(scope.setting)) continue;
        catalog.resolve(id, "profile", scope, "/surfaceProfiles/appearance");
        eligible.add(id);
      }
    }
  const lookup = createSurfacePalette(all);
  return (appearance) => (eligible.has(appearance) ? lookup(appearance) : undefined);
}
