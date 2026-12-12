import { resolveZoneFields, type ZoneField } from "../../site/zone-fields";
import type { RequestShape, Vec2 } from "@scenurgy/contracts";
import { siteLayers } from "../../semantics/site-stock";
import type { SiteSketch, SketchZone, SketchCourse } from "../../site/sketch";
import type { Cell, SiteLayer, SiteSample } from "@scenurgy/settlement-pack";
import type { GenerationUnresolved } from "@scenurgy/generation";

/** A missing interpretation must survive projection as an explicit refusal. */
export class ProjectionFault extends Error {
  constructor(readonly reason: GenerationUnresolved["reason"]) {
    super(reason);
  }
}
/** @param condition - Required evidence. @param reason - Why this branch cannot provide it. */
export function ensure(
  condition: unknown,
  reason: GenerationUnresolved["reason"] = "Unsupported",
): asserts condition {
  if (!condition) throw new ProjectionFault(reason);
}

/** Divide metre coordinates by spacing and remove only the rounding noise of that
 * conversion. In particular, 5.5 × 1.3 ÷ 1.3 may not come back as exactly 5.5.
 * @param value - Grid ratio. @returns Original ratio unless within four ulps of a cell boundary. */
export function gridRatio(value: number) {
  const n = Math.round(value);
  return Math.abs(value - n) <= 4 * Number.EPSILON * Math.max(1, Math.abs(n)) ? n : value;
}

/** Shared geometric work and frozen-shape cache for one delivery. */
export interface ProjectionBudget {
  /** Debit across inventories, service graphs and stale writer retries. */
  remaining: number;
  /** A candidate reuses the identical frozen shape only at the same spacing. */
  readonly regions: WeakMap<RequestShape, { size: number; step: number; cells: number[] }>;
}
/** Shared cell grid. Unknown cells are left free. Multiple requirements are intersected.
 * Work includes overwritten samples and rejected polygon tests, independently of output size. */
