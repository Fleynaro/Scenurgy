import { sealAssetRecipe, validateBuiltAsset, validatePreparedAsset } from "@scenurgy/asset-sdk";
import type {
  AssetConstruction,
  AttachmentPort,
  GeometryBatch,
  LocalPose,
} from "@scenurgy/asset-sdk";
import { canonicalHash, parseLocalId, type DurableId } from "@scenurgy/contracts";
import { sealNumericMeshBuffer } from "@scenurgy/generation";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import type { AssetBinding, WorldHead } from "@scenurgy/world";
import type { NativeRouteSymbols } from "./native-connect-contract";
import type { BearingContributor } from "@scenurgy/settlement-pack/transport/bearing";

export interface MeasuredNativeRoute {
  readonly parts: Readonly<Record<string, BearingContributor>>;
  readonly fingerprint: string;
}

const pose: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
const axes = [0, 1, 2] as const;
export interface NativeConnectReceipt<Demand> {
  readonly version: 1;
  readonly source: DurableId;
  readonly sourceRecipe: string;
  readonly demand: Demand;
  readonly witness: string;
}

/** Repack the actual indexed visible faces into stable semantic batches. No
 * display vertex is substituted for contact, including the two joint seams. */
export function nativeIndexedDraw(id: GeometryBatch["id"], mesh: RouteMesh): GeometryBatch {
  const count = mesh.indices.length,
    positions = new Float32Array(3 * count),
    normals = new Float32Array(positions.length),
    indices = new Uint16Array(count);
  for (let i = 0; i < count; ++i) {
    const vertex = Number(mesh.indices[i]) * 3;
    indices[i] = i;
    positions.set(mesh.positions.subarray(vertex, vertex + 3), 3 * i);
  }
  for (let i = 0; i < positions.length; i += 9) {
    const a = axes.map((k) => Number(positions[i + 3 + k]) - Number(positions[i + k])),
      b = axes.map((k) => Number(positions[i + 6 + k]) - Number(positions[i + k]));
    const cross = (x: number, y: number) =>
      Number(a[x]) * Number(b[y]) - Number(a[y]) * Number(b[x]);
    const n = [cross(1, 2), cross(2, 0), cross(0, 1)],
      length = Math.hypot(...n);
    if (!(length > 0)) throw new RangeError("Degenerate native road draw");
    const normal = n.map((k) => k / length);
    for (let j = 0; j < 3; ++j) normals.set(normal, i + 3 * j);
  }
  return {
    id,
    positions,
    normals,
    indices,
    mapping: { kind: "triplanar", metresPerUnit: 1 },
    surfaces: [{ slot: id, firstIndex: 0, indexCount: count }],
  };
}

/** Optional later edition. The original one-tier route retains its exact
 * schema and recipe bytes when this separate measured native tier is absent. */
export interface VerifiedNativeRouteTiers {
  readonly coarse: MeasuredNativeRoute;
  readonly ports: readonly AttachmentPort[];
}

const contactDigest = async (collision: RouteMesh) =>
  canonicalHash(
    await Promise.all([
      sealNumericMeshBuffer(collision.positions),
      sealNumericMeshBuffer(collision.indices),
    ]),
  );

/** One World owner and independently indexed native Routes stock. Every
 * detached representation must preserve the verified contacts and port
 * membership before it can be written into the same durable recipe. */
export async function bindNativeConnection<Demand>(
  head: Pick<WorldHead, "catalog">,
  intent: string,
  packageDigest: string,
  owner: DurableId,
  proof: MeasuredNativeRoute,
  receipt: NativeConnectReceipt<Demand>,
  symbols: NativeRouteSymbols,
  tiers?: VerifiedNativeRouteTiers,
) {
  const part = Object.entries(proof.parts).map(([name, piece]) => ({
    id: parseLocalId(name, ""),
    piece,
  }));
  const frame = part[0]?.piece.frame;
  if (!frame || part.some(({ piece }) => piece.frame !== frame))
    throw new RangeError("Missing native route frame");
  const geometry = part.map(({ id, piece }) => nativeIndexedDraw(id, piece.geometry));
  const levels = [geometry];
  const all = [...part];
  const actualContacts = new Map(
    await Promise.all(
      part.map(async ({ id, piece }) => [id, await contactDigest(piece.collision)] as const),
    ),
  );
  if (tiers) {
    const far = part.map(({ id }) => ({ id, piece: tiers.coarse.parts[id] }));
    const other = new Set(Object.keys(tiers.coarse.parts));
    if (other.size !== part.length) throw new RangeError("Different native LOD members");
    const projected: GeometryBatch[] = [];
    for (const { id, piece } of far) {
      if (
        !piece ||
        piece.frame !== frame ||
        actualContacts.get(id) !== (await contactDigest(piece.collision))
      )
        throw new RangeError("A native route LOD cannot replace its verified contact");
      all.push({ id, piece });
      projected.push(nativeIndexedDraw(id, piece.geometry));
    }
    levels.push(projected);
  }
  const min: [number, number, number] = [Infinity, Infinity, Infinity],
    max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const { piece } of all)
    for (const mesh of [piece.geometry, piece.collision])
      for (const v of mesh.indices)
        for (const k of axes) {
          const n = Number(mesh.positions[3 * v + k]);
          if (!Number.isFinite(n) || Math.abs(n) > 64)
            throw new RangeError("Unscoped route vertex");
          min[k] = Math.min(min[k], n);
          max[k] = Math.max(max[k], n);
        }
  const construction: AssetConstruction & { readonly routeConnect: NativeConnectReceipt<Demand> } =
    {
      schemaVersion: 1,
      bounds: { min, max },
      accuracy: "exact",
      parts: part.map(({ id }) => ({ id, type: symbols.type, pose })),
      slots: part.map(({ id }) => ({
        id,
        part: id,
        optical: { kind: "opaque" },
        appearance: symbols.finish,
        substance: symbols.material,
      })),
      attachments: tiers?.ports ?? [],
      supports: [],
      body: { kind: "static" },
      colliders: part.map(({ id }) => {
        const digest = actualContacts.get(id);
        if (!digest) throw new RangeError("Missing measured native contact");
        return {
          id,
          part: id,
          pose,
          response: "solid" as const,
          shape: { kind: "mesh" as const, digest },
        };
      }),
      fracture: { kind: "none", reason: symbols.static },
      lods: levels.map((meshes, level) => ({
        level,
        deviation: 0,
        maxTriangles: meshes.reduce((n, b) => n + b.indices.length / 3, 0),
        maxBytes: meshes.reduce(
          (n, b) => n + b.positions.byteLength + b.normals.byteLength + b.indices.byteLength,
          0,
        ),
        exactParts: part.map(({ id }) => id),
        ports: tiers?.ports.map((p) => p.id) ?? [],
      })),
      routeConnect: receipt,
    };
  const recipe = await sealAssetRecipe({
    provider: symbols.provider,
    outputType: symbols.type,
    catalog: head.catalog,
    packageDigest,
    dependencyFingerprint: intent,
    recipeVersion: 1,
    construction,
  });
  const prepared = validatePreparedAsset(recipe);
  for (const [level, geometry] of levels.entries())
    validateBuiltAsset(prepared, { schemaVersion: 1, recipe: recipe.digest, level, geometry });
  const asset: AssetBinding = {
    schemaVersion: 1,
    owner,
    frame,
    pose,
    recipe,
  };
  return {
    asset,
    geometry,
    contacts: part.map(({ piece }) => piece.collision),
    ...(tiers && { levels }),
  };
}
