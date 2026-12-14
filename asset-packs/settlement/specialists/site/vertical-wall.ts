import {
  canonicalAssetRecipe,
  type AssetBounds,
  type BuiltAsset,
  type LocalPose,
  type PreparedAsset,
  type VerticalMountCandidate,
  type VerticalMountMaterializer,
  type VerticalPatch,
} from "@scenurgy/asset-sdk";
import {
  canonicalJson,
  ContractFault,
  freezeData,
  parseDurableId,
  type DurableId,
  type Vec3,
} from "@scenurgy/contracts";
import {
  coverVerticalPatch,
  measureVerticalMount,
  type GenerationUnresolved,
  type NativeFaceTriangle,
} from "@scenurgy/generation";
import { WorldFault, WorldJournal, type AssetBinding, type WorldHead } from "@scenurgy/world";
import { stockExtents, type StockObservation } from "../../builders/site/stock";
import { hasFrontage } from "../../builders/site/frontage";
import { siteRoot } from "../../semantics/site-stock";
import { sitePose } from "../../site/contact";
import { siteContext, siteFrame } from "./catalog";
import { measureSiteVolumePrisms, type SiteFloorClearanceOptions } from "./floor-clearance";
import { restoreSite } from "./history";
import type { SiteInstallation } from "./installation";
import { owner } from "./planning";

type Turn = 0 | 1 | 2 | 3;
const maxFaces = 48;
const maxWallWork = 80_000;
const skin = 0.000001;
const axes = [0, 1, 2] as const;
type Failure = GenerationUnresolved["reason"];
const unresolved = (reason: Failure): GenerationUnresolved => ({ kind: "Unresolved", reason });

export interface SiteWallMountDemand {
  /** Already placed Site owner, not an asset-pack ID or a provisional entity. */
  readonly owner: DurableId;
  /** One actual stable opaque and solid wall member of that owner. */
  readonly part: string;
  /** Candidate seat centre in the original donor-local metres. */
  readonly origin: Vec3;
  /** Cardinal donor-relative orientation, +Z from wall into the space used. */
  readonly turn: Turn;
  /** Exact bounded survey-frame envelope; this read never enlarges it. */
  readonly scope: { readonly frame: DurableId } & AssetBounds;
  /** One to three independently clear, disjoint work prisms in the rear datum frame. */
  readonly keepClear: readonly AssetBounds[];
}

export type SiteWallMountRead =
  | GenerationUnresolved
  | {
      readonly kind: "Witness";
      readonly source: DurableId;
      readonly sourceDigest: string;
      readonly revision: number;
      readonly part: string;
      readonly recipe: string;
      readonly plane: Vec3;
      readonly turn: Turn;
      readonly thickness: number;
      readonly body: AssetBounds;
      readonly keepClear: readonly AssetBounds[];
    };

/** @param v - Native metric point. @param t - Exact cardinal yaw in quarter turns.
 * @returns Rotated point in the receiving axes with no trigonometric drift. */
function yaw([x, y, z]: Vec3, t: Turn): Vec3 {
  switch (t) {
    case 0:
      return [x, y, z];
    case 1:
      return [z, y, -x];
    case 2:
      return [-x, y, -z];
    case 3:
      return [-z, y, x];
  }
}

function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
function finiteBox(b: AssetBounds) {
  return [...b.min, ...b.max].every(Number.isFinite) && axes.every((i) => b.min[i] < b.max[i]);
}
function inBox(outer: AssetBounds, inner: AssetBounds) {
  return axes.every((i) => outer.min[i] <= inner.min[i] && inner.max[i] <= outer.max[i]);
}
function separates(a: AssetBounds, b: AssetBounds) {
  return axes.some((i) => a.max[i] < b.min[i] || b.max[i] < a.min[i]);
}
function transformedBox(b: AssetBounds, f: (p: Vec3) => Vec3): AssetBounds {
  const a = f(b.min),
    c = f(b.max);
  return {
    min: [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.min(a[2], c[2])],
    max: [Math.max(a[0], c[0]), Math.max(a[1], c[1]), Math.max(a[2], c[2])],
  };
}

