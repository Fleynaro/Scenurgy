import { sealAssetRecipe, type BuiltAsset } from "@scenurgy/asset-sdk";
import {
  canonicalJson,
  freezeData,
  parseLocalId,
  parseSymbol,
  type Vec2,
} from "@scenurgy/contracts";
import {
  placedFloorSource,
  readHorizontalDatum,
  sealPlacedFloorUse,
  type GenerationUnresolved,
  type PlacedFloorDemand,
  type PlacedFloorUse,
} from "@scenurgy/generation";
import type { AssetBinding, EventBatch, WorldHistoryReader } from "@scenurgy/world";
import { WorldJournal, WorldFault } from "@scenurgy/world";
import { nativeGroundFixture } from "../../builders/site/fabrication";
import { stockSeed } from "../../builders/site/stream";
import { siteRoot, supportRelation } from "../../semantics/site-stock";
import { sitePose } from "../../site/contact";
import { siteContext, siteFrame } from "./catalog";
import { measureSitePrisms, type SiteFloorClearanceOptions } from "./floor-clearance";
import { restoreSite, siteHistory, type CheckedSite } from "./history";
import { gridRatio, ProjectionFault, Survey } from "./survey";
import { projectRegionalTechnology } from "./technology";
import type { SiteInstallation } from "./installation";
import { owner } from "./planning";

/** One authorized recipient and its full proposed footprint plus separated
 * worktop clear volumes. These are trusted host inputs, not claims made by
 * the stock, Director JSON, or the saved output shape. */
export type SiteTabletopDemand = PlacedFloorDemand & PlacedFloorUse;
type TabletopObservation =
  | { readonly kind: "Witness"; readonly height: number }
  | GenerationUnresolved;
type Reason = GenerationUnresolved["reason"];
const unresolved = (reason: Reason): GenerationUnresolved => ({ kind: "Unresolved", reason });

/** Derive the consumer's exact tabletop selector from an already recovered
 * ordinary Site and its installed recipe. This is not itself a surface grant.
 * @param site - Authenticated original placement plan.
 * @param kit - Exact installed stock variants.
 * @param donor - Immutable asset binding from that view.
 * @param recipient - The separately pre-authorized fresh role identifier.
 * @param scope - Requested metric neighbourhood, never enlarged here.
 * @returns The declared surface to remeasure, or undefined if this donor lacks one. */
export function siteTabletopForReceiver(
  site: Pick<CheckedSite, "plan">,
  kit: SiteInstallation,
  donor: AssetBinding,
  recipient: PlacedFloorDemand["recipient"],
  scope: PlacedFloorDemand["scope"],
): PlacedFloorDemand | undefined {
  if (donor.frame !== scope.frame || donor.owner === recipient) return;
  const placed = site.plan.placed.find((p) => owner(p.id) === donor.owner);
  const row = placed && kit.stock.form(placed.form);
  if (
    !row?.horizontalDatum ||
    row.provider !== donor.recipe.provider ||
    row.type !== donor.recipe.outputType
  )
    return;
  return { recipient, source: placedFloorSource(donor, row.horizontalDatum.surface), scope };
}

/** Reopen the actual donor independently of a builder's detached claim.
 * The retained Site record must already account for the body, its enclosing
 * floor and all other occupants, from the same publication and pose. */
