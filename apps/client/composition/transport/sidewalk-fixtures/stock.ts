import {
  canonicalAssetRecipe,
  sealAssetRecipe,
  validateBuiltAsset,
  validatePreparedAsset,
  type GeometryBatch,
} from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  parseSymbol,
  type DurableId,
  type Vec3,
} from "@scenurgy/contracts";
import { sealNumericMeshBuffer, type GenerationSnapshot } from "@scenurgy/generation";
import { nativeGroundFixture, type Cell } from "@scenurgy/settlement-pack";
import { blockPremisesLimit, frontierOwnerHeaderBytes } from "@scenurgy/settlement-pack/frontier";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import {
  occupiedAssetBounds,
  type AssetBinding,
  type Proposal,
  type WorldJournal,
} from "@scenurgy/world";
import { isCurrent } from "../retained-portals/custody";
import {
  openSidewalkRead,
  sidewalkReceiverCurrent,
  type SidewalkMeasurement,
} from "../sidewalk-receiver";
import { fixtureSitePrefix } from "./custody";
import { sidewalkFixtureOwner, type FixtureCommand } from "./contract";

type Envelope = FixtureCommand["bounds"];
const axes = [0, 1, 2] as const;
interface Body {
  readonly asset: AssetBinding;
  readonly measured: SidewalkMeasurement;
  readonly occupied: Envelope;
  readonly clear: Envelope;
  readonly otherClear?: Envelope;
  readonly verge?: Envelope;
  readonly chargedBytes: number;
}

const translate = ([x, y, z]: Vec3, [a, b]: Cell): Vec3 => [x + a, y, z + b];
const move = (a: Envelope, origin: Cell): Envelope => ({
  min: translate(a.min, origin),
  max: translate(a.max, origin),
});
const contains = (a: Envelope, b: Envelope) =>
  axes.every((i) => b.min[i] >= a.min[i] && b.max[i] <= a.max[i]);
const disjoint = (a: Envelope, b: Envelope) =>
  axes.some((i) => a.max[i] <= b.min[i] || b.max[i] <= a.min[i]);

/** @param kit - Exact opt-in stock. @param capability - Requirement type, not a builder selector.
 * @returns Only dry ground contract providers with a pinned compatible output. */
export function eligibleFixtures(kit: SiteInstallation, capability: string) {
  return kit.stock.rows.filter(
    (r) => !r.water && kit.metadata.isSubtype(r.type, capability) && nativeGroundFixture(r),
  );
}

const seal = async (b: GeometryBatch) =>
  [
    b.id,
    b.surfaces,
    await sealNumericMeshBuffer(b.positions),
    await sealNumericMeshBuffer(b.normals),
    await sealNumericMeshBuffer(b.indices),
    b.colors && (await sealNumericMeshBuffer(b.colors)),
    b.mapping.kind === "uv0" ? await sealNumericMeshBuffer(b.mapping.uv) : b.mapping,
  ].map((n) => n ?? null);

/** @param journal - Source journal used for the current fence and sealed occupancy census.
 * @param snapshot - Immutable before (warm) or exact completed checkpoint (cold).
 * @param kit - Matched catalog. @param hash - Admitted command hash.
 * @param demand - Explicit page addresses, roles and hard clearance.
 * @param signal - Bounded proof lifetime. @param after - Known complete cold output.
 * @returns An all-or-nothing proposal with both native tiers and support receipts. */
