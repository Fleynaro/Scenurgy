import {
  validatePreparedAsset,
  type GeometryBatch,
  type LocalPose,
  type SurfaceSlot,
} from "@scenurgy/asset-sdk";
import type { DurableId } from "@scenurgy/contracts";
import type { SiteBounds, SiteGeometry, SitePlan } from "@scenurgy/settlement-pack";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";
import {
  literalLandingType,
  literalTransitionType,
} from "@scenurgy/settlement-pack/transport/literal-world";
import { roadStockSymbols } from "@scenurgy/settlement-pack/transport/road-stock";
import { literalGradeWitness } from "@scenurgy/settlement-pack/transport/literal-elevation";
import { readIndexedGradeView } from "../../../composition/transport/grade-replay";
import { readIndexedLiteralView } from "../../../composition/transport/literal-site";
import type { WorldJournal } from "@scenurgy/world";
import { gradeReplayCatalog } from "../../../composition/site/grade-replay.edition";
import { geometryBytes, siteOutputBytes } from "../../../compute/site/packet";
import { roadDraws } from "./draws";
import { sheetBytes } from "./streams";

interface Member {
  readonly owner: DurableId;
  readonly geometry: GeometryBatch;
  readonly slots: readonly SurfaceSlot[];
  readonly pose: LocalPose;
  /** Independently checked native source kept alive until the upload is prepared. */
  readonly nativeBytes: number;
}
type Mode = "archive" | "active-root";
type GradeAttachment = {
  readonly kind: "prefix" | "grade";
  readonly current: () => boolean;
  readonly geometry: SiteGeometry;
};
type SiteProjection =
  | { readonly kind: "Original" }
  | { readonly kind: "Invalid" }
  | { readonly kind: "Retained"; readonly selected: DurableId };
const nativeBytes = (mesh: {
  readonly positions: Float32Array;
  readonly indices: Uint16Array | Uint32Array;
}) => mesh.positions.byteLength + mesh.indices.byteLength;

/** Distinguish a genuine original Site from a malformed or partial road group.
 * A missing original connector cannot make orphan road owners disappear. */
export function selectSiteGrade(journal: WorldJournal): SiteProjection {
  const { view } = journal.snapshot();
  const [entry, extra] = view.byType(literalTransitionType, undefined, 2);
  if (entry)
    return !extra && entry.status === "live"
      ? { kind: "Retained", selected: entry.id }
      : { kind: "Invalid" };
  const extraStock =
    view.byType(literalLandingType, undefined, 1).length ||
    roadStockSymbols.some(
      ({ kind, id }) => kind === "type" && view.byType(id, undefined, 1).length,
    );
  return { kind: extraStock ? "Invalid" : "Original" };
}

const axes = [0, 1, 2] as const;
type MutableBounds = { min: [number, number, number]; max: [number, number, number] };
const envelope = (): MutableBounds => ({
  min: [Infinity, Infinity, Infinity],
  max: [-Infinity, -Infinity, -Infinity],
});

function include(target: MutableBounds, source: SiteBounds) {
  for (const k of axes) {
    target.min[k] = Math.min(target.min[k], source.min[k]);
    target.max[k] = Math.max(target.max[k], source.max[k]);
  }
}

/** Complete bounded geometry for the ordinary Site uploader. This historical
 * archive entry still accepts a full grade only, never a bare approach or a root. */
export async function restoreRecordedGradeDisplay(
  journal: WorldJournal,
  kit: SiteInstallation,
  plan: SitePlan,
  signal: AbortSignal,
) {
  const selected = selectSiteGrade(journal);
  if (
    selected.kind !== "Retained" ||
    !journal.read().lastConstraint(selected.selected, literalGradeWitness(kit))
  )
    return;
  const visible = await restoreSiteRoadDisplay(
    journal,
    kit,
    plan,
    selected.selected,
    signal,
    "archive",
  );
  return visible?.kind === "grade" ? visible : undefined;
}

/** Verify either a supported approach or its full appended grade in the same
 * renderer, with no authoring/native grant. Only the outer Player capability
 * selects active-root mode, after checking its own exact session. */
