import { canonicalHash, parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import type { PackPin } from "@scenurgy/contracts";
import type { GalleryModel } from "./gallery";
import type { AssetBounds } from "./construction";
import type { InstalledProvider } from "./link";
import type { ProviderData } from "./provider";
import { validateBuiltAsset } from "./validation";

/** Worker-side swatch for a prepared appearance. RGB is packed sRGB8. */
export interface GalleryFinish {
  /** Packed hexadecimal sRGB8, for example 0xbb8844. */ readonly rgb: number;
  /** Microfacet roughness from zero through one. */ readonly roughness: number;
  /** Metalness from zero through one, defaulting to zero. */ readonly metallic?: number;
  /** Strength of local metre-scale panel wear in the PBR inspector, from 0 to 1. */
  readonly weathering?: number;
  /** Raster coverage from zero to one, independent of semantic light transmission. */
  readonly opacity?: number;
  /** Positive frequency multiplier for object-space wear. One keeps the original metre pitch. */
  readonly weatheringScale?: number;
  /** Nonnegative self-light multiplier of linear base color, zero for ordinary stock. */
  readonly emission?: number;
}

/** Open a real provider for an isolated display request. No World, semantic registration or activation.
 * @param manifest - Owner's versioned pack metadata, hashed exactly as the installed manifest.
 * @param link - Construct the pack's existing codec-checked provider entry for the calculated pin.
 * @param params - Actual provider assignments, separate from editor detail and seed controls.
 * @param level - Selected production LOD.
 * @param seed - Deterministic variation seed.
 * @param finishes - Pack-declared inspection colors keyed by the prepared slot appearance.
 * @param scope - Job bounds in local metres. Small standalone previews fit the default workshop.
 * @returns Validated buffers and measured construction metadata with stable part identities.
 */
export async function buildGalleryProvider(
  manifest: { readonly namespace: string; readonly version: string },
  link: (pin: PackPin) => InstalledProvider,
  params: ProviderData,
  level: number,
  seed: number,
  finishes: Readonly<Record<string, GalleryFinish>>,
  scope: AssetBounds = { min: [-16, -16, -16], max: [16, 16, 16] },
): Promise<GalleryModel> {
  const digest = await canonicalHash(manifest);
  const provider = link({ namespace: manifest.namespace, version: manifest.version, digest });
  const operation = provider.open();
  const frame = parseDurableId("gallery:preview", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    branch: parseLocalId("preview", ""),
    job: parseLocalId("geometry", ""),
    revision: 0,
    writerEpoch: 1,
  };
  const budget = { work: 128, bytes: 8 * 1024 * 1024, triangles: 50000 };
  const control = { signal: new AbortController().signal };
  const prepared = await operation.prepare(
    {
      params,
      frame,
      seed: parseWorldSeed(seed),
      scope,
      reads: [],
      dependencyFingerprint: await canonicalHash([]),
      catalog: await canonicalHash(["gallery", digest]),
      feature: provider.id,
      token,
      budget,
    },
    control,
  );
  if (prepared.kind !== "Witness") throw new Error(`Gallery preparation returned ${prepared.kind}`);
  const built = await operation.build({ prepared: prepared.value, level, token, budget }, control);
  if (built.kind !== "Witness") throw new Error(`Gallery build returned ${built.kind}`);
  validateBuiltAsset(prepared.value, built.value, {
    maxBytes: budget.bytes,
    maxTriangles: budget.triangles,
  });
  const construction = prepared.value.construction;
  const slots = new Map(construction.slots.map((slot) => [slot.id, slot]));
  return {
    meshes: built.value.geometry.flatMap((batch) =>
      batch.surfaces.map((range) => {
        const slot = slots.get(range.slot);
        const finish = slot && finishes[slot.appearance];
        if (!slot || !finish) throw new Error(`Missing gallery finish for slot ${range.slot}`);
        const { rgb, roughness, metallic } = finish;
        return {
          part: slot.part,
          material: slot.appearance,
          color: [
            ((rgb >>> 16) & 255) / 255,
            ((rgb >>> 8) & 255) / 255,
            (rgb & 255) / 255,
          ] as const,
          roughness,
          metallic: metallic ?? 0,
          ...(finish.opacity === undefined ? {} : { opacity: finish.opacity }),
          ...(finish.weathering === undefined ? {} : { weathering: finish.weathering }),
          ...(finish.weatheringScale === undefined
            ? {}
            : { weatheringScale: finish.weatheringScale }),
          ...(finish.emission === undefined ? {} : { emission: finish.emission }),
          positions: batch.positions,
          normals: batch.normals,
          indices: batch.indices.subarray(range.firstIndex, range.firstIndex + range.indexCount),
        };
      }),
    ),
    facts: {
      Provider: provider.id,
      LOD: level,
      Parts: construction.parts.length,
      Attachments: construction.attachments.length,
      Supports: construction.supports.length,
      Colliders: construction.colliders.length,
    },
  };
}
