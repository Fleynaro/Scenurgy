import {
  canonicalAssetRecipe,
  hashAssetRecipe,
  linkAssetProvider,
  sealAssetRecipe,
  validatePreparedAsset,
} from "@scenurgy/asset-sdk";
import type {
  AssetConstruction,
  AssetPart,
  SurfaceSlot,
  BuildRequest,
  BuiltAsset,
  InstalledProvider,
  LocalPose,
  PreparedAsset,
  Provider,
  ProviderControl,
  ProviderInput,
  ProviderResult,
} from "@scenurgy/asset-sdk";
import { ContractFault, type PackPin, type Vec3 } from "@scenurgy/contracts";
import { local, substances, symbol, walkwayProvider, walkwayType } from "./identity";
import { localStrip, type Strip } from "./layout";
import { openPorts } from "./ports";
import { decodeWalkwayParameters, type WalkwayParameters } from "./parameters";
import { deckContact, draw, features, lift, type Feature } from "./shape";

/** Immutable CPU recipe. The contact triangles are reproducibly derived instead
 * of retained in every save, and are verified against their exact SHA-256 pin. */
export interface WalkwayRecipe extends PreparedAsset {
  /** Fully resolved dimensions, colors and repetition policy. */ readonly parameters: WalkwayParameters;
}
const origin: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
/** @param p - Parameters of a sealed standalone module. @returns Local, CCW,
 * +Y-facing triangles in XYZ sequence. Hosts bind these using the collider digest.
 * Cosmetic geometry, material tweaks and LOD do not participate in this interface. */
export function walkwayContact(p: WalkwayParameters) {
  return deckContact([localStrip(decodeWalkwayParameters(p, true))]);
}
/** @param array - Contiguous, owned Float32 contact bytes. @returns Lowercase SHA-256. */
async function address(array: Float32Array<ArrayBuffer>) {
  const hash = await crypto.subtle.digest("SHA-256", array);
  return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, "0")).join("");
}
/** @param pieces - Charts sharing an assembly frame. @param plan - Addressed surfaces in that frame.
 * @returns The same hierarchy and slots for the provider and composed Levels output.
 * Each chart's parent is an identity frame: its join poses and its children's
 * centre points are therefore already expressed in the containing level frame. */
export function ownership(
  pieces: readonly Strip[],
  plan: readonly Feature[],
): { parts: AssetPart[]; slots: SurfaceSlot[] } {
  const parts: AssetPart[] = pieces.map((s) => ({
    id: local(s.id),
    type: walkwayType,
    pose: origin,
  }));
  const slots: SurfaceSlot[] = [];
  for (const f of plan) {
    const id = local(f.id);
    parts.push({
      id,
      parent: local(f.owner),
      type: symbol("part." + f.role),
      pose: { ...origin, position: f.centre },
    });
    slots.push({
      id: local(f.id + "." + f.paint),
      part: id,
      substance: symbol(substances[f.paint]),
      appearance: symbol("coat." + f.paint),
      optical: { kind: "opaque" },
    });
  }
  return { parts, slots };
}
/** @param s - Validated deck chart. @param plan - Deferred features, never all three meshes.
 * @returns Component ownership, fixed walking surfaces and independent level budgets. */
async function describe(s: Strip, plan: readonly Feature[]): Promise<AssetConstruction> {
  const p = s.p,
    extent =
      p.shape === "span"
        ? Math.hypot(p.length, p.width) / 2
        : p.radius + (p.shape === "pad" ? 0 : p.width / 2);
  const owner = local(s.id),
    attachments = openPorts(s),
    digest = await address(deckContact([s]));
  // The envelope covers rotated straight chords and arbitrary signed partial
  // circles. It is deliberately not used as a contact proxy across the shaft.
  const min: Vec3 = [-extent, -p.thickness - p.ribDepth, -extent],
    max: Vec3 = [extent, lift, extent];
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min, max },
    ...ownership([s], plan),
    attachments,
    supports: [],
    body: { kind: "static" },
    fracture: { kind: "none", reason: symbol("static") },
    colliders: [
      {
        id: local("walk.contact"),
        part: owner,
        response: "solid",
        pose: origin,
        shape: { kind: "mesh", digest },
      },
    ],
    // Upper bounds: ≤170 angular samples, ≤96 stations × (9 grid strokes or
    // 6 lenses, two dashes and one open stiffener); long markings are subdivided
    // proportionally to their angular span, never to the local object scale.
    lods: [12500, 8400, 4000].map((maxTriangles, level) => ({
      level,
      maxTriangles,
      maxBytes: maxTriangles * 78,
      deviation: level === 0 ? 0 : Math.max(p.ribDepth, p.thickness * 0.6, lift),
      exactParts: plan.filter((f) => f.last >= level).map((f) => local(f.id)),
      ports: attachments.map((a) => a.id),
    })),
  };
}
/** @param r - Detached untrusted envelope. @returns Exact saved edition; sparse
 * defaulting only applies to new inputs, never to repairs of old snapshots. */