export async function restoreSiteRoadDisplay(
  journal: WorldJournal,
  kit: SiteInstallation,
  plan: SitePlan,
  selected: DurableId,
  signal: AbortSignal,
  mode: Mode,
): Promise<GradeAttachment | undefined> {
  signal.throwIfAborted();
  const { head, view } = journal.snapshot();
  if (
    head.catalog !== gradeReplayCatalog ||
    head.catalog !== kit.metadata.lock ||
    (mode === "archive") !== !!head.parent
  )
    return;
  if (view.lastConstraint(selected, literalGradeWitness(kit))) {
    const visible = await readIndexedGradeView(journal, kit, selected, signal, mode);
    if (!visible?.current()) return;
    const { grade, original, current } = visible;
    const { pavement, soil } = grade.observation;
    return projectSiteRoadDisplay(
      "grade",
      plan,
      original,
      current,
      [
        ...grade.prior.map(({ asset, mesh }) => ({
          owner: asset.owner,
          geometry: mesh.geometry,
          slots: validatePreparedAsset(asset.recipe).construction.slots,
          pose: asset.pose,
          nativeBytes: nativeBytes(mesh.collision),
        })),
        ...grade.stock.map(({ owner, geometry, construction, pose, collision }) => ({
          owner,
          geometry,
          slots: construction.slots,
          pose,
          nativeBytes: nativeBytes(collision),
        })),
      ],
      sheetBytes(pavement) + sheetBytes(soil),
    );
  }
  // Do not downgrade a recorded grade to a bare prefix even if its
  // independently mounted receipts or stock have been lost. If no grade
  // was recorded, the literal reader still requires the exact exclusive pair.
  const prefix = await readIndexedLiteralView(journal, kit, selected, signal);
  if (!prefix?.current()) return;
  const { original, stock, current } = prefix;
  return projectSiteRoadDisplay(
    "prefix",
    plan,
    original.near,
    current,
    stock.map(({ asset, mesh }) => ({
      owner: asset.owner,
      geometry: mesh.geometry,
      slots: validatePreparedAsset(asset.recipe).construction.slots,
      pose: asset.pose,
      nativeBytes: nativeBytes(mesh.collision),
    })),
    sheetBytes(original.sheets.path) + sheetBytes(original.sheets.ground),
  );
}

/** Apply the common output bounds, packing and owner transforms only after
 * the physical readbacks have independently accepted all participants. */
function projectSiteRoadDisplay(
  kind: GradeAttachment["kind"],
  plan: SitePlan,
  original: SiteGeometry,
  current: GradeAttachment["current"],
  members: readonly Member[],
  sourceBytes: number,
): GradeAttachment | undefined {
  const baseBytes = geometryBytes(original.batches);
  if (
    original.nextSurface !== undefined ||
    original.owners.length !== 0 ||
    plan.placed.length !== 0 ||
    original.coverage.size !== plan.size ||
    original.coverage.cellSize !== plan.cellSize ||
    original.coverage.firstRow !== 0 ||
    original.coverage.endRow !== plan.size ||
    baseBytes > siteOutputBytes
  )
    return;

  const occupied = new Map(
    members.map(({ owner, pose }) => [owner as string, { pose, bounds: envelope() }]),
  );
  if (
    occupied.size !== members.length ||
    members.some(({ pose }) => pose.rotation.some((value, i) => value !== (i === 3 ? 1 : 0)))
  )
    return;
  // Charge the original draw, the prepublication visual/native streams and the
  // remapped display scratch. No shared buffers from a restored World are mutated.
  const remaining =
    siteOutputBytes -
    baseBytes -
    sourceBytes -
    members.reduce(
      (bytes, { geometry, nativeBytes }) =>
        bytes +
        geometry.positions.byteLength +
        geometry.normals.byteLength +
        geometry.indices.byteLength +
        nativeBytes,
      0,
    );
  if (remaining <= 0) return;
  const { batches } = roadDraws({ members }, remaining);
  const all = envelope();
  include(all, original.bounds);
  for (const draw of batches) {
    const owner = draw.parts[0]?.owner;
    const row = owner && occupied.get(owner);
    if (!row || draw.parts.some((range) => range.owner !== owner)) return;
    // The stock is owner-local except the literal pair with identity placement.
    // Apply the checked World transform once, rejecting even one rounded corner.
    for (let i = 0; i < draw.positions.length; i += 3)
      for (const k of axes) {
        const at = Number(draw.positions[i + k]) + row.pose.position[k];
        draw.positions[i + k] = at;
        if (!Number.isFinite(at) || draw.positions[i + k] !== at) return;
        row.bounds.min[k] = Math.min(row.bounds.min[k], at);
        row.bounds.max[k] = Math.max(row.bounds.max[k], at);
      }
  }
  const owners = [...occupied].map(([id, { bounds }]) => ({ id, bounds }));
  for (const { bounds } of owners) {
    if (!bounds.min.every(Number.isFinite) || !bounds.max.every(Number.isFinite)) return;
    include(all, bounds);
  }
  if (!current()) return;
  return {
    kind,
    current,
    geometry: {
      ...original,
      batches: [...original.batches, ...batches],
      owners,
      bounds: all,
    } satisfies SiteGeometry,
  };
}