/** @param observe - Authenticated stock callback for exactly one retained owner.
 * @param part - One solid wall member with both emitted faces.
 * @param turn - Normalised donor-relative yaw. @param anchor - Seat in that basis.
 * @param patch - Full occupied XY projection, conservatively larger than the backing plate.
 * @param options - Caller lifetime and bounded source-face work.
 * @returns A common measured thickness, or absence of wall coverage in either tier. */
function wallThickness(
  observe: (callback: StockObservation, spend: () => void) => boolean,
  part: string,
  turn: Turn,
  anchor: Vec3,
  patch: VerticalPatch,
  options: SiteFloorClearanceOptions,
): number | GenerationUnresolved {
  const tiers = {
    near: new Map<number, NativeFaceTriangle[]>(),
    far: new Map<number, NativeFaceTriangle[]>(),
  };
  const inverse = ((4 - turn) & 3) as Turn;
  let work = 0;
  const workLimit = Math.min(options.maxWork ?? maxWallWork, maxWallWork);
  if (!Number.isSafeInteger(workLimit) || workLimit < 1) return unresolved("BudgetExceeded");
  const debit = () => {
    if ((work++ & 255) === 0) options.signal?.throwIfAborted();
    if (work > workLimit) throw limitHit;
  };
  const limitHit = new Error("Native wall work exhausted");
  const callback: StockObservation = Object.assign(
    (
      name: string,
      corners: readonly Vec3[],
      lod: "near" | "far",
      _material: string,
      approach?: true,
      optical?: { readonly kind: string },
      solid?: boolean,
    ) => {
      if (name !== part || approach || !solid || optical?.kind !== "opaque") return;
      const points = corners.map((p): Vec3 => {
        const [u, v, n] = yaw(p, inverse);
        return [Math.fround(u), Math.fround(v), Math.fround(n)];
      });
      const a = points[0];
      if (!a || a[2] > anchor[2] || anchor[2] - a[2] > 1 || !points.every((p) => p[2] === a[2]))
        return;
      const faces = tiers[lod].get(a[2]) ?? [];
      for (let j = 1; j + 1 < points.length; j++) {
        const b = points[j],
          c = points[j + 1];
        if (!b || !c) continue;
        if (
          Math.min(a[0], b[0], c[0]) >= patch.max[0] ||
          Math.max(a[0], b[0], c[0]) <= patch.min[0] ||
          Math.min(a[1], b[1], c[1]) >= patch.max[1] ||
          Math.max(a[1], b[1], c[1]) <= patch.min[1]
        )
          continue;
        if (faces.length >= maxFaces || (tiers[lod].size >= 8 && !tiers[lod].has(a[2])))
          throw limitHit;
        faces.push([a, b, c]);
      }
      if (faces.length) tiers[lod].set(a[2], faces);
    },
    { slotDetail: "both" as const },
  );
  try {
    if (!observe(callback, debit)) return unresolved("IncompleteContext");
  } catch (error) {
    if (error === limitHit) return unresolved("BudgetExceeded");
    throw error;
  }
  const normal = anchor[2];
  for (const level of [tiers.near, tiers.far]) {
    const covered = coverVerticalPatch(level.get(normal) ?? [], normal, 1, patch);
    if (covered !== "Covered")
      return unresolved(covered === "Budget" ? "BudgetExceeded" : "RejectedAssignment");
  }
  // The same rigid member must also possess a real opposite face. A pane,
  // a painted sheet, or an opaque-but-loose body proxy is not a wall seat.
  for (const [back, near] of tiers.near) {
    if (normal - back < 0.015) continue;
    const far = tiers.far.get(back);
    if (!far) continue;
    const a = coverVerticalPatch(near, back, -1, patch),
      b = coverVerticalPatch(far, back, -1, patch);
    if (a === "Budget" || b === "Budget") return unresolved("BudgetExceeded");
    if (a === "Covered" && b === "Covered") return normal - back;
  }
  return unresolved("RejectedAssignment");
}