async function measureTabletop(
  source: WorldHistoryReader,
  journal: WorldJournal,
  kit: SiteInstallation,
  demand: SiteTabletopDemand,
  options: SiteFloorClearanceOptions,
): Promise<TabletopObservation> {
  options.signal?.throwIfAborted();
  const { head, view } = source.snapshot();
  if (
    head.catalog !== kit.metadata.lock ||
    demand.scope.frame !== siteFrame ||
    demand.source.frame !== siteFrame ||
    demand.source.owner === demand.recipient ||
    ![...demand.scope.min, ...demand.scope.max].every(Number.isFinite)
  )
    return unresolved("Unsupported");
  if (view.entity(demand.recipient) || view.asset(demand.recipient))
    return unresolved("RejectedAssignment");
  if (
    !kit.metadata.hasActiveProviderOutput(
      demand.reader.provider,
      demand.reader.outputType,
      siteContext,
    )
  )
    return unresolved("Unsupported");
  const donor = view.asset(demand.source.owner);
  const birth = journal.birthBatch(demand.source.owner);
  const admitted = birth && journal.admittedBatch(birth);
  if (
    !donor ||
    !birth ||
    !admitted ||
    birth.revision > head.revision ||
    admitted.cursor > head.commandCursor ||
    !birth.events.some(
      (e) => e.kind === "Asset.Bind" && canonicalJson(e.binding) === canonicalJson(donor),
    ) ||
    canonicalJson(placedFloorSource(donor, demand.source.surface)) !== canonicalJson(demand.source)
  )
    return unresolved("IncompleteContext");
  const restored = await restoreSite(source, undefined, kit);
  options.signal?.throwIfAborted();
  const { placed } = restored.plan;
  const table = placed.find((p) => owner(p.id) === donor.owner);
  const row = table && kit.stock.form(table.form);
  const port = row?.horizontalDatum;
  const reopen = row && nativeGroundFixture(row);
  if (
    !table ||
    !row ||
    !port ||
    !reopen ||
    table.socket ||
    table.joint ||
    donor.recipe.provider !== row.provider ||
    donor.recipe.outputType !== row.type ||
    demand.source.surface !== port.surface
  )
    return unresolved("Unsupported");

  const enclosing = [donor.owner];
  if (table.bay) {
    const parent = owner(table.bay.owner);
    const room = placed.find((p) => p.id === table.bay?.owner);
    if (
      !room ||
      room.bay ||
      !view.asset(parent) ||
      !restored.edges.some(
        (edge) =>
          edge.from === parent && edge.to === donor.owner && edge.relation === supportRelation,
      )
    )
      return unresolved("IncompleteContext");
    enclosing.push(parent);
  }

  const volumes = [demand.body, ...demand.keepClear];
  if (
    !demand.keepClear.length ||
    demand.keepClear.length > 3 ||
    demand.keepClear.some(
      ({ min, max }) =>
        !(
          max[0] < demand.body.min[0] ||
          min[0] > demand.body.max[0] ||
          max[1] < demand.body.min[1] ||
          min[1] > demand.body.max[1]
        ),
    ) ||
    volumes.some(
      ({ min, max, height }) =>
        ![...min, ...max, height].every(Number.isFinite) ||
        !(min[0] < max[0] && min[1] < max[1] && height > 0 && height <= 2) ||
        min[0] < demand.scope.min[0] ||
        max[0] > demand.scope.max[0] ||
        min[1] < demand.scope.min[2] ||
        max[1] > demand.scope.max[2],
    )
  )
    return unresolved("RejectedAssignment");
  const capability = kit.stock.externalTechnology(demand.reader.provider, demand.reader.outputType);
  if (capability) {
    // Re-project the authenticated original map, not the placed workbench's
    // appearance, an untrusted saved residence label or the camera position.
    const remembered = siteHistory(view, source)?.entries[0]?.data.siteSource;
    if (!remembered) return unresolved("IncompleteContext");
    const { cellSize, size } = restored.plan;
    const cells = (min: number, max: number) =>
      [Math.floor(gridRatio(min / cellSize)), Math.ceil(gridRatio(max / cellSize))] as const;
    const [x0, x1] = cells(demand.body.min[0], demand.body.max[0]);
    const [z0, z1] = cells(demand.body.min[1], demand.body.max[1]);
    if (!(x0 >= 0 && z0 >= 0 && x1 <= size && z1 <= size && x0 < x1 && z0 < z1))
      return unresolved("RejectedAssignment");
    try {
      const field = projectRegionalTechnology(
        remembered.ir,
        new Survey(size, cellSize),
        new Set(kit.stock.technologies),
      ).forRequirement(capability);
      let missing = false;
      for (let z = z0; z < z1; z++) {
        for (let x = x0; x < x1; x++) {
          const cell = z * size + x;
          if (field.denied.has(cell)) return unresolved("RejectedAssignment");
          missing ||= !field.permitted.has(cell);
        }
      }
      if (missing) return unresolved("IncompleteContext");
    } catch (error) {
      if (error instanceof ProjectionFault) return unresolved(error.reason);
      throw error;
    }
  }
  const seed = stockSeed(table.id, restored.plan.seed);
  const near = reopen(table.style, seed, 1);
  const far = reopen(table.style, seed, 2);
  if (canonicalJson(near.construction) !== canonicalJson(far.construction))
    return unresolved("IncompleteContext");
  const readShape = await sealAssetRecipe({
    provider: donor.recipe.provider,
    packageDigest: donor.recipe.packageDigest,
    recipeVersion: donor.recipe.recipeVersion,
    catalog: donor.recipe.catalog,
    dependencyFingerprint: donor.recipe.digest,
    construction: near.construction,
  });
  const datum = readShape.construction.attachments.find(({ id }) => id === port.datum);
  if (!datum) return unresolved("IncompleteContext");
  const pose = sitePose(table, restored.plan.cellSize);
  const corner = (x: number, z: number): Vec2 => {
    const q = x - pose.x,
      r = z - pose.z;
    const [a, , b] = datum.pose.position;
    switch (pose.turn) {
      case 0:
        return [q - a, r - b];
      case 1:
        return [-r - a, q - b];
      case 2:
        return [-q - a, -r - b];
      case 3:
        return [r - a, -q - b];
    }
  };
  const corners = volumes.flatMap(({ min, max }) => [corner(...min), corner(...max)]);
  const built = (level: 1 | 2, geometry: BuiltAsset["geometry"]): BuiltAsset => ({
    schemaVersion: 1,
    level,
    geometry,
    recipe: readShape.digest,
  });
  // This is the native reconstitution of the original Site-derived asset,
  // not a new or substituted durable recipe. The original digest anchors it.
  const measured = await readHorizontalDatum(
    readShape,
    [built(1, near.geometry), built(2, far.geometry)],
    {
      datum: parseLocalId(port.datum, ""),
      contract: parseSymbol(port.contract, ""),
      surfaces: [parseLocalId(port.surface, "")],
      version: port.version,
      min: [Math.min(...corners.map(([x]) => x)), Math.min(...corners.map(([, z]) => z))],
      max: [Math.max(...corners.map(([x]) => x)), Math.max(...corners.map(([, z]) => z))],
      clearance: Math.max(...volumes.map(({ height }) => height)),
    },
  );
  if (measured.kind !== "Witness")
    return unresolved(
      measured.reason === "BudgetExceeded"
        ? measured.reason
        : measured.reason === "Unsupported"
          ? "Unsupported"
          : "RejectedAssignment",
    );
  const height = measured.prism.min[1] + table.y;
  if (
    !(demand.scope.min[1] <= height) ||
    volumes.some((v) => !(height + v.height <= demand.scope.max[1]))
  )
    return unresolved("RejectedAssignment");

  const ground = view.byType(siteRoot, undefined, 2).map(({ id }) => id);
  if (ground.length !== 1 || !ground[0]) return unresolved("IncompleteContext");
  const space = measureSitePrisms(
    restored.plan,
    kit,
    ground[0],
    view.occupancy(siteFrame, 100),
    enclosing,
    volumes.map(({ min, max, height: h }) => ({
      min: [min[0], height, min[1]],
      max: [max[0], height + h, max[1]],
    })),
    options,
  );
  return space.kind === "Witness" ? { kind: "Witness", height } : space;
}

