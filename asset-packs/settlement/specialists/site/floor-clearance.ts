import { freezeData, type DurableId, type Vec3 } from "@scenurgy/contracts";
import type { OpticalSurface } from "@scenurgy/asset-sdk";
import type { AssetBinding, PlanarReservation } from "@scenurgy/world";
import { triangleTouchesBox, type ClearanceBox } from "@scenurgy/spatial-solver";
import type { PlacedFloorUse, PlacedFloorVolume, sealPlacedFloorUse } from "@scenurgy/generation";
import { hasFrontage } from "../../builders/site/frontage";
import { land, surfaceFeatures } from "../../builders/site/landscape";
import { siteSurfaceBehavior } from "../../builders/site";
import { stockExtents } from "../../builders/site/stock";
import { Stock, type SiteDetail, type SitePoint } from "../../builders/site/stream";
import { sitePose } from "../../site/contact";
import type { SitePlan } from "../../site/model";
import type { SiteFloorDemand } from "./floor-support";
import { proveSiteFloor } from "./floor-support";
import type { CheckedSite } from "./history";
import type { SiteInstallation } from "./installation";
import { owner } from "./planning";

/** A full floor-relative prism, not a centre point, sampled ray, path or access grant. */
export type SiteFloorClearance = PlacedFloorVolume;

/** Independently granted volumes for an existing floor and provisional recipient. */
export interface SiteFloorClearanceDemand extends SiteFloorDemand {
  /** At most four volumes, all within the same authorized bearing scope.
   * A use/standing aisle can be required separately from a body envelope. */
  readonly clearances: readonly SiteFloorClearance[];
}

/** Observed geometry only: it does not approve an external relationship or write. */
export type SiteFloorClearanceRead =
  | {
      readonly kind: "Witness";
      /** Exact physical source measured, without conferring a lease. */
      readonly source: SiteFloorDemand["source"];
      /** Exact operation scoped by this read, not a new binding grant. */
      readonly recipient: DurableId;
      /** Survey-frame floor surface height, in metres. */
      readonly height: number;
      readonly clearances: readonly SiteFloorClearance[];
    }
  | {
      readonly kind: "Unresolved";
      readonly reason:
        | "Unsupported"
        | "RejectedAssignment"
        | "IncompleteContext"
        | "BudgetExceeded"
        | "Stale";
      /** Present only for a real obstructing native triangle. */
      readonly obstruction?: {
        readonly owner: DurableId;
        readonly detail: SiteDetail;
        readonly part: string;
        readonly index: number;
      };
    };

/** Trusted source role plus a selected receiver's small body/use footprint. */
export type SiteFloorUseDemand = SiteFloorDemand & PlacedFloorUse;

/** The same ordinary support query under one independently measured clearance. */
export type SiteFloorUseRead =
  | ReturnType<typeof sealPlacedFloorUse>
  | Extract<SiteFloorClearanceRead, { kind: "Unresolved" }>;

/** Lifetime and maximum total source polygons plus triangle/volume incidences. */
export interface SiteFloorClearanceOptions {
  readonly signal?: AbortSignal;
  readonly maxWork?: number;
}

interface Occupancy {
  readonly assets: readonly AssetBinding[];
  readonly reservations: readonly PlanarReservation[];
}

type Obstruction = NonNullable<
  Extract<SiteFloorClearanceRead, { kind: "Unresolved" }>["obstruction"]
>;

const maxClearanceWork = 240_000;
const floorSkin = 0.000001;
class ClearanceBudget extends Error {}

/** @param reason - Why this finite measurement could not prove a clear volume.
 * @returns A classified result, never implied clearance from absent records. */
function fail(
  reason: Extract<SiteFloorClearanceRead, { kind: "Unresolved" }>["reason"],
): Extract<SiteFloorClearanceRead, { kind: "Unresolved" }> {
  return { kind: "Unresolved", reason };
}

/**
 * @param box - Survey-aligned clearance being checked.
 * @param pose - Exact native quarter-turn frame and elevation.
 * @returns Same box in the builder's local axes. Only transform the handful of
 * queried boxes, not the thousands of native vertices examined by each one.
 */
