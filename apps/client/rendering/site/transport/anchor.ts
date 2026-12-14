import type { Scene } from "@babylonjs/core/scene";
import { freezeData } from "@scenurgy/contracts";
import type {
  Cell,
  SiteBatch,
  SiteGeometry,
  SitePlan,
  SiteRequest,
} from "@scenurgy/settlement-pack";
import { planSiteFrontier, type SiteFrontier } from "@scenurgy/settlement-pack/frontier";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";
import type { WorldJournal } from "@scenurgy/world";
import { frontierPacketBytes, geometryBytes, siteOutputBytes } from "../../../compute/site/packet";
import { frontierBasis } from "../frontier-basis";
import { sameSurvey, type SiteSurfaces } from "../physical-surfaces";
import type { SolidRayDomain } from "../../../physics/physical-ray";
import { roadDraws, roadDrawsCurrent } from "./draws";
import { challengeRoadPage } from "./challenge";
import { roadPageBytes } from "./page-stock";
import { prepareRoadPage, roadPageCurrent } from "./runtime";
import {
  matchesRoadSurvey,
  roadDisplayWitness,
  roadGroupCurrent,
  type RecoveredRoadGroup,
} from "./source";

interface Survey {
  readonly request: SiteRequest;
  readonly plan: SitePlan;
}

/** A specific field plus one nomination within it. Neither copying this
 * descriptor nor reading the stable bookmark witness transfers ownership. */
export interface SignedRoadAnchor {
  /** Explicit dual-native staging. No ordinary cook pays for a candidate bank. */
  readonly paired?: true;
  readonly field: SiteFrontier;
  readonly cell: Cell;
  readonly witness: {
    readonly survey: string;
    readonly choice: string;
    readonly revision: number;
    readonly commandCursor: number;
  };
}

const bindings = new WeakMap<
  SignedRoadAnchor,
  {
    journal: WorldJournal;
    kit: SiteInstallation;
    group: RecoveredRoadGroup;
    request: SiteRequest;
  }
>();

/** @param journal - Current, integrity-checked host. @param kit - Its exact
 * installation. @param group - A live recovered publication. @param survey -
 * The actual restoreSite result, never a copied request from the worker.
 * @param options - Optional two-bank preparation. Both copies must fit.
 * @returns The verified signed field and one exact cell, not a residency grant. */
export function anchorRoadGroup(
  journal: WorldJournal,
  kit: SiteInstallation,
  group: RecoveredRoadGroup,
  { request, plan }: Survey,
  options: { readonly paired?: true } = {},
): SignedRoadAnchor {
  if (!roadGroupCurrent(group, journal, kit)) throw Error("Expired road group");
  const { source, choice, revision, commandCursor } = group;
  const manifest = journal.read().asset(source.owner)?.recipe.construction;
  if (
    !manifest ||
    typeof manifest !== "object" ||
    !("plan" in manifest) ||
    !("request" in manifest) ||
    manifest.plan !== plan ||
    manifest.request !== request
  )
    throw Error("Foreign road survey");
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  if (field.kind !== "Planned") throw Error("Unverified road field");
  const { origin, shift } = frontierBasis(plan, source.cell);
  if (
    origin[0] !== source.origin[0] ||
    origin[1] !== source.origin[1] ||
    shift[0] !== 0 ||
    shift[1] !== 0 ||
    source.pitch !== plan.cellSize
  )
    throw Error("Unregistered road basis");
  // Never capture the whole renderer or a raw worker response with the grant.
  const anchor = freezeData({
    ...(options.paired && { paired: options.paired }),
    field,
    cell: source.cell,
    witness: { survey: source.survey, choice, revision, commandCursor },
  });
  bindings.set(anchor, { journal, kit, group, request });
  return anchor;
}

/** @param anchor - Original nomination. @param field - The host's exact
 * verified signed projection. @returns True only in the issuing epoch. */
export function roadAnchorCurrent(anchor: SignedRoadAnchor, field: SiteFrontier) {
  const pin = bindings.get(anchor);
  return !!pin && anchor.field === field && roadGroupCurrent(pin.group, pin.journal, pin.kit);
}

/** @param anchor - Private paired nomination. @param journal - Live reader.
 * @param kit - Serving installation. @param survey - Actual retained objects.
 * @returns Trusted visual digests only on this exact issuing host. Even an
 * identical cold clone must recover a new group and nomination of its own. */
export function anchoredDisplay(
  anchor: SignedRoadAnchor,
  journal: WorldJournal,
  kit: SiteInstallation,
  survey: Survey,
) {
  const pin = bindings.get(anchor);
  if (!pin || !anchor.paired || pin.request !== survey.request || anchor.field.plan !== survey.plan)
    return;
  return roadDisplayWitness(pin.group, journal, kit);
}

