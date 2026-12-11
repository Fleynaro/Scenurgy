import type { LocalPose } from "@scenurgy/asset-sdk";
import { sealAssetRecipe } from "@scenurgy/asset-sdk";
import { canonicalHash, canonicalJson, parseDurableId, parseSymbol } from "@scenurgy/contracts";
import type { DurableId, Vec3 } from "@scenurgy/contracts";
import type { AssetBinding, WorldJournal } from "@scenurgy/world";

/** Publish an independently authorized physical obstruction using the normal World transaction.
 * @param journal - Root writer receiving the construction. @param continuity - Installed context.
 * @param owner - Durable identity, independent of generation roles. @param frame - Shared frame.
 * @param position - Frame-space translation. @param extent - Conservative box from the fixture origin.
 * @param type - Optional declared semantic type, independent of the physical provider's authority.
 * @param rotation - Exact independently assigned frame orientation. */
export async function placeForeignBody(
  journal: WorldJournal,
  continuity: DurableId,
  owner: DurableId,
  frame: DurableId,
  position: Vec3,
  extent: Vec3,
  type = parseSymbol("fixture:obstacle", ""),
  rotation: LocalPose["rotation"] = [0, 0, 0, 1],
) {
  const { world, timeline, catalog, revision } = journal.head();
  const provider = parseSymbol("fixture:independent", "");
  const packageDigest = "c".repeat(64);
  const recipe = await sealAssetRecipe({
    provider,
    packageDigest,
    catalog,
    dependencyFingerprint: await canonicalHash([owner, frame]),
    recipeVersion: 1,
    construction: {
      schemaVersion: 1,
      bounds: { min: [0, 0, 0], max: extent },
      accuracy: "conservative",
      parts: [],
      slots: [],
      attachments: [],
      supports: [],
      colliders: [],
      body: { kind: "static" },
      fracture: { kind: "none", reason: parseSymbol("fixture:survey", "") },
      lods: [{ level: 0, deviation: 0, maxTriangles: 0, maxBytes: 0, exactParts: [], ports: [] }],
    },
  });
  const binding: AssetBinding = {
    schemaVersion: 1,
    owner,
    frame,
    recipe,
    pose: { position, rotation },
  };
  const start = journal.begin(
    {
      world,
      timeline,
      catalog,
      expectedRevision: revision,
      commandId: parseDurableId("fixture:place." + String(revision), ""),
      hash: await canonicalHash(binding),
    },
    {
      world,
      timeline,
      continuity,
      roles: [],
      subjectGenesis: [],
      destroyIds: [],
      genesisTypes: [type],
      assetBindings: [{ owner, frame, provider, packageDigest }],
    },
  );
  if (start.kind !== "Attempt") throw Error("Expected independent construction grant");
  return journal.commit(
    await journal.prepare(
      start.attempt,
      {
        bindings: {},
        events: [
          { kind: "Entity.Genesis", entity: { id: owner, types: [type] } },
          { kind: "Asset.Bind", binding },
        ],
      },
      ({ after }) => {
        const body = after.asset(owner);
        return !!body && canonicalJson(body) === canonicalJson(binding);
      },
    ),
  );
}

/** Fill a frame's retained-record budget using disjoint, independently authorized claims.
 * @param journal - Root before the installation's command. @param continuity - Host grant.
 * @param frame - Shared metre frame. @param count - Number of occupied records to seed outside
 * the surveyed rooms and substrates, preserving all their actual placement space. */
export async function placeRemoteClaims(
  journal: WorldJournal,
  continuity: DurableId,
  frame: DurableId,
  count: number,
) {
  const { world, timeline, catalog, revision } = journal.head();
  const owner = (key: string) => parseDurableId(key, "");
  const claimant = owner("holdout:leases"),
    obligation = owner("holdout:reserved");
  const claims = Array.from({ length: count }, (_, i) => ({
    id: owner("holdout:lease." + String(i)),
    owner: claimant,
    obligation,
    frame,
    catalog,
    witness: "a".repeat(64),
    verifiedRevision: revision + 1,
    bounds: { min: [1000 + 2 * i, 0] as const, max: [1001 + 2 * i, 1] as const },
  }));
  const attempt = journal.begin(
    {
      world,
      timeline,
      catalog,
      commandId: owner("holdout:lease-survey"),
      hash: await canonicalHash(claims),
    },
    {
      world,
      timeline,
      continuity,
      roles: [],
      subjectGenesis: [],
      destroyIds: [],
      genesisTypes: ["fixture:holder"],
      planarClaims: [
        {
          owner: claimant,
          obligation,
          frame,
          bounds: { min: [1000, 0], max: [1000 + 2 * count, 1] },
        },
      ],
    },
  );
  if (attempt.kind !== "Attempt") throw Error("Missing scoped reservation grant");
  journal.commit(
    await journal.prepare(
      attempt.attempt,
      {
        bindings: {},
        events: [
          { kind: "Entity.Genesis", entity: { id: claimant, types: ["fixture:holder"] } },
          ...claims.map((reservation) => ({ kind: "Reservation.Claim" as const, reservation })),
        ],
      },
      ({ after }) => after.occupancy(frame, 100).reservations.length === count,
    ),
  );
}
