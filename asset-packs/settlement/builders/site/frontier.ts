import { promenadePanels } from "./promenade";
import {
  issuedCollector,
  issuedPromenade,
  issuedCrossAxis,
} from "../../site/regions/materialization";
import { collectorPanels } from "./collector";
import { ribbonCorner, ribbonPanels } from "./street-ribbon";
import { roadSurface } from "../../site/road-profile";
import { hasFootways } from "./street-section";
import { buildFrontierStock } from "./frontier-stock";
import { address, directions } from "../../site/lattice";
import type { Cell, SitePlan } from "../../site/model";
import { frontierHalo, frontierSide as side, type SiteFrontier } from "../../site/frontier";
import { runnelAt } from "./runnel";
import { contourField } from "./contour";
import { cover, elevation, road } from "./landscape";
import { roadBed } from "./roadbed";
import { SiteMesh, Stock, type SiteGeometry } from "./stream";
import { metres, sample, terrainQuad, type GroundSample } from "./terrain-surface";

// Preserve the builder entry point. Planning must protect the same
// read envelope as the actual signed page constructor.
export { frontierHalo } from "../../site/frontier";

export interface FrontierBlock {
  /** Signed survey-block address, deliberately not an index into the retained array. */
  readonly cell: Cell;
  /** Omitted for a block entirely occupied by the original display. */
  readonly geometry?: SiteGeometry;
}

/** @param plan - Original surveyed reference. @param cell - Signed block index.
 * @returns Position of this block's local origin in centred display metres.
 * Keep all GPU coordinates and native vertices small even for distant revisits. */
export function frontierOrigin(plan: SitePlan, cell: Cell): Cell {
  const offset = (i: number) => (i * side + side / 2 - plan.size / 2) * plan.cellSize;
  return [offset(cell[0]), offset(cell[1])];
}

/** @param frontier - Checked source. @param cell - Signed block.
 * @returns Whether every owned quad and hub is strictly retained. The last station of
 * the survey still owns an exterior half quad on the high side. */
export function insideFrontier(frontier: SiteFrontier, cell: Cell): boolean {
  return cell.every((v) => v >= 0 && (v + 1) * side < frontier.plan.size);
}

/**
 * Emit only new ground, cover and connecting arms. Ownership is by the lower station
 * of each quad, independently of which neighbouring cells happen to be loaded.
 * @param frontier - Authority-preserving signed field. @param cell - Signed block.
 * @param detail - Coarse foliage is independent of the immutable route and bank mesh.
 * @returns Block-local construction geometry with no replacement stock or repeated walls.
 */
export function buildFrontierBlock(
  frontier: SiteFrontier,
  cell: Cell,
  detail: "near" | "far" = "near",
): FrontierBlock {
  const block = writeFrontierBlock(frontier, cell, detail);
  if (!block) throw Error("Incomplete signed construction");
  return block;
}

/** @param frontier - Verified retained survey. @param cells - Already requested independent addresses.
 * @param maxBytes - Aggregate construction allowance, divided before the first emitted face.
 * @param signal - Stop before starting another retired construction.
 * @param options - Validate finite emitted points for an independent extrema proof.
 * @returns Complete near blocks in request order, or no result if any member
 * exceeds its share. No partial owner or half-built block may be transferred. */
export function fitFrontierBlocks(
  frontier: SiteFrontier,
  cells: readonly Cell[],
  maxBytes: number,
  signal: AbortSignal,
  options?: { readonly measuredExtents: true },
) {
  if (!cells.length || !Number.isSafeInteger(maxBytes) || maxBytes < 4096 * cells.length)
    throw RangeError("Invalid signed page allowance");
  const share = Math.floor(maxBytes / cells.length),
    blocks: FrontierBlock[] = [];
  for (const cell of cells) {
    signal.throwIfAborted();
    const block = writeFrontierBlock(frontier, cell, "near", share, options?.measuredExtents);
    if (!block) return;
    blocks.push(block);
  }
  return blocks;
}