export class Survey {
  readonly samples = new Map<string, SiteSample>();
  private work = 2_000_000;
  constructor(
    readonly size: number,
    readonly step: number,
    private readonly shared?: ProjectionBudget,
  ) {
    ensure(Number.isInteger(size) && size >= 5 && size <= 48 && step >= 1 && step <= 10);
  }
  /** @param units - Primitive cell or polygon-edge visits. */
  private charge(units = 1) {
    if (this.shared) {
      this.shared.remaining -= units;
      ensure(this.shared.remaining >= 0, "BudgetExceeded");
    }
    this.work -= units;
    ensure(this.work >= 0, "BudgetExceeded");
  }
  /** @param v - Cell coordinate. @returns A legal cell index, without silent pin snapping. */
  private index(v: number) {
    const n = gridRatio(v);
    ensure(Number.isInteger(n) && n >= 0 && n < this.size, "RejectedAssignment");
    return n;
  }
  /** @param shape - Exact horizontal centre on the survey datum. @returns Grid anchor. */
  pin(shape: RequestShape): Cell {
    ensure(shape.kind === "point" && shape.position[1] === 0);
    return [
      this.index(shape.position[0] / this.step - 0.5),
      this.index(shape.position[2] / this.step - 0.5),
    ];
  }
  /** @param x - Column. @param z - Row. @param layer - Sample channel. @param value - Normalized strength. */
  private paint(x: number, z: number, layer: SiteLayer, value: number) {
    this.charge();
    const key = layer + "/" + String(x) + "/" + String(z),
      old = this.samples.get(key);
    ensure(!old || old.value === value, "RejectedAssignment");
    this.samples.set(key, { at: [this.index(x), this.index(z)], layer, value });
  }
  /** @param shape - Aligned cell-constant field. Coarse cells constrain every child.
   * Off-grid or fractional subdivisions have no unambiguous exact representation here. */
  field(shape: RequestShape) {
    ensure(shape.kind === "field" && shape.unit === "1");
    const layer = siteLayers.find((k) => "site:paint." + k === shape.channel);
    const ratio = gridRatio(shape.cellSize / this.step);
    ensure(layer && Number.isInteger(ratio) && ratio >= 1 && ratio <= this.size);
    for (const [x, z, v] of shape.samples) {
      const left = shape.origin[0] / this.step + x * ratio,
        top = shape.origin[1] / this.step + z * ratio;
      for (let i = 0; i < ratio; i++)
        for (let j = 0; j < ratio; j++) this.paint(left + i, top + j, layer, v);
    }
  }
  /** @param fields - One exact value per zone and layer.
   * @param masks - Cell-centre memberships computed by this survey.
   * Debit each projection against the shared delivery, also when multiple
   * service assignments reuse the same cached polygon coverage. Physical
   * readback then consumes ordinary samples, never unverified rule claims. */
  inherit(fields: readonly ZoneField[], masks: ReadonlyMap<string, ReadonlySet<number>>) {
    const channels = new Set(fields.map((field) => field.layer));
    this.charge(
      this.size * this.size * (2 * masks.size + channels.size + fields.length) + this.samples.size,
    );
    const result = resolveZoneFields(this.size, fields, masks, [...this.samples.values()]);
    if (result.kind === "BudgetExceeded" || result.kind === "Unsupported")
      throw new ProjectionFault(result.kind);
    ensure(result.kind === "Resolved", "RejectedAssignment");
    for (const {
      at: [x, z],
      layer,
      value,
    } of result.inherited)
      this.paint(x, z, layer, value);
  }
  /** @param path - Centreline vertices in metres. @param name - Hard coverage layer.
   * Traverse each cell boundary in segment order. Corner ties add one cardinal bridge,
   * chosen by the coordinate order so that reversing the line gives identical coverage. */
  course(path: RequestShape, name: string) {
    ensure(
      path.kind === "path" &&
        (name === "water" || name === "road" || name === "clear" || name === "exclude"),
    );
    for (let i = 1; i < path.vertices.length; i++) {
      const a = path.vertices[i - 1],
        b = path.vertices[i];
      ensure(a && b);
      const [p, q] = a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? [a, b] : [b, a];
      const col = (v: number) => this.index(Math.floor(gridRatio(v / this.step)));
      let x = col(p[0]),
        z = col(p[1]);
      const tx = col(q[0]),
        tz = col(q[1]),
        dx = q[0] - p[0],
        dz = Math.abs(q[1] - p[1]),
        dir = Math.sign(q[1] - p[1]);
      this.paint(x, z, name, 1);
      while (x !== tx || z !== tz) {
        const nextX = (x + 1) * this.step - p[0],
          nextZ = Math.abs((dir < 0 ? z : z + 1) * this.step - p[1]);
        if (z === tz || (x !== tx && nextX * dz <= nextZ * dx)) x++;
        else z += dir;
        this.paint(x, z, name, 1);
      }
    }
  }
  /** @param shape - A surveyed box. @param prior - Previous inclusive cell bounds.
   * @returns Complete contained cells. Intersect rectangles in constant space even if
   * all eighty roles reference the same large parcel. */
  bounds(
    shape: Extract<RequestShape, { kind: "volume" }>,
    prior?: readonly [number, number, number, number],
  ): readonly [number, number, number, number] {
    ensure(shape.min[1] === -64 && shape.max[1] === 256);
    const [x, z, u, v] = prior ?? [0, 0, this.size - 1, this.size - 1];
    const left = Math.max(x, Math.ceil(gridRatio(shape.min[0] / this.step))),
      top = Math.max(z, Math.ceil(gridRatio(shape.min[2] / this.step)));
    const right = Math.min(u, Math.floor(gridRatio(shape.max[0] / this.step)) - 1),
      bottom = Math.min(v, Math.floor(gridRatio(shape.max[2] / this.step)) - 1);
    ensure(left <= right && top <= bottom, "RejectedAssignment");
    return [left, top, right, bottom];
  }
  /** @param shape - A polygon selects cell centres by parity. Boundary centres count inside.
   * The placement specialist checks the entire rotated footprint against this mask.
   * @returns Bounded row-major cell addresses. */
  region(shape: RequestShape): number[] {
    ensure(shape.kind === "region");
    const cached = this.shared?.regions.get(shape);
    if (cached?.size === this.size && cached.step === this.step) return cached.cells;
    const inside = (x: number, z: number, vertices: readonly Vec2[]) => {
      let hit = false,
        prev = vertices.at(-1);
      ensure(prev);
      for (const next of vertices) {
        this.charge();
        const [a, b] = prev,
          [c, d] = next,
          cross = (x - a) * (d - b) - (z - b) * (c - a);
        if (
          cross === 0 &&
          x >= Math.min(a, c) &&
          x <= Math.max(a, c) &&
          z >= Math.min(b, d) &&
          z <= Math.max(b, d)
        )
          return true;
        if (b > z !== d > z && cross < 0 === d > b) hit = !hit;
        prev = next;
      }
      return hit;
    };
    const result: number[] = [];
    for (let i = 0; i < this.size * this.size; i++) {
      this.charge();
      const x = (i % this.size) * this.step,
        z = Math.floor(i / this.size) * this.step;
      if (inside(x + this.step / 2, z + this.step / 2, shape.vertices)) result.push(i);
    }
    this.shared?.regions.set(shape, { size: this.size, step: this.step, cells: result });
    return result;
  }
}

/** @param drawing - Grid-corner region or cell-centred course.
 * @param step - Admitted metre spacing. @returns The same geometry for authoring previews and
 * actual compiler output. In particular, never round a fractional spacing just for the UI. */
export function siteVectorShape(drawing: SketchZone | SketchCourse, step: number): RequestShape {
  return "layer" in drawing
    ? {
        kind: "path",
        vertices: drawing.vertices.map(([x, z]) => [(x + 0.5) * step, (z + 0.5) * step]),
      }
    : { kind: "region", vertices: drawing.vertices.map(([x, z]) => [x * step, z * step]) };
}

/** @param sketch - Validated, bounded survey dimensions.
 * @param drawing - One immutable authoring shape (up to 64 edges).
 * @returns Unique, zero-based packed cell addresses for selection and local diagnostics.
 * Uses the actual independent projection per shape, not a CSS or canvas rasterization.
 * This result grants no authority: workers still check the admitted command and budgets. */
export function siteVectorCells(
  sketch: Pick<SiteSketch, "size" | "cellSize">,
  drawing: SketchZone | SketchCourse,
): readonly number[] {
  const survey = new Survey(sketch.size, sketch.cellSize),
    geometry = siteVectorShape(drawing, sketch.cellSize);
  if (!("layer" in drawing)) return survey.region(geometry);
  survey.course(geometry, drawing.layer);
  return Array.from(survey.samples.values(), ({ at: [x, z] }) => z * sketch.size + x);
}