/** Recheck an exact authenticated publication view. This read does not
 * acquire live issuance authority even when the boundary is current. */
export async function restoreTabletopAtBoundary(
  journal: WorldJournal,
  kit: SiteInstallation,
  batch: EventBatch,
  side: "before" | "after",
  demand: SiteTabletopDemand,
  options: SiteFloorClearanceOptions = {},
): Promise<TabletopObservation> {
  if (!(journal instanceof WorldJournal)) return unresolved("IncompleteContext");
  try {
    const boundary = journal.readPublicationBoundary(batch, side, 24);
    return boundary
      ? await measureTabletop(
          boundary.source,
          journal,
          kit,
          freezeData(structuredClone(demand)),
          options,
        )
      : unresolved("IncompleteContext");
  } catch (error) {
    if (error instanceof WorldFault && error.code === "BudgetExceeded")
      return unresolved(error.code);
    throw error;
  }
}

/** Preview the same occupied frame without issuing a live recipient lease.
 * @param journal - The original open World at the author's current root view.
 * @param kit - Original exact authoring catalog.
 * @param demand - Bounded donor, receiver, body and vacant work volumes.
 * @param options - Same physical work and cancellation envelope as ordinary F11.
 * @returns A measurement, never transferable publication authority. */
export async function inspectSiteTabletopUse(
  journal: WorldJournal,
  kit: SiteInstallation,
  demand: SiteTabletopDemand,
  options: SiteFloorClearanceOptions = {},
): Promise<TabletopObservation> {
  options.signal?.throwIfAborted();
  const { head, view } = journal.snapshot();
  if (head.parent) return unresolved("Unsupported");
  const current = () => journal.head() === head && journal.read() === view;
  try {
    const measured = await measureTabletop(
      journal,
      journal,
      kit,
      freezeData(structuredClone(demand)),
      options,
    );
    options.signal?.throwIfAborted();
    return current() ? measured : unresolved("Stale");
  } catch (error) {
    options.signal?.throwIfAborted();
    if (!current()) return unresolved("Stale");
    if (error instanceof WorldFault && error.code === "BudgetExceeded")
      return unresolved(error.code);
    throw error;
  }
}

/** Issue only through the existing bounded receiver lease. The trusted
 * host must still authorize an exact F11 operation and validate its result. */
export async function restoreSiteTabletopUse(
  journal: WorldJournal,
  kit: SiteInstallation,
  demand: SiteTabletopDemand,
  options: SiteFloorClearanceOptions = {},
) {
  const snapshot = journal.snapshot();
  const exact = freezeData(structuredClone(demand));
  const current = () => {
    const { head, view } = journal.snapshot();
    return (
      view === snapshot.view &&
      head.world === snapshot.head.world &&
      head.timeline === snapshot.head.timeline &&
      head.catalog === snapshot.head.catalog &&
      head.revision === snapshot.head.revision &&
      head.writerEpoch === snapshot.head.writerEpoch
    );
  };
  try {
    const measured = await measureTabletop(journal, journal, kit, exact, options);
    options.signal?.throwIfAborted();
    if (!current()) return unresolved("Stale");
    return measured.kind === "Witness"
      ? sealPlacedFloorUse(
          journal,
          snapshot,
          { metadata: kit.metadata, context: siteContext },
          exact,
          measured.height,
          exact,
        )
      : measured;
  } catch (error) {
    options.signal?.throwIfAborted();
    if (!current()) return unresolved("Stale");
    if (error instanceof WorldFault && error.code === "BudgetExceeded")
      return unresolved(error.code);
    throw error;
  }
}