function writeFrontierBlock(
  frontier: SiteFrontier,
  cell: Cell,
  detail: "near" | "far",
  maxBytes?: number,
  measuredExtents?: true,
): FrontierBlock | undefined {
  if (!cell.every((v) => Number.isSafeInteger(v) && Math.abs(v) < 2 ** 31))
    throw RangeError("Invalid continuation address");
  if (insideFrontier(frontier, cell)) return { cell };
  const retained = frontier.plan;
  // One station for finite differences, and a second for the exterior quad's opposite
  // corner or the road-bed slope. Halo stations are read only, never duplicate owners.
  const halo = frontierHalo,
    size = side + 2 * halo;
  const baseX = cell[0] * side - halo,
    baseZ = cell[1] * side - halo;
  const local: SitePlan = {
    size,
    cellSize: retained.cellSize,
    seed: retained.seed,
    style: retained.style,
    rivers: [],
    lakes: [],
    placed: [],
    tiles: Array.from({ length: size * size }, (_, i) =>
      frontier.sample(baseX + (i % size), baseZ + Math.floor(i / size)),
    ),
  };
  const mesh = new SiteMesh(
      detail,
      maxBytes === undefined
        ? undefined
        : {
            firstSurface: 0,
            maxBytes,
            ...(measuredExtents && { finitePositions: measuredExtents }),
          },
    ),
    s = new Stock(mesh, null, [0, 0, 0]),
    fronts = new Set<string>();
  // The entrance station and the foundation centre can be in different
  // blocks. Its street-side half belongs to the station, not to the building.
  // Publish both halves from the durable recipes, irrespective of read order.
  if (frontier.growth)
    for (const { front, item } of retained.districts ?? []) {
      const [dx, dz] = directions[item.turn];
      fronts.add([front[0] - baseX, front[1] - baseZ, -dx, -dz].join(","));
    }
  const n = retained.size;
  const contours = contourField(local, frontier.contour, { baseX, baseZ, retained: n });
  const inside = (v: number) => v >= -0.5 && v <= n - 0.5;
  // The committed mesh stops half a pitch beyond its first and last station. Do not
  // stretch a full cell onto that rim: split the straddling quad on the exact cut.
  const divided = (i: number, base: number) => i + base === -1 || i + base === n - 1;
  const cuts = (i: number, base: number) => (divided(i, base) ? [i, i + 0.5, i + 1] : [i, i + 1]);
  function at(x: number, z: number): GroundSample {
    const gx = x + baseX,
      gz = z + baseZ;
    if (!inside(gx) || !inside(gz))
      return sample(
        x,
        z,
        local,
        frontier.finish,
        baseX,
        baseZ,
        frontier.drainage,
        frontier.contour,
      );
    // Preserve normals and tint from the retained one-sided stencil too. Calling
    // metres in the small local frame avoids subtracting large Float32 positions.
    const p = sample(gx, gz, retained, frontier.finish, 0, 0, frontier.drainage, frontier.contour);
    return { ...p, pos: [metres(x, local), p.pos[1], metres(z, local)] };
  }
  // A split grid line continues past the corners of the original survey.
  // Its midpoint uses at(), not the average of the two end readings. That
  // changes both the diagonal and the slope under a jittered stem, even in
  // an otherwise featureless dry field. Reuse the exact shading stencil
  // and barycentric triangle choice of terrainQuad, including in the halo
  // when the adjacent signed page owns the actual supporting face.
  /** @param plan - The signed local survey including its existing two-station halo.
   * @param x - Fractional column. @param z - Fractional row.
   * @returns Metres at the jittered XZ, before any dry contour correction. */
  function clippedSeat(plan: SitePlan, x: number, z: number): number {
    const i = Math.floor(x),
      j = Math.floor(z);
    const splitX = divided(i, baseX),
      splitZ = divided(j, baseZ);
    if (!splitX && !splitZ) return elevation(plan, x, z);
    // The only cut is at half a station on either axis. A clipped quad
    // never gets a contour fan. Woodland already anchors wet/road margins
    // at the dry station, outside this interpolation path.
    const dx = splitX ? 0.5 : 1,
      dz = splitZ ? 0.5 : 1;
    const left = x - i >= dx ? i + dx : i,
      top = z - j >= dz ? j + dz : j;
    const u = (x - left) / dx,
      v = (z - top) / dz;
    const a = at(left, top).pos[1],
      c = at(left + dx, top + dz).pos[1];
    return u <= v
      ? a * (1 - v) + at(left, top + dz).pos[1] * (v - u) + c * u
      : a * (1 - u) + c * v + at(left + dx, top).pos[1] * (u - v);
  }
  const seat = frontier.rootSeat === "halves/v1" ? clippedSeat : elevation;
  for (let z = halo; z < halo + side; z++)
    for (let x = halo; x < halo + side; x++) {
      const gx = x + baseX,
        gz = z + baseZ;
      if (address(gx, gz, n) >= 0 && address(gx + 1, gz + 1, n) >= 0) continue;
      const xs = cuts(x, baseX),
        zs = cuts(z, baseZ);
      const bed = roadBed(local, x, z);
      for (let j = 1; j < zs.length; j++)
        for (let i = 1; i < xs.length; i++) {
          const a = xs[i - 1] ?? x,
            b = xs[i] ?? x + 1,
            c = zs[j - 1] ?? z,
            d = zs[j] ?? z + 1;
          if (inside(baseX + (a + b) / 2) && inside(baseZ + (c + d) / 2)) continue;
          terrainQuad(
            s,
            at(a, c),
            at(a, d),
            at(b, d),
            at(b, c),
            bed,
            undefined,
            contours?.(x, z),
            runnelAt(frontier.runnel, local.seed, gx, gz),
          );
        }
      if (address(gx, gz, n) >= 0) continue;
      const t = local.tiles[z * size + x];
      if (!t) throw Error("Missing signed station");
      // Halved owner quads have a different angular subdivision. Preserve
      // the exact undirected response until a matching split fan is known.
      const fan =
        frontier.crownFan &&
        !divided(x, baseX) &&
        !divided(x - 1, baseX) &&
        !divided(z, baseZ) &&
        !divided(z - 1, baseZ)
          ? frontier.crownFan
          : undefined;
      cover(
        s,
        local,
        x,
        z,
        t,
        [gx, gz],
        frontier.finish,
        contours,
        seat,
        frontier.crownFit,
        fan,
        frontier.rockBurial,
        frontier.bladeSeat,
        frontier.bankSeat,
      );
      if (!t.road) continue;
      const paved = hasFootways(frontier, gx, gz);
      const collector = issuedCollector(frontier, gx, gz);
      if (paved || collector) {
        // The local halo, never another block's geometry, identifies the
        // incoming directions. A real landing keeps its original straight arm.
        let roads = 0,
          landing = 0;
        for (const [i, [dx, dz]] of directions.entries()) {
          if (local.tiles[(z + dz) * size + x + dx]?.road) roads |= 1 << i;
          if (fronts.has([x, z, dx, dz].join(","))) landing |= 1 << i;
        }
        const promenade = issuedPromenade(frontier, gx, gz);
        if (promenade) {
          const frame = s.child([metres(x, local), 0, metres(z, local)]);
          promenadePanels(
            promenade,
            local.cellSize,
            gx,
            gz,
            roadSurface(t.y, false),
            landing,
            ({ part, tint, points }) => {
              frame.face(part, "stone", tint, ...points);
            },
          );
          continue;
        }
        if (collector) {
          const frame = s.child([metres(x, local), 0, metres(z, local)]);
          collectorPanels(
            collector,
            local.cellSize,
            gx,
            gz,
            roadSurface(t.y, false),
            roads | landing,
            ({ part, tint, points }) => {
              frame.face(part, "stone", tint, ...points);
            },
          );
          continue;
        }
        const corner = !landing && ribbonCorner(frontier, gx, gz, roads);
        if (corner) {
          const frame = s.child([metres(x, local), 0, metres(z, local)]);
          ribbonPanels(
            local.cellSize,
            gx,
            gz,
            roadSurface(t.y, false),
            corner,
            ({ part, tint, points }) => {
              frame.face(part, "stone", tint, ...points);
            },
          );
          continue;
        }
      }
      road(
        s,
        local,
        x,
        z,
        t,
        fronts,
        [gx, gz],
        undefined,
        undefined,
        undefined,
        undefined,
        paved,
        issuedCrossAxis(frontier, gx, gz),
      );
      // The old edge hub has no exterior neighbour in the closed plan. The first
      // station owns *only* that missing half-arm. Both meet at the same width and
      // exact grade; neither the hub nor its existing wheel tracks are duplicated.
      for (const [dx, dz] of directions) {
        const old = retained.tiles[address(gx + dx, gz + dz, n)];
        if (old?.road) road(s, local, x + dx, z + dz, old, fronts, [gx + dx, gz + dz], [-dx, -dz]);
      }
    }
  if (!mesh.full) buildFrontierStock(mesh, frontier, cell);
  if (mesh.full) return;
  return {
    cell,
    geometry: mesh.finish({ size: side, cellSize: retained.cellSize, firstRow: 0, endRow: side }),
  };
}
