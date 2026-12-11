import {
  canonicalHash,
  canonicalJson,
  freezeData,
  loadCatalog,
  parseDurableId,
  parseLocalId,
} from "@scenurgy/contracts";
import type { GenerationIR, SymbolDefinition } from "@scenurgy/contracts";
import { prepareCapabilityOffers } from "@scenurgy/generation";
import type { CapabilityProvider } from "@scenurgy/generation";
import { accessPolicyIds, accessPolicySymbols, accessPrograms } from "@scenurgy/settlement-pack";
import type { OperationObservation } from "@scenurgy/telemetry";
import {
  realizeSpanningDeck,
  realizeSupportedPavement,
  spanningDeckAccessVersion,
  supportedPavementAccessVersion,
} from "../spatial/access";
import type { AccessPassage, AccessProof, AccessSurvey } from "../spatial/access";
import { sealMeshLayer, sealNumericMeshBuffer } from "../spatial/mesh-witness";
import {
  buildRiverSiteGround,
  referenceBounds,
  siteGroundProfile,
  surveyTerracedReach,
} from "@scenurgy/world-host/reference-terrace";
import type { AccessContext } from "../semantics/access";
import { inferAccess } from "../semantics/access";
import type { AccessRoles } from "../semantics/access";

export const accessAreaId = parseDurableId("access:area", "");
export const accessContinuity = parseDurableId("access:continuity", "");
export const accessClaimId = parseDurableId("access:protection", "");
export const accessContext = freezeData({
  setting: accessPolicyIds.setting,
  continuity: accessContinuity,
});
export const accessScope = referenceBounds;
const demandId = parseDurableId("access:unrealized-passage", "");
const profile = freezeData({
  version: "scenurgy:access-proof/v1",
  minimumWidthMm: 3000,
  wetDepthMm: 1000,
});
type Verified = Extract<
  ReturnType<typeof realizeSupportedPavement> | ReturnType<typeof realizeSpanningDeck>,
  { kind: "Verified" }
>;
type GeometryInput = { readonly passage: AccessPassage; readonly survey: AccessSurvey };

/** Host-linked capability implementations. The domain rule program never imports this table. */
const links = [
  {
    id: "paving",
    type: "access:level-surface",
    version: supportedPavementAccessVersion,
    capabilities: [accessPolicyIds.support],
    realize: realizeSupportedPavement,
  },
  {
    id: "span",
    type: "access:spanning-surface",
    version: spanningDeckAccessVersion,
    capabilities: [accessPolicyIds.support, accessPolicyIds.crossing],
    realize: realizeSpanningDeck,
  },
] as const;
const providerId = (id: string) => "access:provider-" + id;
export const passageIds = links.map((row) => parseDurableId("access:passage-" + row.id, ""));

/** Install independent vocabulary/programs and host-linked capability versions under one lock.
 * Requests never choose an implementation by selecting a different edition within this runtime. */
async function install() {
  const symbols: SymbolDefinition[] = [
    ...accessPolicySymbols,
    ...links.flatMap((l) => [
      {
        id: providerId(l.id),
        kind: "provider" as const,
        label: l.type,
        outputs: [accessPolicyIds.passage],
      },
      {
        id: l.type,
        kind: "design" as const,
        label: l.type,
        design: { type: accessPolicyIds.passage, edition: "v1" },
      },
    ]),
  ];
  const rulePin = accessPrograms(parseLocalId("owner", ""));
  const artifact = await canonicalHash({
    profile,
    terrain: siteGroundProfile,
    rulePin,
    links: links.map(({ id, type, version, capabilities }) => ({
      id,
      type,
      version,
      capabilities,
    })),
  });
  const manifest = {
    namespace: "access",
    version: "1.0.0",
    schemaVersion: 1,
    dependencies: [],
    symbols,
  };
  // Metadata pins the normalized program and all linked physical recipe editions.
  const configured = {
    ...manifest,
    symbols: manifest.symbols.map((s) =>
      s.design ? { ...s, design: { ...s.design, artifactDigest: artifact } } : s,
    ),
  };
  const digest = await canonicalHash(configured);
  const bytes = new TextEncoder().encode(canonicalJson(configured));
  const metadata = await loadCatalog(
    [{ namespace: manifest.namespace, version: manifest.version, digest }],
    { read: (pin) => Promise.resolve(pin.digest === digest ? bytes : undefined) },
  );
  return { metadata, catalog: metadata.lock };
}
let retention: ReturnType<typeof install> | undefined;
export const installedAccess = () => (retention ??= install());

/** @param scope - Normalized authority envelope in metres. @returns The XZ restriction in mm.
 * Non-exact millimetres are outside this finite provider family, not rounded silently. */
function passageOf(scope: GenerationIR["scope"]): AccessPassage | undefined {
  const [x0, y0, z0] = scope.min,
    [x1, y1, z1] = scope.max;
  const minXmm = x0 * 1000,
    maxXmm = x1 * 1000,
    minYmm = y0 * 1000,
    maxYmm = y1 * 1000,
    minZmm = z0 * 1000,
    maxZmm = z1 * 1000,
    centerZmm = (z0 + z1) * 500;
  if (![minXmm, maxXmm, minYmm, maxYmm, minZmm, maxZmm, centerZmm].every(Number.isSafeInteger))
    return undefined;
  return {
    frame: scope.frame,
    startXmm: minXmm,
    endXmm: maxXmm,
    centerZmm,
    minWidthMm: profile.minimumWidthMm,
    envelope: { minXmm, maxXmm, minYmm, maxYmm, minZmm, maxZmm },
  };
}

/** @param proof - Independently read ground-backed surface.
 * @param scope - Admitted authority envelope.
 * @param positions - A complete layer of generated vertices.
 * @returns No publication if any actual vertex or claim would spill out of the scope. */