function localBox(box: ClearanceBox, pose: ReturnType<typeof sitePose> & { readonly y: number }) {
  /** @param p - One complete survey corner. @returns Its matching local point. */
  function corner([x, y, z]: Vec3): Vec3 {
    const u = x - pose.x,
      v = z - pose.z,
      h = y - pose.y;
    switch (pose.turn) {
      case 0:
        return [u, h, v];
      case 1:
        return [-v, h, u];
      case 2:
        return [-u, h, -v];
      case 3:
        return [v, h, -u];
    }
  }
  const a = corner(box.min),
    b = corner(box.max);
  return {
    min: [Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2])],
    max: [Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2])],
  } satisfies ClearanceBox;
}

/** @param a - Complete emitted extent, never a recipe promise.
 * @param b - Clear region. @returns Whether a separate body's closed interior
 * could enclose the whole probe even though none of its emitted faces cross it. */
function canEnclose(a: ClearanceBox, b: ClearanceBox) {
  return ([0, 1, 2] as const).every((i) => a.min[i] <= b.min[i] && b.max[i] <= a.max[i]);
}

/**
 * Revisit the actual settled near/far surface streams, not occupier type names,
 * width parameters or scene defaults. Only a separately verified Site projection
 * and its complete immutable occupancy may call this. Nothing is persisted.
 * @param checked - Exact verified original plans, relationships and bindings.
 * @param installation - Trusted edition used to reconstruct the geometry.
 * @param ground - Ordinary retained survey surface owner, not a role to ignore.
 * @param occupancy - Complete exact World frame inventory already used by readback.
 * @param demand - Trusted consumer and exact floor scope including clearances.
 * @param options - Work and lifetime supplied by the caller, never by a recipe.
 * @returns Positive swept-box surface evidence or a classified refusal. This
 * proves finite clear volumes above the real plate; it does not prove connectivity
 * from an entrance or enclosed analytic occupancy of an unobserved representation.
 */
export function measureSiteClearance(
  checked: CheckedSite,
  installation: SiteInstallation,
  ground: DurableId,
  occupancy: Occupancy,
  demand: SiteFloorClearanceDemand,
  options: SiteFloorClearanceOptions,
): SiteFloorClearanceRead {
  return accountClearance(options, (spend) => {
    if (demand.recipient === demand.source.owner) return fail("RejectedAssignment");
    if (!demand.clearances.length || demand.clearances.length > 4) return fail("Unsupported");
    const support = proveSiteFloor(checked, installation, demand, options.signal, spend);
    if (support.kind !== "Witness") return support;
    const { floor, headroom } = support;
    const boxes: ClearanceBox[] = [];
    for (const { min, max, height } of demand.clearances) {
      const top = floor.height + height;
      if (
        ![...min, ...max, height, top].every(Number.isFinite) ||
        height <= floorSkin ||
        height > headroom ||
        top > demand.scope.max[1] ||
        floor.min[0] > min[0] ||
        floor.min[1] > min[1] ||
        min[0] >= max[0] ||
        min[1] >= max[1] ||
        max[0] > floor.max[0] ||
        max[1] > floor.max[1]
      )
        return fail("RejectedAssignment");
      // Only the contacted floor itself leaves the probe. Physical tolerances
      // and spare lateral room are the caller's responsibility, not decoration.
      boxes.push({
        min: [min[0], floor.height + floorSkin, min[1]],
        max: [max[0], top, max[1]],
      });
    }

    const space = observePrisms(
      checked.plan,
      installation,
      ground,
      occupancy,
      [demand.source.owner],
      boxes,
      spend,
    );
    if (space.kind !== "Witness") return space;
    return freezeData({
      kind: "Witness",
      source: demand.source,
      recipient: demand.recipient,
      height: floor.height,
      clearances: demand.clearances,
    } as const);
  });
}

type ClearanceRefusal = Extract<SiteFloorClearanceRead, { kind: "Unresolved" }>;