/** Reopen the exact previous owner and measure a real vertical wall seat.
 * @param journal - Actual authenticated live or recovered World.
 * @param kit - Its installed native Site and independent recipient catalog.
 * @param demand - Trusted, explicitly selected one-wall proposal, not Director-issued authority.
 * @param candidate - Exact opt-in native plate and its two retained representations.
 * @param options - Bounded clearance work and cancellation.
 * @returns Geometry only. No new edge, occupancy, simulated loads or light is registered. */
export function inspectSiteWallMount(
  journal: WorldJournal,
  kit: SiteInstallation,
  demand: SiteWallMountDemand,
  candidate: VerticalMountCandidate,
  options: SiteFloorClearanceOptions = {},
): Promise<SiteWallMountRead> {
  return inspectWall(journal, kit, demand, candidate, options);
}

interface SeatedReference {
  readonly frame: DurableId;
  readonly reference: BuiltAsset;
  readonly pose: LocalPose;
}

async function inspectWall(
  journal: WorldJournal,
  kit: SiteInstallation,
  demand: SiteWallMountDemand,
  candidate: VerticalMountCandidate,
  options: SiteFloorClearanceOptions,
  seated?: SeatedReference,
): Promise<SiteWallMountRead> {
  options.signal?.throwIfAborted();
  if (!(journal instanceof WorldJournal)) return unresolved("IncompleteContext");
  const { head, view } = journal.snapshot();
  const current = () => journal.head() === head && journal.read() === view;
  if (!demand.keepClear.length || demand.keepClear.length > 3) return unresolved("Unsupported");
  const requested = freezeData(structuredClone(demand));
  const { scope, part, turn, origin } = requested;
  const binding = view.asset(requested.owner);
  const birth = journal.birthBatch(requested.owner);
  const receipt = birth && journal.admittedBatch(birth);
  if (
    kit.metadata.lock !== head.catalog ||
    scope.frame !== siteFrame ||
    !binding ||
    binding.frame !== scope.frame ||
    !receipt ||
    !birth.events.some(
      (e) => e.kind === "Asset.Bind" && canonicalJson(e.binding) === canonicalJson(binding),
    )
  )
    return unresolved("IncompleteContext");
  if (
    !finiteBox(scope) ||
    ![0, 1, 2, 3].includes(turn) ||
    !origin.every((n) => Number.isFinite(n) && Math.abs(n) <= 16) ||
    part.length < 1 ||
    part.length > 128 ||
    requested.keepClear.length < 1 ||
    requested.keepClear.length > 3 ||
    requested.keepClear.some((box) => !finiteBox(box) || box.min[2] <= skin)
  )
    return unresolved("Unsupported");
  const { provider, outputType, packageDigest, catalog, digest } = candidate.recipe;
  const pin = kit.metadata.packPin(provider.split(":")[0] ?? "");
  if (
    !outputType ||
    !pin ||
    pin.digest !== packageDigest ||
    catalog !== head.catalog ||
    !kit.metadata.hasActiveProviderOutput(provider, outputType, siteContext)
  )
    return unresolved("Unsupported");
  const measured = await measureVerticalMount(candidate, options.signal, seated);
  if (!current()) return unresolved("Stale");
  if (measured.kind !== "Witness")
    return unresolved(
      measured.reason === "BudgetExceeded" ? "BudgetExceeded" : "RejectedAssignment",
    );

  if (measured.recipe !== digest) return unresolved("RejectedAssignment");
  try {
    const { plan } = await restoreSite(journal, undefined, kit);
    if (!current()) return unresolved("Stale");
    const native = plan.placed.find((p) => owner(p.id) === binding.owner);
    const row = native && kit.stock.form(native.form);
    const ground = view.byType(siteRoot, undefined, 2);
    if (
      !native ||
      native.joint ||
      native.bay ||
      !row?.verify ||
      row.provider !== binding.recipe.provider ||
      row.type !== binding.recipe.outputType ||
      ground.length !== 1 ||
      !ground[0]
    )
      return unresolved("IncompleteContext");

    const wanted = yaw(origin, ((4 - turn) & 3) as Turn);
    const anchor: Vec3 = [wanted[0], wanted[1], Math.fround(wanted[2])];
    // Cover the full projected body, not only the narrower bearing patch.
    // This first profile cannot overhang a cutout even if its screws could fit.
    const patch: VerticalPatch = {
      min: [anchor[0] + measured.body.min[0], anchor[1] + measured.body.min[1]],
      max: [anchor[0] + measured.body.max[0], anchor[1] + measured.body.max[1]],
    };
    const contact = wallThickness(
      (callback, spend) =>
        stockExtents(
          native,
          plan.cellSize,
          plan.seed,
          spend,
          kit.stock,
          callback,
          false,
          undefined,
          hasFrontage(native, plan) ? undefined : "without-frontage",
        ) !== undefined,
      part,
      turn,
      anchor,
      patch,
      options,
    );
    if (typeof contact !== "number") return contact;

    const placement = sitePose(native, plan.cellSize);
    const worldTurn = ((turn + placement.turn) & 3) as Turn;
    const plane = add([placement.x, native.y, placement.z], yaw(yaw(anchor, turn), placement.turn));
    if (seated && !sameSeatedPose(plane, worldTurn, measured.centre, seated.pose))
      return unresolved("RejectedAssignment");
    const worldPoint = (p: Vec3) => add(plane, yaw(p, worldTurn));
    const body = transformedBox(measured.body, worldPoint);
    const keepClear = requested.keepClear.map((box) => transformedBox(box, worldPoint));
    if (!inBox(scope, body) || keepClear.some((box) => !inBox(scope, box) || !separates(body, box)))
      return unresolved("RejectedAssignment");
    // Only the mated wall plane leaves the body prism. Preserve the complete
    // lateral and vertical request and all independently reserved use volume.
    const front = transformedBox(
      { min: [measured.body.min[0], measured.body.min[1], skin], max: measured.body.max },
      worldPoint,
    );
    const space = measureSiteVolumePrisms(
      plan,
      kit,
      ground[0].id,
      view.occupancy(siteFrame, 100),
      [binding.owner],
      [front, ...keepClear],
      options,
    );
    if (!current()) return unresolved("Stale");
    if (space.kind !== "Witness") return space;
    return freezeData({
      kind: "Witness",
      source: binding.owner,
      sourceDigest: binding.recipe.digest,
      revision: head.revision,
      part,
      recipe: measured.recipe,
      plane,
      turn: worldTurn,
      thickness: contact,
      body,
      keepClear,
    });
  } catch (error) {
    options.signal?.throwIfAborted();
    if (!current()) return unresolved("Stale");
    if (error instanceof WorldFault || error instanceof ContractFault)
      return unresolved(error.code === "BudgetExceeded" ? "BudgetExceeded" : "IncompleteContext");
    throw error;
  }
}

