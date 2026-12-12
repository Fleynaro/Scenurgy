import type { Scene } from "@babylonjs/core/scene";
import { validatePreparedAsset } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  ContractFault,
  freezeData,
  type DurableId,
  type Vec3,
} from "@scenurgy/contracts";
import { sealMeshLayer, sealNumericMeshBuffer } from "@scenurgy/generation";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import { buildSiteGeometry, siteRoot } from "@scenurgy/settlement-pack";
import { restoreSite, type SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import {
  restoreLiteralElevation,
  restoreRecordedLiteralElevation,
  type LiteralLiftPorts,
} from "@scenurgy/settlement-pack/transport/literal-elevation";
import {
  roadStockDigest,
  type RoadStockMember,
} from "@scenurgy/settlement-pack/transport/road-stock";
import { WorldFault, type AssetBinding, type WorldJournal } from "@scenurgy/world";
import { installedSiteReader } from "../../../composition/site-installation";
import { gradeReplayCatalog } from "../../../composition/site/grade-replay.edition";
import type {
  StaticContactGrant,
  StaticContactPayload,
  StaticContactPin,
} from "../../../physics/static-contacts";
import { activateStaticContacts, retainedStaticContactPin } from "../../../physics/static-contacts";
import { staticContactLimits } from "../../../physics/static-contacts/source";
import { readSiteSurfaces } from "../physical-surfaces";
import { splitRoadSheets, type Sheet } from "./streams";

/** Complete static-course handoff to the existing Havok lease. No motion rights or World mutation. */
export interface LiteralGradeContacts {
  readonly grant: StaticContactGrant;
  readonly candidates: readonly StaticContactPayload[];
  readonly witness: string;
  readonly source: DurableId;
  readonly wedge: DurableId;
  readonly path: readonly DurableId[];
  current(): boolean;
}

// Host-local handoffs are never wire grants. A copied handle can neither widen
// coverage nor replace one candidate/pin before the generic native boundary.
const issued = new WeakSet<LiteralGradeContacts>();

/** Numeric mesh identity is shared by persisted collider recipes and native admission. */
async function contactPin(contact: RouteMesh) {
  for (const data of [contact.positions, contact.indices]) {
    if (data.length > staticContactLimits.elementsPerBuffer)
      throw new ContractFault(
        "BudgetExceeded",
        "/physics/literal-grade/mesh",
        "Retained mesh exceeds the local contact budget",
      );
    if (!data.length || !(data.buffer instanceof ArrayBuffer))
      throw new ContractFault(
        "InvalidAsset",
        "/physics/literal-grade/mesh",
        "Missing detached retained contact",
      );
  }
  const [positions, indices] = await Promise.all([
    sealNumericMeshBuffer(contact.positions),
    sealNumericMeshBuffer(contact.indices),
  ]);
  return canonicalHash({ positions, indices });
}

/** Both old road/ground materializations must come from the renewed original Site. */
function originalSheets(pavement: Sheet, soil: Sheet) {
  return Promise.all([
    contactPin(pavement.geometry),
    contactPin(pavement.collision),
    contactPin(soil.geometry),
    contactPin(soil.collision),
  ]);
}

function isIdentityRotation(rotation: readonly number[]) {
  return rotation[0] === 0 && rotation[1] === 0 && rotation[2] === 0 && rotation[3] === 1;
}
function identityPose(pose: { readonly position: Vec3; readonly rotation: readonly number[] }) {
  return isIdentityRotation(pose.rotation) && pose.position.every((n) => n === 0);
}

/** Apply the independently checked World pose exactly once. No remote origin, scale change,
 * collision-to-visual fallback, or implicit rounding. Local graded-road stock is dyadic. */
function frameCollision(mesh: RouteMesh, placement: Vec3): RouteMesh | undefined {
  const positions = new Float32Array(mesh.positions.length);
  for (let i = 0; i < positions.length; i++) {
    const before = mesh.positions[i];
    const delta = placement[i % 3];
    if (before === undefined || delta === undefined) return;
    const at = before + delta;
    positions[i] = at;
    if (positions[i] !== at) return;
  }
  return { positions, indices: mesh.indices.slice() };
}

type NativeRow = { readonly pin: StaticContactPin; readonly candidate: StaticContactPayload };

/** Road stock can retain a nonzero instance pose and attributed subparts. Verify its full
 * two-stream World rider and the exact rigid collider before the trusted translation.
 * The generic identity-pose pin reader never gains an exception. */
async function projectedStock(
  binding: AssetBinding,
  member: RoadStockMember,
  choice: string,
): Promise<NativeRow | undefined> {
  if (
    binding.owner !== member.owner ||
    binding.frame !== member.frame ||
    binding.recipe.provider !== member.provider ||
    binding.recipe.outputType !== member.outputType ||
    canonicalJson(binding.pose) !== canonicalJson(member.pose) ||
    canonicalJson(binding.recipe.construction) !== canonicalJson(member.construction) ||
    !isIdentityRotation(binding.pose.rotation) ||
    member.construction.roadStock.choice !== choice
  )
    return;
  const c = validatePreparedAsset(binding.recipe).construction;
  const shape = c.colliders[0];
  const part = c.parts.find(({ id }) => id === shape?.part);
  if (
    c.body.kind !== "static" ||
    c.colliders.length !== 1 ||
    shape?.response !== "solid" ||
    shape.shape.kind !== "mesh" ||
    !part ||
    part.parent !== undefined ||
    !identityPose(part.pose) ||
    !identityPose(shape.pose)
  )
    return;
  const sealed = await sealMeshLayer({ geometry: member.geometry, collision: member.collision });
  if (
    (await canonicalHash(sealed.collision)) !== shape.shape.digest ||
    (await roadStockDigest(choice, member, member.construction, sealed)) !==
      member.construction.roadStock.partDigest
  )
    return;
  const collision = frameCollision(member.collision, binding.pose.position);
  if (!collision) return;
  const { owner, frame } = binding;
  return {
    pin: { owner, frame, digest: await contactPin(collision) },
    candidate: { owner, frame, collision },
  };
}

/**
 * Renew the exact retained World append and its native original Site before issuing a complete
 * static-contact set. Only this finite, exclusive edition is admitted. Partial near pages
 * or missing owners cannot become free space. The consumer still rehashes every supplied
 * detached collision buffer before touching a live Havok scene.
 */
export function readLiteralGradeContacts(
  journal: WorldJournal,
  kit: SiteInstallation,
  wedge: DurableId,
  ports: LiteralLiftPorts,
  signal: AbortSignal,
) {
  return contactsForGrade(journal, kit, wedge, signal, () =>
    restoreLiteralElevation(journal, kit, wedge, ports, signal),
  );
}

/** Exact cold v2 activation input, reusing the same complete native handoff. */
export async function readRecordedGradeContacts(
  journal: WorldJournal,
  wedge: DurableId,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const { head, view } = journal.snapshot();
  if (head.catalog !== gradeReplayCatalog) return;
  const kit = await installedSiteReader(head.catalog);
  if (!kit || journal.head() !== head || journal.read() !== view) return;
  return contactsForGrade(journal, kit, wedge, signal, () =>
    restoreRecordedLiteralElevation(journal, kit, wedge, signal),
  );
}

async function contactsForGrade(
  journal: WorldJournal,
  kit: SiteInstallation,
  wedge: DurableId,
  signal: AbortSignal,
  recover: () => ReturnType<typeof restoreLiteralElevation>,
): Promise<LiteralGradeContacts | undefined> {
  signal.throwIfAborted();
  try {
    const { head, view } = journal.snapshot();
    const current = () => !signal.aborted && journal.head() === head && journal.read() === view;
    const [ground, extra] = view.byType(siteRoot, undefined, 2);
    const original = ground && view.asset(ground.id);
    if (!ground || extra || !original || ground.status !== "live") return;
    const { owner: source, frame } = original;
    const restored = await recover();
    if (!restored || !current()) return;
    const { pavement, soil } = restored.observation;
    if (
      pavement.id !== source ||
      soil.id !== source ||
      pavement.frame !== frame ||
      soil.frame !== frame
    )
      return;
    const observed = await originalSheets(pavement, soil);
    const occupancy = view.occupancy(frame, staticContactLimits.bodies);
    if (
      occupancy.reservations.length ||
      occupancy.assets.length !== 1 + restored.prior.length + restored.stock.length
    )
      return;
    const pending = new Map(occupancy.assets.map((row) => [row.owner, row]));
    if (!pending.delete(source)) return;

    // Unlike the separately projected road bodies, ordinary Site land is a plan-bound native
    // survey, not a one-mesh SDK collider recipe. Recreate it from the verified retained plan.
    // Charge the complete near geometry and refuse a continuation marker before extracting it.
    const { plan } = await restoreSite(journal, undefined, kit);
    if (!current() || plan.placed.length) return;
    const near = buildSiteGeometry(
      plan,
      "near",
      0,
      plan.size,
      { firstSurface: 0, maxBytes: staticContactLimits.totalBytes },
      kit.stock,
    );
    if (near.nextSurface !== undefined || near.owners.length) return;
    const terrain = await readSiteSurfaces(
      near,
      plan,
      signal,
      undefined,
      staticContactLimits.totalBytes,
    );
    const [groundBody, other] = terrain?.contacts ?? [];
    if (!groundBody || other || groundBody.owner !== null || !current()) return;
    const sheets = splitRoadSheets(near, groundBody);
    if (
      !sheets ||
      canonicalJson(await originalSheets(sheets.path, sheets.ground)) !== canonicalJson(observed)
    )
      return;
    const collision = { positions: groundBody.positions, indices: groundBody.indices };
    const rows: NativeRow[] = [
      {
        pin: { frame, owner: source, digest: await contactPin(collision) },
        candidate: { frame, owner: source, collision },
      },
    ];
    for (const { asset, mesh } of restored.prior) {
      const binding = pending.get(asset.owner);
      if (!binding || canonicalJson(binding) !== canonicalJson(asset)) return;
      const pin = retainedStaticContactPin(binding);
      if ((await contactPin(mesh.collision)) !== pin.digest) return;
      rows.push({ pin, candidate: { owner: asset.owner, frame, collision: mesh.collision } });
      pending.delete(asset.owner);
    }
    for (const member of restored.stock) {
      const binding = pending.get(member.owner);
      const row = binding && (await projectedStock(binding, member, restored.choice));
      if (!row) return;
      rows.push(row);
      pending.delete(member.owner);
    }
    if (pending.size || !current()) return;
    const { path } = restored;
    const pins = rows.map(({ pin }) => Object.freeze(pin));
    const radius = Math.min(64, (plan.size * plan.cellSize) / 2);
    const covered = { min: [-radius, -64, -radius] as const, max: [radius, 64, radius] as const };
    const witness = await canonicalHash({ frame, covered, pins, path, choice: restored.choice });
    signal.throwIfAborted();
    if (!current()) return;
    const issuedRead: LiteralGradeContacts = Object.freeze({
      grant: freezeData({ frame, epoch: head.writerEpoch, tick: 0, covered, pins }),
      candidates: Object.freeze(
        rows.map(({ candidate }) =>
          Object.freeze({ ...candidate, collision: Object.freeze(candidate.collision) }),
        ),
      ),
      witness,
      source,
      wedge,
      path: Object.freeze([...path]),
      current,
    });
    issued.add(issuedRead);
    return issuedRead;
  } catch (error) {
    signal.throwIfAborted();
    if (
      error instanceof ContractFault ||
      error instanceof WorldFault ||
      error instanceof RangeError
    )
      return;
    throw error;
  }
}

/** Install the authentic handoff into a caller-owned empty Havok scene. The shared
 * lease cooks, revokes and disposes the native bodies; this link adds no simulation,
 * controller or alternate shape path. Retire dependent queries before disposal. */
export async function activateLiteralGradeContacts(
  scene: Scene,
  read: LiteralGradeContacts,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  if (!issued.has(read) || !read.current()) return;
  const { grant, candidates } = read;
  let tick = grant.tick;
  const lease = await activateStaticContacts(
    scene,
    grant,
    candidates,
    () => (read.current() ? { frame: grant.frame, epoch: grant.epoch, tick } : undefined),
    { signal },
  );
  if (lease.kind !== "Activated") return;
  return Object.freeze({
    current: () => lease.current(),
    dispose() {
      lease.dispose();
    },
    advance() {
      tick++;
    },
  });
}