function bounded(
  proof: AccessProof,
  scope: GenerationIR["scope"],
  positions: Float32Array,
): boolean {
  if (
    proof.frame !== scope.frame ||
    !positions.length ||
    positions.length % 3 ||
    positions.length > 40_000
  )
    return false;
  for (let i = 0; i < positions.length; i++) {
    const n = positions[i],
      axis = i % 3,
      a = scope.min[axis],
      b = scope.max[axis];
    if (n === undefined || a === undefined || b === undefined || !(n >= a && n <= b)) return false;
  }
  return true;
}

export interface AccessOffer {
  readonly id: ReturnType<typeof parseDurableId>;
  readonly design: string;
  readonly facts: readonly string[];
  readonly physical: Verified;
}

/** Install observations only at their actual exact World/seed/catalog/scope.
 * First ground the authored rules on the requested membership and observed relation. Then let
 * the same capability registry prepare only eligible offers. Nothing here reads a scenario name. */
export async function prepareAccess(
  captured: Omit<AccessContext, "overlapsWater">,
  roles: AccessRoles,
  signal: AbortSignal,
  observe?: (name: string) => Pick<OperationObservation, "finish">,
) {
  const passage = passageOf(captured.scope);
  if (!passage) return undefined;
  signal.throwIfAborted();
  const terrain = await buildRiverSiteGround(captured.seed);
  const channel = surveyTerracedReach(terrain, profile.wetDepthMm, true);
  if (channel.kind !== "Witness" || terrain.tile.frame !== captured.scope.frame) return undefined;
  const water = channel.wet,
    z = passage.centerZmm,
    radius = passage.minWidthMm / 2;
  // The signed complete footprint, not a property of the selected solution, defines the guard.
  const overlapsWater =
    water.minXmm <= passage.endXmm &&
    water.maxXmm >= passage.startXmm &&
    water.minZmm <= z + radius &&
    water.maxZmm >= z - radius;
  const context: AccessContext = freezeData({ ...captured, overlapsWater });
  const inferred = inferAccess(context, roles, accessAreaId, demandId);
  if (!inferred) return undefined;
  const survey: AccessSurvey = {
    tile: terrain.tile,
    waterComplete: true,
    waters: [{ mesh: channel.mesh, wet: water, request: channel.request }],
  };
  const { metadata } = await installedAccess();
  if (metadata.lock !== context.catalog) return undefined;
  const linked = new Set(
    metadata.providersForType(accessPolicyIds.passage, context).map((x) => x.id),
  );
  const providers: CapabilityProvider<GeometryInput, AccessOffer>[] = links
    .filter(
      (l) =>
        linked.has(providerId(l.id)) &&
        inferred.requiredOperations.every((op) => l.capabilities.some((c) => c === op)),
    )
    .map((l) => ({
      id: l.id,
      capabilities: l.capabilities,
      prepare: ({ passage, survey }, _capability, abort) => {
        const result = l.realize(passage, survey, abort, observe);
        if (result.kind !== "Verified") {
          // A constructive refusal in this bounded projection is not global non-existence.
          return { kind: "Unknown", reason: result.kind };
        }
        const p = result.proof;
        if (
          !bounded(p, context.scope, result.mesh.geometry.positions) ||
          !bounded(p, context.scope, result.mesh.collision.positions)
        )
          return { kind: "Unknown", reason: "OutsideAuthorizedEnvelope" };
        // Registry capabilities advertise eligibility only. Semantic truth comes from the
        // independently measured support, width and clearance of this exact fitted mesh.
        if (
          p.startXmm !== passage.startXmm ||
          p.endXmm !== passage.endXmm ||
          p.centerZmm !== passage.centerZmm ||
          p.clearWidthMm < passage.minWidthMm ||
          p.bearings.length === 0 ||
          p.providerVersion !== l.version
        )
          return { kind: "Unknown", reason: "IncompleteSupportProof" };
        const facts: string[] = [accessPolicyIds.support];
        if (
          p.providerVersion === spanningDeckAccessVersion &&
          p.bearings.length === 2 &&
          p.waterFootprints.length > 0 &&
          context.overlapsWater
        )
          facts.push(accessPolicyIds.crossing);
        const id = parseDurableId("access:passage-" + l.id, "");
        return {
          kind: "Offers",
          offers: [
            {
              id,
              value: {
                id,
                design: l.type,
                facts,
                physical: result,
              },
            },
          ],
        };
      },
    }));
  const prepared = prepareCapabilityOffers({
    capability: accessPolicyIds.support,
    context: { passage, survey },
    providers,
    budget: { maxProviders: 8, maxOffers: 16 },
    signal,
    ...(observe ? { observe } : {}),
  });
  // The view and fitted mesh buffers are private to this captured attempt. Providers never
  // get a writer, and independently checked content can be sealed at the F11 barrier.
  return { context, inferred, prepared, tile: terrain.tile, water: channel.mesh };
}

/** Seal the exact owned geometry and its branch/context inputs, never a provider label alone. */
export async function accessWitness(
  planned: NonNullable<Awaited<ReturnType<typeof prepareAccess>>>,
  offer: AccessOffer,
) {
  return canonicalHash({
    context: planned.context,
    required: planned.inferred.requiredOperations,
    ruleEffects: planned.inferred.effects,
    offer: offer.id,
    proof: offer.physical.proof,
    physical: await sealMeshLayer(offer.physical.mesh),
    terrain: await sealNumericMeshBuffer(planned.tile.geometry.positions),
    terrainTriangles: await sealNumericMeshBuffer(planned.tile.geometry.indices),
    water: await sealNumericMeshBuffer(planned.water.positions),
    waterTriangles: await sealNumericMeshBuffer(planned.water.indices),
  });
}