/** @param geometry - The original worker output. @param requested - Optional
 * tighter allowance from the host. @returns Remaining page reservation after
 * the terrain envelope and the same UTF-16 fingerprint as ordinary signed
 * pages. The original survey uses its own budget, not this 3 MiB cell cap. */
export function roadContactLimit(geometry: SiteGeometry | undefined, requested?: number) {
  if (requested !== undefined && (!Number.isSafeInteger(requested) || requested < 0))
    throw Error("Invalid signed road allowance");
  const remaining =
    3 * 1024 * 1024 - frontierPacketBytes(geometry) - (geometry ? 64 : "retained".length) * 2;
  if (remaining < 0) throw Error("No signed road capacity");
  return Math.min(requested ?? remaining, remaining);
}

/** @param geometry - Retained survey. @param requested - Optional tighter ceiling.
 * @returns A dual preparation must leave the original plus BOTH contact
 * sets inside a single existing response budget, not charge it per window. */
export function retainedContactLimit(geometry: SiteGeometry, requested?: number) {
  if (requested !== undefined && (!Number.isSafeInteger(requested) || requested < 0))
    throw Error("Invalid retained allowance");
  const free = siteOutputBytes - geometryBytes(geometry.batches) - 64 * 2;
  if (free < 0) throw Error("No retained road capacity");
  return Math.min(requested ?? free, free);
}

// Accounting only. Keep the source/render split with the measured SDK
// batch array, never with an owner string supplied by a consumer.
const costs = new WeakMap<
  readonly SiteBatch[],
  { readonly reference: number; readonly headers: number }
>();
/** @param rows - Measured batches from the exact paired cook.
 * @returns Non-native charges in addition to the visible SDK draw itself.
 * The remaining measured lease bytes are the two native input copies. */
export function roadStockCosts(rows: readonly SiteBatch[]) {
  return costs.get(rows);
}

/** @param anchor - Exact host nomination. @param scene - Existing right-handed
 * unbound shape destination. @param field - Independently verified frame.
 * @param cell - Signed address, absent for retained survey. @param geometry -
 * Fresh worker draw. @param measured - Corresponding physical receipt.
 * @param signal - Block lifetime. @param remaining - Tight residual after land.
 * @param pause - Optional cooperative work. @param twins - Local pair key.
 * @returns Separate owner records
 * and draw aliases for ONE cell. A base check returns no extra occupants.
 * Nothing here authorizes mounting bodies or infers free space. */
export async function stageRoadMembers(
  anchor: SignedRoadAnchor,
  scene: Scene,
  field: SiteFrontier,
  cell: Cell | undefined,
  geometry: SiteGeometry,
  measured: SiteSurfaces,
  signal: AbortSignal,
  remaining: number,
  pause?: () => Promise<void>,
  twins?: object,
) {
  if (!!anchor.paired !== !!twins) throw Error("Missing pair key");
  const pin = bindings.get(anchor);
  if (!pin || !roadAnchorCurrent(anchor, field)) throw Error("Expired signed road");
  if (cell && (cell[0] !== anchor.cell[0] || cell[1] !== anchor.cell[1])) return;
  const { group, journal, kit } = pin;
  const earth = measured.contacts.find((p) => p.owner === null);
  if (
    !earth ||
    (!cell && !sameSurvey(measured, field.plan, geometry)) ||
    !(await matchesRoadSurvey(group, journal, kit, cell, geometry, earth))
  )
    throw Error("Unverified signed road ground");
  signal.throwIfAborted();
  if (!cell) return;
  // Reserve the complete v1 metadata ceiling per owner plus a separate
  // parked draw hash. Never borrow the raster/collision allowance twice.
  const header = 4096 * group.stock.length + 64 * 2;
  if (remaining < header) throw Error("Insufficient road metadata budget");
  const result = await prepareRoadPage(scene, journal, kit, group, signal, {
    maxBytes: Math.min(roadPageBytes, remaining - header),
    ...(twins && { twins }),
    ...(pause && { pause }),
  });
  if (result.kind !== "Ready") throw Error("Unverified road page: " + result.reason);
  const { page } = result;
  try {
    signal.throwIfAborted();
    const current = () => roadPageCurrent(page, scene, journal, kit, group);
    if (!current()) throw Error("Revoked road page");
    const raw = page.visualBytes + page.contactBytes + header;
    const display = roadDraws(page, remaining - raw);
    if (twins)
      costs.set(display.batches, Object.freeze({ reference: page.visualBytes, headers: header }));
    return Object.freeze({
      bytes: raw + display.bytes,
      batches: display.batches,
      current,
      matches: () => current() && roadDrawsCurrent(page, display.batches),
      challenge: (owners: SolidRayDomain["owners"], origin: Cell) =>
        challengeRoadPage(scene, owners, page, origin),
      solids: Object.freeze(
        page.members.map(({ owner, shape }) => Object.freeze({ owner, shape })),
      ),
      dispose: () => {
        page.dispose();
      },
    });
  } catch (error) {
    page.dispose();
    throw error;
  }
}
