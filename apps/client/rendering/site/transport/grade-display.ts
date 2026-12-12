import {
  validatePreparedAsset,
  type GeometryBatch,
  type LocalPose,
  type SurfaceSlot,
} from "@scenurgy/asset-sdk";
import type { DurableId } from "@scenurgy/contracts";
import type { SiteBounds, SiteGeometry, SitePlan } from "@scenurgy/settlement-pack";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";
import { literalTransitionType } from "@scenurgy/settlement-pack/transport/literal-world";
import { readIndexedGradeView } from "../../../composition/transport/grade-replay";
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

/** Complete bounded geometry for the ordinary Site uploader. This is a retained
 * optical lease only: admission and native collision live at separate boundaries.
 * Reuse the complete original page the installed resolver just checked. A
 * display/worker strip boundary cannot change that physical source identity. */
export async function restoreRecordedGradeDisplay(
  journal: WorldJournal,
  kit: SiteInstallation,
  plan: SitePlan,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const { head, view } = journal.snapshot();
  if (head.catalog !== gradeReplayCatalog || head.catalog !== kit.metadata.lock) return;
  const [entry, extra] = view.byType(literalTransitionType, undefined, 2);
  if (!entry || extra || entry.status !== "live") return;
  const visible = await readIndexedGradeView(journal, kit, entry.id, signal);
  if (!visible?.current()) return;
  const { grade, original, current } = visible;
  const { pavement, soil } = grade.observation;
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

  const members: Member[] = [
    ...grade.prior.map(({ asset, mesh }) => ({
      owner: asset.owner,
      geometry: mesh.geometry,
      slots: validatePreparedAsset(asset.recipe).construction.slots,
      pose: asset.pose,
    })),
    ...grade.stock.map(({ owner, geometry, construction, pose }) => ({
      owner,
      geometry,
      slots: construction.slots,
      pose,
    })),
  ];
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
    sheetBytes(pavement) -
    sheetBytes(soil) -
    members.reduce(
      (bytes, { geometry }) =>
        bytes +
        geometry.positions.byteLength +
        geometry.normals.byteLength +
        geometry.indices.byteLength,
      0,
    ) -
    grade.prior.reduce(
      (bytes, { mesh }) =>
        bytes + mesh.collision.positions.byteLength + mesh.collision.indices.byteLength,
      0,
    ) -
    grade.stock.reduce(
      (bytes, { collision }) =>
        bytes + collision.positions.byteLength + collision.indices.byteLength,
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
    current,
    geometry: {
      ...original,
      batches: [...original.batches, ...batches],
      owners,
      bounds: all,
    } satisfies SiteGeometry,
  };
}