function accountClearance<T>(
  options: SiteFloorClearanceOptions,
  run: (spend: () => void) => T,
): T | ClearanceRefusal {
  const limit = options.maxWork ?? maxClearanceWork;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > maxClearanceWork)
    return fail("BudgetExceeded");
  options.signal?.throwIfAborted();
  let work = 0;
  function spend() {
    if ((work & 255) === 0) options.signal?.throwIfAborted();
    if (++work > limit) throw new ClearanceBudget();
  }
  try {
    const result = run(spend);
    options.signal?.throwIfAborted();
    // The measured host cannot hide exhaustion by catching its callback.
    return work > limit ? fail("BudgetExceeded") : result;
  } catch (error) {
    if (error instanceof ClearanceBudget) return fail("BudgetExceeded");
    throw error;
  }
}

/** Repeat the original rigid/optical occupied-frame check above an already
 * proved horizontal datum. Volumes are survey metres, not asserted space.
 * An enclosing shell may be exempted from the conservative envelope test
 * only by its independently verified prior support relationship; all of its
 * actual geometry must still clear the receiver. */
export function measureSitePrisms(
  plan: SitePlan,
  installation: SiteInstallation,
  ground: DurableId,
  occupancy: Occupancy,
  enclosing: readonly DurableId[],
  prisms: readonly ClearanceBox[],
  options: SiteFloorClearanceOptions,
) {
  if (!prisms.length || prisms.length > 4 || enclosing.length > 2) return fail("Unsupported");
  const boxes = prisms.map(({ min, max }) => ({
    min: [min[0], min[1] + floorSkin, min[2]] as Vec3,
    max,
  }));
  return measureSiteVolumePrisms(plan, installation, ground, occupancy, enclosing, boxes, options);
}

/** The same actual occupied-frame verifier, with no ground-axis skin.
 * @param plan - Verified original native Site.
 * @param installation - Its exact installed physical stock.
 * @param ground - Retained ground owner. @param occupancy - Complete exact frame census.
 * @param enclosing - Independently proved native enclosing owners, not ignored faces.
 * @param boxes - Clear volumes in world metres with the caller's stated contact-plane skin only.
 * @param options - Host cancellation and bounded work.
 * @returns Closed rigid/optical clearance or a classified absence of evidence. */
export function measureSiteVolumePrisms(
  plan: SitePlan,
  installation: SiteInstallation,
  ground: DurableId,
  occupancy: Occupancy,
  enclosing: readonly DurableId[],
  boxes: readonly ClearanceBox[],
  options: SiteFloorClearanceOptions,
) {
  if (!boxes.length || boxes.length > 4 || enclosing.length > 2) return fail("Unsupported");
  if (
    boxes.some(
      ({ min, max }) =>
        ![...min, ...max].every(Number.isFinite) ||
        [0, 1, 2].some((axis) => Number(min[axis]) >= Number(max[axis])),
    )
  )
    return fail("RejectedAssignment");
  return accountClearance(options, (spend) =>
    observePrisms(plan, installation, ground, occupancy, enclosing, boxes, spend),
  );
}