export async function buildSidewalkFixtures(
  journal: WorldJournal,
  snapshot: GenerationSnapshot,
  kit: SiteInstallation,
  hash: string,
  demand: FixtureCommand,
  signal: AbortSignal,
  after?: readonly DurableId[],
) {
  const prefix = fixtureSitePrefix(journal, snapshot, after);
  const current = () => isCurrent(journal, snapshot, signal);
  if (!prefix || !current()) return;
  const read = await openSidewalkRead(prefix.source, signal);
  if (!read || !current()) return;
  const bindings: Record<string, DurableId> = Object.create(null) as Record<string, DurableId>;
  const events: Proposal["events"][number][] = [];
  const pages = new Set<string>(),
    zones = new Map<string, number>();
  const bodies: Body[] = [];
  for (const p of demand.placements) {
    const lease = await read(p.address);
    if (
      !lease?.freePageBytes ||
      !sidewalkReceiverCurrent(lease) ||
      !current() ||
      lease.source.terrain !== prefix.surface.owner ||
      lease.source.recipe !== prefix.surface.recipe.digest ||
      lease.signedOwners + demand.placements.length > blockPremisesLimit
    )
      return;
    const inZone = (zones.get(p.address.zone) ?? 0) + 1;
    const page = lease.source.page.join(":");
    if (pages.has(page) || lease.zoneOwners + inZone > lease.zoneLimit) return;
    pages.add(page);
    zones.set(p.address.zone, inZone);
    const measured = lease.measure(p);
    if (!measured || measured.frame !== prefix.surface.frame) return;
    const { native, source } = measured;
    const owner = sidewalkFixtureOwner(hash, p.role);
    const provider = parseSymbol(measured.provider, "");
    const outputType = parseSymbol(measured.output, "");
    const pin = kit.metadata.packPin(provider.split(":")[0] ?? "");
    const occupied = move(measured.occupied, source.pageOrigin);
    const clear = move(measured.clearance, source.pageOrigin);
    const otherClear =
      measured.oppositeClearance && move(measured.oppositeClearance, source.pageOrigin);
    const verge = measured.vergeBounds && move(measured.vergeBounds, source.pageOrigin);
    if (
      !pin ||
      !contains(demand.bounds, occupied) ||
      !contains(demand.bounds, clear) ||
      (otherClear && !contains(demand.bounds, otherClear)) ||
      (verge && !contains(demand.bounds, verge)) ||
      (p.verge !== undefined) !== !!(verge && otherClear && measured.vergeEvidence) ||
      bodies.some(
        (b) =>
          !disjoint(b.clear, occupied) ||
          (b.otherClear && !disjoint(b.otherClear, occupied)) ||
          (otherClear && !disjoint(b.occupied, otherClear)) ||
          (b.verge && !disjoint(b.verge, occupied)) ||
          (verge && !disjoint(b.occupied, verge)) ||
          !disjoint(b.occupied, clear) ||
          !disjoint(b.occupied, occupied),
      ) ||
      canonicalJson(native.near.construction) !== canonicalJson(native.far.construction)
    )
      return;
    const proof = await canonicalHash({
      policy: p.verge ? "signed-sidewalk-verge-bind/2" : "signed-sidewalk-fixture-bind/1",
      source,
      owner,
      provider,
      outputType,
      occupied,
      clear,
      feet: measured.feet,
      passage: measured.passage,
      finishes: [native.near.palette, native.far.palette],
      ...(p.verge && {
        otherClear,
        verge,
        evidence: measured.vergeEvidence,
        oppositePassage: measured.oppositePassage,
      }),
      geometry: await Promise.all(
        [native.near.geometry, native.far.geometry].map(async (rows) =>
          Promise.all(rows.map(seal)),
        ),
      ),
    });
    if (!current() || !sidewalkReceiverCurrent(lease)) return;
    const recipe = await sealAssetRecipe({
      catalog: snapshot.head.catalog,
      packageDigest: pin.digest,
      recipeVersion: 1,
      dependencyFingerprint: hash,
      provider,
      outputType,
      construction: native.near.construction,
      sidewalkFixture: { version: p.verge ? 2 : 1, demand, proof },
    });
    const asset: AssetBinding = {
      schemaVersion: 1,
      owner,
      frame: measured.frame,
      recipe,
      pose: { ...measured.pose, position: translate(measured.pose.position, source.pageOrigin) },
    };
    if (!contains(demand.bounds, occupiedAssetBounds(asset))) return;
    const prepared = validatePreparedAsset(recipe);
    const reports = [native.near.geometry, native.far.geometry].map((geometry, i) =>
      validateBuiltAsset(
        prepared,
        { schemaVersion: 1, recipe: recipe.digest, geometry, level: i + 1 },
        { maxBytes: lease.freePageBytes },
      ),
    );
    // Include both materializations and the fully separate native contact;
    // conservative worst case remains within the old resident-page budget.
    const boxes = prepared.construction.colliders.filter(
      ({ response }) => response === "solid",
    ).length;
    const bytes =
      reports.reduce((n, r) => n + r.bytes, 0) +
      boxes * 2 * (8 * 12 + 36 * 2) +
      2 * canonicalAssetRecipe(recipe).length +
      frontierOwnerHeaderBytes(1);
    if (bytes > lease.freePageBytes || !current() || !sidewalkReceiverCurrent(lease)) return;
    bindings[p.role] = owner;
    events.push(
      { kind: "Entity.Genesis", entity: { id: owner, types: [outputType] } },
      { kind: "Asset.Bind", binding: asset },
    );
    bodies.push({
      asset,
      measured,
      occupied,
      clear,
      ...(verge && { verge }),
      ...(otherClear && { otherClear }),
      chargedBytes: bytes,
    });
  }
  return {
    proposal: { bindings, events } satisfies Proposal,
    originalOwners: prefix.originalOwners,
    bodies,
  };
}