export function decodeWalkwayRecipe(r: PreparedAsset): WalkwayRecipe {
  validatePreparedAsset(r);
  if (
    r.provider !== walkwayProvider ||
    r.recipeVersion !== 1 ||
    r.outputType !== walkwayType ||
    !("parameters" in r)
  )
    throw new ContractFault("InvalidAsset", "/walkway", "Unsupported walkway recipe");
  return { ...r, parameters: decodeWalkwayParameters(r.parameters, true) };
}
const insufficient = { kind: "Unknown", reason: "BudgetExceeded" } as const;
const unsupported = { kind: "Unknown", reason: "Unsupported" } as const;
/** Stateless operation used by the registry and by Models; no World, networking or Babylon dependency. */
export class WalkwayBuilder implements Provider<WalkwayParameters, WalkwayRecipe, BuiltAsset> {
  /** @param packageDigest - Host-selected pin. */
  constructor(private readonly packageDigest: string) {}
  /** @param input - Dimensions, job limits and pin context. @param c - Worker cancellation.
   * @returns Sealed, complete plan; the deck has no stochastic changes to physical seams. */
  async prepare(
    input: ProviderInput<WalkwayParameters>,
    c: ProviderControl,
  ): Promise<ProviderResult<WalkwayRecipe>> {
    c.signal.throwIfAborted();
    if (input.outputType !== undefined && input.outputType !== walkwayType) return unsupported;
    if (input.budget.work < 1 || input.budget.bytes < 1024) return insufficient;
    const parameters = decodeWalkwayParameters(input.params),
      s = localStrip(parameters);
    const construction = await describe(s, features(s));
    c.signal.throwIfAborted();
    const value = await sealAssetRecipe({
      provider: walkwayProvider,
      outputType: walkwayType,
      packageDigest: this.packageDigest,
      catalog: input.catalog,
      dependencyFingerprint: input.dependencyFingerprint,
      recipeVersion: 1,
      parameters,
      construction,
    });
    c.signal.throwIfAborted();
    if (new TextEncoder().encode(canonicalAssetRecipe(value)).length > input.budget.bytes)
      return insufficient;
    return { kind: "Witness", value };
  }
  /** @param req - One pinned recipe and one requested level. @param c - Worker fence.
   * @returns Transferable geometry or a classified refusal. A new hash over forged
   * slot ownership is insufficient: reconstruct the exact descriptors before use. */
  async build(
    req: BuildRequest<WalkwayRecipe>,
    c: ProviderControl,
  ): Promise<ProviderResult<BuiltAsset>> {
    c.signal.throwIfAborted();
    const { level, budget } = req;
    if (level !== 0 && level !== 1 && level !== 2) return unsupported;
    if (budget.work < 2) return insufficient;
    const { digest, ...r } = decodeWalkwayRecipe(req.prepared);
    if (r.packageDigest !== this.packageDigest || (await hashAssetRecipe(r)) !== digest)
      throw new ContractFault("InvalidAsset", "/walkway", "Stale walkway pin");
    const s = localStrip(r.parameters),
      plan = features(s),
      confirmed = await describe(s, plan);
    if (canonicalAssetRecipe(confirmed) !== canonicalAssetRecipe(r.construction))
      throw new ContractFault("InvalidAsset", "/walkway", "Inconsistent walkway construction");
    const limit = confirmed.lods[level];
    if (!limit || limit.maxBytes > budget.bytes || limit.maxTriangles > budget.triangles)
      return insufficient;
    c.signal.throwIfAborted();
    const geometry = draw(s.id, plan, level);
    c.signal.throwIfAborted();
    return { kind: "Witness", value: { schemaVersion: 1, recipe: digest, level, geometry } };
  }
}
/** @param pin - Verified artifact. @returns Independently selectable walking deck operation. */
export function linkWalkway(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: walkwayProvider,
    params: decodeWalkwayParameters,
    prepared: decodeWalkwayRecipe,
    create: () => new WalkwayBuilder(pin.digest),
  });
}
