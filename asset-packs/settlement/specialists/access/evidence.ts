import { canonicalHash, freezeData, parseDurableId } from "@scenurgy/contracts";
import type { DurableId, GenerationIR } from "@scenurgy/contracts";
import { prepareCapabilityOffers } from "@scenurgy/generation";
import type { CapabilityProvider, ContactRenderLayers } from "@scenurgy/generation";
import { accessPolicyIds } from "../../semantics/access-vocabulary";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { AccessPassage, AccessResult, AccessSurvey } from "./geometry";
import { measurePassageSurface } from "./geometry/passage-surface";
import { sealMeshLayer, sealNumericMeshBuffer } from "@scenurgy/generation";
import {
  buildRiverSiteGround,
  referenceBounds,
  surveyTerracedReach,
} from "../../reference-surveys/terraced-reach";
import { inferAccess } from "./observations";
import type { AccessContext, AccessRoles } from "./observations";
import { accessProofProfile } from "./catalog";
import type { AccessInstallation } from "./catalog";

export const accessAreaId = parseDurableId("access:area", "");
export const accessContinuity = parseDurableId("access:continuity", "");
export const accessClaimId = parseDurableId("access:protection", "");
export const accessContext = freezeData({
  setting: accessPolicyIds.setting,
  continuity: accessContinuity,
});
export const accessScope = referenceBounds;
const demandId = parseDurableId("access:unrealized-passage", "");
type Verified = Extract<AccessResult<ContactRenderLayers>, { kind: "Verified" }>;
type GeometryInput = { readonly passage: AccessPassage; readonly survey: AccessSurvey };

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
    minWidthMm: accessProofProfile.minimumWidthMm,
    envelope: { minXmm, maxXmm, minYmm, maxYmm, minZmm, maxZmm },
  };
}

export interface AccessOffer {
  readonly id: ReturnType<typeof parseDurableId>;
  readonly design: string;
  readonly type: string;
  readonly facts: readonly string[];
  readonly physical: Verified;
}

/** Install observations only at their actual exact World/seed/catalog/scope.
 * First ground the authored rules on the requested membership and observed relation. Then let
 * the same capability registry prepare only eligible offers. Nothing here reads a scenario name. */
export async function prepareAccess(
  captured: Omit<AccessContext, "overlapsWater">,
  roles: AccessRoles,
  installation: AccessInstallation,
  signal: AbortSignal,
  observe?: (name: string) => Pick<OperationObservation, "finish">,
  selected?: DurableId,
  owners?: ReadonlyMap<DurableId, DurableId>,
) {
  const passage = passageOf(captured.scope);
  if (!passage) return undefined;
  signal.throwIfAborted();
  const terrain = await buildRiverSiteGround(captured.seed);
  const channel = surveyTerracedReach(terrain, accessProofProfile.wetDepthMm, true);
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
  if (installation.catalog !== context.catalog) return undefined;
  const providers: CapabilityProvider<GeometryInput, AccessOffer>[] = installation.providers
    .filter(
      (link) =>
        (!owners || owners.has(link.owner)) &&
        (selected === undefined || (owners?.get(link.owner) ?? link.owner) === selected) &&
        (roles.design === undefined || link.design === roles.design) &&
        installation.metadata.isSubtype(
          link.outputType,
          roles.passageType ?? accessPolicyIds.passage,
        ) &&
        inferred.requiredOperations.every((op) => link.capabilities.includes(op)),
    )
    .map((l) => ({
      id: l.id,
      capabilities: l.capabilities,
      prepare: ({ passage, survey }, _capability, abort) => {
        const result = l.realize(passage, survey, abort, observe);
        if (result.kind !== "Verified") {
          if (result.kind === "Rejected" && roles.design !== undefined)
            return { kind: "Offers", offers: [] };
          // A constructive refusal in this bounded projection is not global non-existence.
          return { kind: "Unknown", reason: result.kind };
        }
        const p = result.proof;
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
        const measured = measurePassageSurface(passage, survey, p, result.mesh, abort);
        if (typeof measured !== "object") return { kind: "Unknown", reason: measured };
        const facts: string[] = [accessPolicyIds.support];
        if (context.overlapsWater && measured.crossesWater) facts.push(accessPolicyIds.crossing);
        const id = owners?.get(l.owner) ?? l.owner;
        return {
          kind: "Offers",
          offers: [
            {
              id,
              value: {
                id,
                design: l.design,
                type: l.outputType,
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
