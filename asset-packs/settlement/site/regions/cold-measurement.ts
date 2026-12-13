import type { FrontSpan } from "./wall-read";
import type { StreetFootprint } from "./massing";
import { rigidExterior } from "../../builders/site/fabrication";
import type { SiteStockRecipe } from "../../builders/site/stock";
import type { Cell, SitePlacement, SitePlan, SiteRequest } from "../model";
import { blockPremisesLimit, type RegionContext, type RegionKit } from "./contracts";

type Debit = () => void;
type Report = (bytes: number, angle?: Cell, advanceMm?: number) => void;
type DistrictMeasure = (
  plot: SitePlacement,
  spend: Debit,
  report: Report,
  direction?: Cell,
  inset?: boolean,
  footprint?: StreetFootprint,
) => boolean;

interface ExactReading {
  readonly recipe: SiteStockRecipe;
  readonly direction: Cell | undefined;
  readonly bytes: number;
  readonly angle: Cell | undefined;
  readonly inset: boolean;
  readonly footprint: StreetFootprint | undefined;
  readonly advanceMm: number | undefined;
  readonly faces: number;
  /** Local rigid prototype extremes only. No side, grouping or pass verdict. */
  readonly wall?: FrontSpan;
}

/** @param value - Previously decoded World JSON. @returns Whether every node is
 * immutable plain data. Refuse accessors, shared executable objects or a root
 * frozen only at the surface. This extra probe has its own small archive bound. */
function immutable(value: unknown): boolean {
  let remaining = 64_000;
  const seen = new WeakSet();
  const visit = (node: unknown, depth: number): boolean => {
    if (--remaining < 0 || depth > 64) return false;
    if (node === null || typeof node !== "object")
      return (
        node === null ||
        typeof node === "string" ||
        typeof node === "boolean" ||
        (typeof node === "number" && Number.isFinite(node))
      );
    if (seen.has(node)) return true;
    if (!Object.isFrozen(node) || Object.getOwnPropertySymbols(node).length) return false;
    const proto: unknown = Object.getPrototypeOf(node);
    if (
      proto !== null &&
      proto !== Object.prototype &&
      !(Array.isArray(node) && proto === Array.prototype)
    )
      return false;
    seen.add(node);
    for (const key of Object.getOwnPropertyNames(node)) {
      const field = Object.getOwnPropertyDescriptor(node, key);
      if (!field || !("value" in field) || !visit(field.value as unknown, depth + 1)) return false;
    }
    return true;
  };
  return visit(value, 0);
}

const sameDirection = (a: Cell | undefined, b: Cell | undefined) =>
  a === undefined
    ? b === undefined
    : b !== undefined && Object.is(a[0], b[0]) && Object.is(a[1], b[1]);

/** A cold invocation may independently check one signed field more than once,
 * but it never has to recreate the same pure native readback twice. Holds only
 * the actual measured bytes, face charge and observed apron direction, never
 * native arrays, a successful district verdict, or a worker-supplied witness. */
export class ColdDistrictMeasurements {
  private readonly readings = new WeakMap<SitePlacement, ExactReading>();
  private readonly lock: string;
  private readonly stock: RegionKit["stock"];
  private readonly catalog: RegionKit["metadata"];

  private constructor(
    private readonly demand: SiteRequest,
    private readonly plan: SitePlan,
    private readonly kit: RegionKit,
  ) {
    this.stock = kit.stock;
    this.catalog = kit.metadata;
    this.lock = kit.metadata.lock;
  }

  /** @param request - Sole original request on this cold invocation.
   * @param plan - Its detached, deeply immutable World receipt.
   * @param kit - Exact pinned registry and readback context.
   * @returns A bounded scope for signed block exteriors, never live trials or rendering. */
  public static open(request: SiteRequest, plan: SitePlan, kit: RegionKit) {
    if (
      !request.frontages ||
      !plan.blockStreets ||
      !Array.isArray(plan.districts) ||
      plan.districts.length > blockPremisesLimit ||
      !immutable(request) ||
      !immutable(plan)
    )
      return undefined;
    return new ColdDistrictMeasurements(request, plan, kit);
  }

  /** @param request - Exact original root. @param plan - Exact bound plan.
   * @param kit - Independent executable installation, not just a digest copied from wire.
   * @returns True only for the original pinned root and no other request or World. */
  public covers(request: SiteRequest, plan: SitePlan, kit: RegionKit): boolean {
    return (
      this.demand === request &&
      this.plan === plan &&
      this.kit === kit &&
      kit.stock === this.stock &&
      kit.metadata === this.catalog &&
      kit.metadata.lock === this.lock
    );
  }

  /** @param context - Reconstructed environment; its route/ownership checks are never cached.
   * @param direct - Normally measured, per-pass bounded rigid stock proof.
   * @param walls - If present, repopulate only the local observation. Each
   * call still reprojects it against the verified physical pose and street.
   * @returns A local replay of only an exact approved native observation. */
  public wrap(
    context: RegionContext,
    direct: DistrictMeasure,
    walls?: WeakMap<SitePlacement, FrontSpan>,
  ): DistrictMeasure {
    const { kit, field, grant } = context;
    if (
      kit !== this.kit ||
      kit.stock !== this.stock ||
      kit.metadata !== this.catalog ||
      grant.catalog !== this.lock ||
      field.plan.seed !== this.plan.seed ||
      !Object.is(field.plan.cellSize, this.plan.cellSize) ||
      field.plan.blockStreets !== this.plan.blockStreets ||
      field.plan.districts !== this.plan.districts
    )
      return direct;
    // Shape validation and this index both run inside the district reader’s
    // refusal boundary; a malformed archive is never a memo authority.
    const owners = new Set(this.plan.districts?.map(({ item }) => item));
    return (plot, spend, report, normal, inset = false, footprint) => {
      const recipe = kit.stock.form(plot.form);
      if (!owners.has(plot) || plot.pavedEntry !== undefined || !recipe || !rigidExterior(recipe))
        return direct(plot, spend, report, normal, inset, footprint);
      const seen = this.readings.get(plot);
      if (
        seen?.recipe === recipe &&
        seen.inset === inset &&
        seen.footprint === footprint &&
        (!walls || seen.wall !== undefined) &&
        sameDirection(seen.direction, normal)
      ) {
        // Preserve the fresh pass's meter even though the independently
        // measured instances no longer need scratch geometry on replay.
        for (let i = 0; i < seen.faces; i++) spend();
        if (seen.wall) walls?.set(plot, seen.wall);
        report(seen.bytes, seen.angle, seen.advanceMm);
        return true;
      }
      let faceCount = 0;
      let result:
        | { readonly bytes: number; readonly angle?: Cell; readonly advanceMm: number | undefined }
        | undefined;
      const accepted = direct(
        plot,
        () => {
          spend();
          faceCount++;
        },
        (bytes, angle, advanceMm) => {
          result = {
            bytes,
            advanceMm,
            ...(angle && { angle: Object.freeze([angle[0], angle[1]] as const) }),
          };
          report(bytes, angle, advanceMm);
        },
        normal,
        inset,
        footprint,
      );
      const wall = walls?.get(plot);
      if (accepted && result && !seen)
        this.readings.set(plot, {
          recipe,
          direction: normal && Object.freeze([normal[0], normal[1]] as const),
          bytes: result.bytes,
          angle: result.angle,
          inset,
          footprint,
          advanceMm: result.advanceMm,
          faces: faceCount,
          ...(wall && { wall: Object.freeze([wall[0], wall[1]] as const) }),
        });
      return accepted;
    };
  }
}