const turns: readonly LocalPose["rotation"][] = [
  [0, 0, 0, 1],
  [0, Math.SQRT1_2, 0, Math.SQRT1_2],
  [0, 1, 0, 0],
  [0, -Math.SQRT1_2, 0, Math.SQRT1_2],
];

/** @param seat - Independently observed positive-facing contact centre in site metres.
 * @param turn - Its exact world quarter-turn. @param datum - Measured model-local rear centre.
 * @param pose - The proposed *asset* pose, not the port pose or a point near the wall.
 * @returns Whether its canonical quaternion and complete origin align without snapping. */
function sameSeatedPose(seat: Vec3, turn: Turn, datum: Vec3, pose: LocalPose): boolean {
  const q = turns[turn];
  const delta = yaw(datum, turn);
  return (
    [4].includes(pose.rotation.length) &&
    [3].includes(pose.position.length) &&
    ([0, 1, 2, 3] as const).every((i) => pose.rotation[i] === q?.[i]) &&
    axes.every((i) => pose.position[i] === seat[i] - delta[i])
  );
}

type Boundary = Pick<
  WorldHead,
  "world" | "timeline" | "catalog" | "revision" | "writerEpoch" | "commandCursor"
>;

/** Optional detached placement probe over one existing wall and one unowned receiver.
 * Copies of these plain inputs never confer a lease, relation or publication permission. */