function observePrisms(
  plan: SitePlan,
  installation: SiteInstallation,
  ground: DurableId,
  occupancy: Occupancy,
  enclosing: readonly DurableId[],
  boxes: readonly ClearanceBox[],
  spend: () => void,
): { readonly kind: "Witness" } | ClearanceRefusal {
  const placements = new Map(plan.placed.map((site) => [owner(site.id), site]));
  if (
    occupancy.reservations.length ||
    occupancy.assets.length !== placements.size + 1 ||
    !occupancy.assets.some((binding) => binding.owner === ground) ||
    occupancy.assets.some((binding) => binding.owner !== ground && !placements.has(binding.owner))
  )
    return fail("IncompleteContext");

  const { stock } = installation;
  const measured: { uncertainty: boolean; obstruction?: Obstruction } = { uncertainty: false };

  /**
   * @param volumes - Bounded boxes already in this emitter's local axes.
   * @param id - Physical binding which owns the face.
   * @param part - Actual attributed part name (no inference from it).
   * @param points - Points of the native fan in emitted order.
   * @param detail - Delivered LOD, not a claimed visibility range.
   * @param blocks - Explicit optical or mechanical participation. Undefined
   * is insufficient if a face really crosses a volume.
   */
  function observe(
    volumes: readonly ClearanceBox[],
    id: DurableId,
    part: string,
    points: readonly SitePoint[],
    detail: SiteDetail,
    blocks: boolean | undefined,
  ) {
    if (measured.obstruction || blocks === false) return;
    const a = points[0];
    if (
      !a ||
      points.length < 3 ||
      points.length > 64 ||
      !points.every((p) => p.every(Number.isFinite))
    ) {
      measured.uncertainty = true;
      return;
    }
    for (let offset = 1; offset + 1 < points.length; offset++) {
      const b = points[offset],
        c = points[offset + 1];
      if (!b || !c) throw Error("Incomplete native clearance face");
      for (const [index, volume] of volumes.entries()) {
        spend();
        if (!triangleTouchesBox(a, b, c, volume)) continue;
        if (blocks === true) measured.obstruction = { owner: id, part, detail, index };
        else measured.uncertainty = true;
        return;
      }
    }
  }

  /** @param solid - Tagged contact response. @param optical - Tagged visibility.
   * @returns Both policies must explicitly decline to certify a pass-through. */
  const blocking = (solid: boolean | undefined, optical: OpticalSurface | undefined) =>
    solid === true || (optical !== undefined && optical.kind !== "ignored")
      ? true
      : solid === false && optical?.kind === "ignored"
        ? false
        : undefined;

  // This bounded original survey owns terrain and unbound vegetation/road
  // surfaces, too. Use the actual emitter and its existing final ground
  // classification, not a tile height/raster assumption or a second renderer.
  const centre = (plan.size * plan.cellSize) / 2;
  const groundBoxes = boxes.map((b) => localBox(b, { x: centre, y: 0, z: centre, turn: 0 }));
  for (const detail of ["near", "far"] as const) {
    const emitter = new Stock(
      {
        detail,
        observeSlots: true,
        face(_placed, part, material, _tint, points, _normals, _colors, _link, optics, solid) {
          spend();
          const actual = siteSurfaceBehavior(material, part);
          observe(
            groundBoxes,
            ground,
            part,
            points,
            detail,
            (solid ?? actual.solid) || (optics ? optics.kind !== "ignored" : actual.opaque),
          );
        },
      },
      null,
      [0, 0, 0],
    );
    land(emitter, plan, 0, plan.size, stock);
    surfaceFeatures(emitter, plan, 0, plan.size, stock);
    if (measured.obstruction) break;
  }
  for (const [id, placed] of placements) {
    if (measured.obstruction) break;
    const volumes = boxes.map((b) =>
      localBox(b, { ...sitePose(placed, plan.cellSize), y: placed.y }),
    );
    const extent = stockExtents(
      placed,
      plan.cellSize,
      plan.seed,
      spend,
      stock,
      Object.assign(
        (
          part: string,
          points: readonly SitePoint[],
          detail: SiteDetail,
          _material: unknown,
          _approach?: true,
          optics?: OpticalSurface,
          solid?: boolean,
        ) => {
          observe(volumes, id, part, points, detail, blocking(solid, optics));
        },
        { slotDetail: "both" as const },
      ),
      false,
      undefined,
      hasFrontage(placed, plan) ? undefined : "without-frontage",
    );
    if (
      !extent ||
      // For a different body, absence of a crossing does not certify
      // free empty space when its real volume could envelop the whole probe.
      (!enclosing.includes(id) && volumes.some((v) => canEnclose(extent, v)))
    )
      measured.uncertainty = true;
  }
  if (measured.obstruction)
    return freezeData({
      kind: "Unresolved",
      reason: "RejectedAssignment",
      obstruction: measured.obstruction,
    });
  if (measured.uncertainty) return fail("IncompleteContext");
  return { kind: "Witness" };
}
