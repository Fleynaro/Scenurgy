import type { Catalog } from "@scenurgy/contracts";
import type { SitePlacement } from "../../site/model";
import { parcelCells, parcelCost } from "../../site/parcel";
import { frontierSide, type SiteFrontier } from "../../site/frontier";
import { measureDryPadCut } from "./dry-pad-cut";
import type { FrontierBlock } from "./frontier";
import { frontierPacketBytes } from "./frontier-resources";
import { buildSiteStock, type SiteStockRegistry } from "./stock";
import { Extent, SiteMesh, Stock, stockSeed, type SiteGeometry } from "./stream";

type Cut = NonNullable<ReturnType<typeof measureDryPadCut>>;
export const cutDetailBytes = 1_500_000;

/** Rotate about an exact quarter turn using the two signed unit basis
 * vectors. Whole-world X/Z never enter a float. A cut certified only
 * before this last Float32 rounding would not cover the actual draw. */
function rebase(g: SiteGeometry, cut: Cut, invert: boolean): SiteGeometry {
  const [x, y, z] = cut.origin,
    [dx, dz] = cut.outward;
  const bounds = new Extent();
  const map = (p: Float32Array, point: boolean) => {
    const q = new Float32Array(p.length);
    for (let i = 0; i < p.length; i += 3) {
      const u = Number(p[i]) - (point && invert ? x : 0),
        v = Number(p[i + 2]) - (point && invert ? z : 0);
      q[i] = u * dz + (invert ? -v : v) * dx + (point && !invert ? x : 0);
      q[i + 1] = Number(p[i + 1]) + (point ? (invert ? -y : y) : 0);
      q[i + 2] = v * dz + (invert ? u : -u) * dx + (point && !invert ? z : 0);
      if (point) bounds.add([Number(q[i]), Number(q[i + 1]), Number(q[i + 2])]);
    }
    return q;
  };
  const batches = g.batches.map((b) => ({
    ...b,
    positions: map(b.positions, true),
    normals: map(b.normals, false),
  }));
  const measured = { min: bounds.min, max: bounds.max };
  return {
    ...g,
    batches,
    bounds: measured,
    owners: g.owners.map((o) => ({ ...o, bounds: measured })),
  };
}

/** A detached page projection: never feed it into the legacy signed
 * transfer/cache, which owns the intact land and no subtractive bodies. */
function project(
  field: SiteFrontier,
  page: FrontierBlock,
  stock: SiteStockRegistry,
  item: SitePlacement,
) {
  const ground = page.geometry,
    original = ground?.batches[0],
    range = original?.parts[0];
  if (!ground || !original || !range) return;
  const step = field.plan.cellSize;
  const draw = new SiteMesh(ground.detail, {
    firstSurface: 0,
    maxBytes: cutDetailBytes,
    finitePositions: true,
  });
  buildSiteStock(
    new Stock(draw, item.id, [0, 0, 0]),
    item,
    item.width * step,
    item.depth * step,
    stockSeed(item.id, field.plan.seed),
    stock,
  );
  if (draw.full) return "BudgetExceeded" as const;
  const local = draw.finish({ size: 1, cellSize: step, firstRow: 0, endRow: 1 });
  const cut = measureDryPadCut(field, page, stock, item, local);
  if (!cut) return;
  const body = rebase(local, cut, false);
  // A rounded opening may have lost a narrow neck even if the incoming
  // local recipe is sound. Measure the actual submitted positions anew.
  if (!measureDryPadCut(field, page, stock, item, rebase(body, cut, true))) return;
  const remove = new Set(cut.retired);
  const indices = original.indices.filter((_, i) => !remove.has(Math.floor(i / 3)));
  const kept = { ...original, indices, parts: [{ ...range, faceCount: indices.length / 3 }] };
  const exterior: SiteGeometry = { ...ground, batches: [kept] };
  const bytes = frontierPacketBytes(exterior) + frontierPacketBytes(body);
  if (bytes > cutDetailBytes) return "BudgetExceeded" as const;
  return { cut, exterior, body, bytes };
}

interface DryRole {
  readonly id: string;
  readonly type: string;
  readonly design?: string;
  readonly facing?: SitePlacement["turn"];
}

/** @param field - Host-verified original authority, not a generated example.
 * @param near - The one target near block after independent source comparison.
 * @param far - Identically addressed far block from the same authority.
 * @param stock - Same registered builders and exact local inspection.
 * @param catalog - The host's active subtype hierarchy.
 * @param role - Approved capability and optional design/orientation, not a recipe.
 * @returns A pair of measured, still detached replacements. The V1 profile
 * needs an entirely bare, level, protected page. Its centre maximizes the
 * minimum collar on both axes; rotating an oversized pad cannot earn entry.
 * No advisory choice, copied backing buffer or stale cut is a World grant. */
export function proposeDryPad(
  field: SiteFrontier,
  near: FrontierBlock,
  far: FrontierBlock,
  stock: SiteStockRegistry,
  catalog: Catalog,
  role: DryRole,
) {
  if (
    near.cell[0] !== far.cell[0] ||
    near.cell[1] !== far.cell[1] ||
    near.geometry?.detail !== "near" ||
    far.geometry?.detail !== "far"
  )
    return;
  const { style, cellSize, seed } = field.plan;
  const at = [
    near.cell[0] * frontierSide + frontierSide / 2,
    near.cell[1] * frontierSide + frontierSide / 2,
  ] as const;
  const recipeSeed = stockSeed(role.id, seed);
  const turn = role.facing ?? ([0, 1, 2, 3] as const)[recipeSeed % 4];
  if (turn === undefined) return;
  const offers = stock.rows.filter(
    (row) =>
      row.groundJoint === "replace-graded-pad/v1" &&
      row.verify &&
      !row.approaches &&
      !row.verifySlots &&
      !row.graphOperation &&
      row.entrance &&
      !row.water &&
      (role.design === undefined || row.design === role.design) &&
      catalog.isSubtype(row.type, role.type),
  );
  if (!offers.length) return "Unsupported" as const;
  const ordered = offers
    .map((row, i) => ({ row, score: parcelCost(row, style, i) }))
    .sort((a, b) => a.score - b.score);
  let attempts = 0;
  for (const { row } of ordered) {
    if (field.limits?.some((limit) => limit.max === 0 && catalog.isSubtype(row.type, limit.type)))
      continue;
    const size = parcelCells(row, cellSize);
    if (size.width > frontierSide - 1 || size.depth > frontierSide - 3) continue;
    if (++attempts > 4) return "BudgetExceeded" as const;
    const item: SitePlacement = {
      id: role.id,
      form: row.form,
      ...size,
      style,
      at,
      turn,
      y: field.sample(...at).y,
      floors: row.floors,
      entrance: true,
      support: "land",
      ...(role.facing !== undefined && { facing: role.facing }),
    };
    const a = project(field, near, stock, item);
    if (!a) continue;
    if (typeof a === "string") return a;
    const b = project(field, far, stock, item);
    if (!b) continue;
    if (typeof b === "string") return b;
    // The two page charges must escrow exactly the same canonical
    // ordinals. Neither a non-native LOD nor a fresh draw reopens the lid.
    if (
      a.cut.retired.length !== b.cut.retired.length ||
      a.cut.retired.some((face, i) => face !== b.cut.retired[i])
    )
      continue;
    return { item, provider: row.provider, output: row.type, recipeSeed, near: a, far: b };
  }
  return;
}