export interface SiteWallSeatDemand {
  readonly version: 1;
  readonly before: Boundary;
  /** Identifies which original retained recipe owns the selected wall part. */
  readonly sourceRecipe: string;
  readonly wall: SiteWallMountDemand;
  readonly proposed: AssetBinding;
}

export type SiteWallSeatRead =
  | GenerationUnresolved
  | {
      readonly kind: "Witness";
      readonly version: 1;
      readonly before: Boundary;
      readonly contact: Extract<SiteWallMountRead, { kind: "Witness" }>;
      /** Asset identity and pose are still provisional; no extra World owner exists. */
      readonly proposed: AssetBinding;
      /** Exact reference buffers for isolated attributed optical testing, not world-wide coverage. */
      readonly prepared: PreparedAsset;
      readonly reference: BuiltAsset;
    };

/** @param journal - Actual live/ordinary recovered World. @param kit - Its exact catalog.
 * @param demand - Explicit wall, provisional owner, unmodified pose and original read frontier.
 * @param materializer - Trusted linked native operation, never selected by a receipt function.
 * @param options - Same bounded source/access work as the native wall read.
 * @returns Read-only composed geometry under the exact source/current view. No writer or lease. */
export async function inspectSeatedSiteWall(
  journal: WorldJournal,
  kit: SiteInstallation,
  demand: SiteWallSeatDemand,
  materializer: VerticalMountMaterializer,
  options: SiteFloorClearanceOptions = {},
): Promise<SiteWallSeatRead> {
  options.signal?.throwIfAborted();
  if (!(journal instanceof WorldJournal)) return unresolved("IncompleteContext");
  const { head, view } = journal.snapshot();
  let captured: SiteWallSeatDemand;
  try {
    canonicalAssetRecipe(demand);
    captured = freezeData(structuredClone(demand));
    parseDurableId(captured.proposed.owner, "/mount/recipient");
  } catch (error) {
    if (error instanceof ContractFault) return unresolved("Unsupported");
    throw error;
  }
  const { before, wall, proposed } = captured;
  if (
    ![1].includes(captured.version) ||
    before.world !== head.world ||
    before.timeline !== head.timeline ||
    before.catalog !== head.catalog ||
    before.revision !== head.revision ||
    before.writerEpoch !== head.writerEpoch ||
    before.commandCursor !== head.commandCursor
  )
    return unresolved("Stale");
  const pin = kit.metadata.packPin(materializer.pin.namespace);
  if (
    head.catalog !== kit.metadata.lock ||
    !pin ||
    canonicalJson(pin) !== canonicalJson(materializer.pin) ||
    view.entity(wall.owner)?.status !== "live" ||
    view.asset(wall.owner)?.recipe.digest !== captured.sourceRecipe ||
    ![1].includes(proposed.schemaVersion) ||
    view.entity(proposed.owner) ||
    view.asset(proposed.owner) ||
    proposed.frame !== wall.scope.frame ||
    proposed.recipe.catalog !== head.catalog ||
    proposed.recipe.provider !== materializer.provider ||
    proposed.recipe.outputType !== materializer.output ||
    proposed.recipe.packageDigest !== pin.digest
  )
    return unresolved("IncompleteContext");
  const current = () => journal.head() === head && journal.read() === view;
  const rebuilt = await materializer.reopen(proposed.recipe, options.signal);
  options.signal?.throwIfAborted();
  if (!current()) return unresolved("Stale");
  if (!rebuilt || canonicalAssetRecipe(rebuilt.recipe) !== canonicalAssetRecipe(proposed.recipe))
    return unresolved("RejectedAssignment");
  const contact = await inspectWall(journal, kit, wall, rebuilt, options, {
    frame: proposed.frame,
    reference: rebuilt.reference,
    pose: proposed.pose,
  });
  if (!current()) return unresolved("Stale");
  if (contact.kind !== "Witness") return contact;
  return {
    kind: "Witness",
    version: 1,
    before,
    contact,
    proposed,
    prepared: rebuilt.recipe,
    reference: rebuilt.reference,
  };
}
