import { type SpatialBudget, latticePath } from "@scenurgy/spatial-solver";
import { readGround, freeLanding, type SiteGroundProvider } from "./relief";
import { protectContacts, contactAnchors, type PreparedExtents } from "./anchors";
import { siteBridgeLiftM, sitePathLiftM } from "./model";
import { roadRise } from "./road-profile";
import type { Cell, SiteLayer, SiteRequest, SiteTile } from "./model";
import { guideChannel, type ChannelGuide } from "./channel-guides";
import { crossingScopes } from "./reaches";
import { address, cell, directions, noise, itemKey } from "./lattice";

/** Entire finite domain of fresh V1 terrain proposals. Both initial
 * negotiation and the reversible cover reader must see exactly this set. */
export const freshTerrainTrials = 6;

/** @param r - Original seed (not a worker index or a page order).
 * @param trial - Zero-based terrain proposal.
 * @returns The original unsigned V1 field word, with 32-bit product wrapping. */
export function terrainWord(r: SiteRequest, trial: number): number {
  return (r.seed ^ Math.imul(trial, 2654435761)) >>> 0;
}

/** Painted controls remain separate from generated guesses throughout backtracking. */
export type Paint = Partial<Record<SiteLayer, number>>;
export type Tile = { -readonly [K in keyof SiteTile]: SiteTile[K] };
export interface Terrain {
  tiles: Tile[];
  /** Common proposal for unbound access elevations. */
  landing?: number;
  rivers: Cell[][];
  lakes: Cell[][];
}

/** @param p - Constraints at one station. @returns Whether water, roads and foundations
 * must leave this station to forest or rock cover. */
export function requiresCover(p: Paint): boolean {
  return p.clear === 0 || (p.forest ?? 0) > 0 || (p.rock ?? 0) > 0;
}

/** @param p - Explicit, compatible channel samples at a single station.
 * @param relief - Site relief in metres, used to distinguish a height mark from elevation.
 * @returns A direct contradiction or no known conflict. This same local check serves the
 * authoring map and the actual terrain solver; success is not placement evidence. */
export function sitePaintConflict(p: Readonly<Paint>, relief: number): string | undefined {
  if (p.clear === 0 && p.forest === 0 && p.rock === 0)
    return "A non-clearing requires positive vegetation or rock density";
  if (requiresCover(p) && ((p.clear ?? 0) > 0 || (p.water ?? 0) > 0 || (p.road ?? 0) > 0))
    return "Required vegetation or rock cover conflicts with clear, wet or road coverage";
  if ((p.water ?? 0) > 0 && (p.height ?? 0) * relief > 0)
    return "Painted water and painted elevation disagree";
  if ((p.road ?? 0) > 0 && (p.exclude ?? 0) > 0)
    return "A painted reservation forbids the painted route";
  return undefined;
}

/** @param r - Bounded survey. @returns Immutable per-cell constraints or a direct conflict. */
export function readPaint(r: SiteRequest): Paint[] | string {
  const paint: Paint[] = Array.from({ length: r.size * r.size }, () => ({}));
  for (const {
    at: [x, z],
    layer,
    value,
  } of r.samples) {
    const p = paint[z * r.size + x];
    if (!p) return "Paint outside survey";
    if (p[layer] !== undefined && p[layer] !== value)
      return "Contradictory samples on the same layer";
    p[layer] = value;
  }
  for (const p of paint) {
    const issue = sitePaintConflict(p, r.relief);
    if (issue) return issue;
  }
  return paint;
}

/** Smooth value noise sampled in local cells; seed lanes separate rock, forest and relief.
 * @param x - Continuous column. @param z - Continuous row. @param scale - Correlation length in cells.
 * @param seed - Field stream. @returns Continuous normalized value. */
function field(x: number, z: number, scale: number, seed: number): number {
  const a = Math.floor(x / scale),
    b = Math.floor(z / scale),
    fx = x / scale - a,
    fz = z / scale - b;
  const u = fx * fx * (3 - 2 * fx),
    v = fz * fz * (3 - 2 * fz);
  const h = (i: number, j: number) => noise(seed ^ Math.imul(i, 73856093) ^ Math.imul(j, 19349663));
  return (
    (1 - v) * (h(a, b) * (1 - u) + h(a + 1, b) * u) +
    v * (h(a, b + 1) * (1 - u) + h(a + 1, b + 1) * u)
  );
}

/**
 * @param x - Signed station column. @param z - Signed station row.
 * @param size - Original survey pitch in stations. @param seed - Stable terrain variant.
 * @returns The same correlated channels for a survey trial or its unbounded continuation.
 * A border collar carries any local pin or later trial that displaced the free field.
 */
function siteFields(x: number, z: number, size: number, seed: number) {
  const n =
    field(x, z, Math.max(3, size * 0.24), seed ^ 1771) * 0.72 +
    field(x, z, Math.max(2, size * 0.105), seed ^ 911) * 0.28;
  const canopy =
    field(x, z, Math.max(2, size * 0.17), seed ^ 379) * 0.82 +
    field(x, z, 2.15, seed ^ 7601) * 0.18;
  const crags = field(x, z, 3.62, seed ^ 1987) * 0.68 + n * 0.32;
  return { n, canopy, crags };
}

/** @param terrain - Pinned proposal implementation, absent for historical worlds.
 * @param r - Admitted survey. @param seed - Deterministic trial word.
 * @param x - Signed station column. @param z - Signed station row.
 * @param shore - Measured cell distance to nearest channel or impoundment.
 * @param ceiling - Exact legacy grading bound; never clips an installed landscape.
 * @returns Proposal and cover weights. Both home and continuation use the same
 * elevation and density computation; the host still owns its shore measurement. */
export function fieldProposal(
  terrain: SiteGroundProvider | undefined,
  r: SiteRequest,
  seed: number,
  x: number,
  z: number,
  shore: number,
  ceiling: number,
) {
  if (terrain) {
    const p = readGround(terrain, r, seed, x, z, shore);
    return { ...p, canopy: p.vegetation, crags: p.rock };
  }
  const { n, canopy, crags } = siteFields(x, z, r.size, seed);
  return {
    y: Math.min(r.relief * n * n, ceiling),
    canopy,
    crags,
    vegetation: Math.max(0, Math.min(1, (canopy - 1 + r.vegetation) * 2.3)),
    rock: Math.max(0, Math.min(1, (crags - 0.64) * 3.3)) * Math.min(1, r.relief / 9),
  };
}

/** Find a flowing D4 centreline across two opposing boundaries. The soft sinuous guide can
 * detour around any hard dry cell. An iteration can change its orientation and phase.
 * @param size - Survey side. @param seed - Terrain variant. @param ordinal - Flow identity.
 * @param count - Number of streams. @param dry - Certified forbidden water cells.
 * @param anchors - Candidate contacts with pinned stock, ordered along the flow below.
 * @param prior - Previously owned stream stations. @param budget - Shared work.
 * @param relief - Uncut ground, as fractions of the maximum elevation.
 * @returns A new non-overlapping channel or an unresolved variant. */
function channel(
  size: number,
  seed: number,
  ordinal: number,
  count: number,
  dry: Uint8Array,
  prior: Uint8Array,
  anchors: number[],
  budget: SpatialBudget,
  relief?: Float64Array,
): number[] | undefined {
  const across = noise(seed ^ 998) < 0.5,
    phase = noise(seed + ordinal * 907) * 2 * Math.PI,
    anchor = (size * (ordinal + 1)) / (count + 1) - 0.5;
  const along = (i: number) => (across ? i % size : Math.floor(i / size));
  const cross = (i: number) => (across ? Math.floor(i / size) : i % size);
  const guide = (u: number) =>
    Math.max(
      1,
      Math.min(
        size - 2,
        anchor +
          (Math.sin(phase + (u / size) * Math.PI * 2.4) * size * 0.11) / (1 + count * 0.25) +
          Math.sin(phase * 2 + (u / size) * Math.PI * 4) * size * 0.037 +
          (relief ? Math.sin(phase * 1.7 + (u / size) * Math.PI * 5.2) * size * 0.052 : 0),
      ),
    );
  const sources: number[] = [];
  for (let v = 1; v < size - 1; v++) {
    const i = across ? v * size : v;
    if (!dry[i] && !prior[i]) sources.push(i);
  }
  // Starting at the preferred inlet prevents a free multi-source boundary from suppressing
  // the upper meander. Blocked inlets can still use another boundary station.
  sources.sort((a, b) => Math.abs(cross(a) - guide(0)) - Math.abs(cross(b) - guide(0)) || a - b);
  // Thread the flow through contacts in axial order. A shortcut to the far
  // boundary cannot count as a witness if it skipped a pinned neighbour.
  const stops = anchors.sort((a, b) => along(a) - along(b) || cross(a) - cross(b));
  const inlet = stops[0];
  for (const start of inlet !== undefined && along(inlet) === 0 ? [inlet] : sources) {
    const path = [start],
      used = new Set(path);
    let complete = true;
    for (const target of [...stops, undefined]) {
      if (target !== undefined && used.has(target)) continue;
      const last = path.at(-1) ?? start;
      // A pinned contact should attract the entire reach, not append a long
      // right-angle spur. Carry the offset of the previous pin away gradually.
      const begin = along(last),
        end = target === undefined ? size - 1 : along(target);
      const left = cross(last) - guide(begin);
      const right = target === undefined ? 0 : cross(target) - guide(end);
      const route = latticePath(
        { width: size, height: size },
        [last],
        (i) => (target === undefined ? along(i) === size - 1 : i === target),
        (i, visit) => {
          const [x, z] = cell(i, size);
          for (const [dx, dz] of directions) {
            const j = address(x + dx, z + dz, size);
            if (j < 0 || dry[j] || prior[j] || used.has(j) || (along(j) === 0 && j !== target))
              continue;
            const t =
              end > begin ? Math.min(1, Math.max(0, (along(j) - begin) / (end - begin))) : 0;
            const d = cross(j) - guide(along(j)) - (relief ? left * (1 - t) + right * t : 0);
            // Prefer depressions in the *actual* pre-erosion field. The
            // guide remains soft: no height can overrule a dry mask or pin.
            visit(
              j,
              relief
                ? 1 + 0.45 * d * d + 1.8 * Number(relief[j])
                : 1 + Math.min(size * size, d * d) * 0.65,
            );
          }
        },
        budget,
      );
      if (!route) {
        complete = false;
        break;
      }
      for (const i of route.slice(1)) {
        used.add(i);
        path.push(i);
      }
    }
    if (complete) return path;
  }
  return undefined;
}

/** Grow an irregular, connected impoundment around a wet nucleus with at least one 2×2
 * patch. The frontier cannot jump over dry barriers or overlap a different basin.
 * @param size - Survey side. @param seed - Per-basin stream. @param centers - Preferred wet anchors.
 * @param targetArea - Number of wet cells sought. @param dry - Forbidden water cells.
 * @param taken - Previous basin membership. @param budget - Cumulative work. @returns Wet patch.
 */
function basin(
  size: number,
  seed: number,
  centers: readonly number[],
  targetArea: number,
  dry: Uint8Array,
  taken: Uint8Array,
  budget: SpatialBudget,
): number[] | undefined {
  const candidates = Array.from({ length: size * size }, (_, i) => i).sort(
    (a, b) => noise(seed ^ a) - noise(seed ^ b),
  );
  for (const center of [...centers, ...candidates]) {
    budget.spend();
    const [cx, cz] = cell(center, size);
    // A nominated shoreline cell can touch its dry landing on any side. Try all four
    // square nuclei containing it before considering a different location.
    let first: number[] | undefined;
    for (const [ox, oz] of [
      [0, 0],
      [-1, 0],
      [0, -1],
      [-1, -1],
    ] as const) {
      const a = cx + ox,
        b = cz + oz;
      if (a < 0 || b < 0 || a >= size - 1 || b >= size - 1) continue;
      const square = [b * size + a, b * size + a + 1, (b + 1) * size + a, (b + 1) * size + a + 1];
      if (square.every((i) => !dry[i] && !taken[i])) {
        first = square;
        break;
      }
    }
    if (!first) continue;
    const seen = new Set<number>(first),
      wet: number[] = [...first],
      frontier: number[] = [];
    const ratio = 0.72 + noise(seed) * 0.62;
    const score = (i: number) => {
      const [a, b] = cell(i, size);
      return (a - cx) ** 2 * ratio + (b - cz) ** 2 / ratio + field(a, b, 3.3, seed) * 7;
    };
    const expand = (i: number) => {
      const [a, b] = cell(i, size);
      for (const [dx, dz] of directions) {
        const j = address(a + dx, b + dz, size);
        if (j >= 0 && !dry[j] && !taken[j] && !seen.has(j)) {
          seen.add(j);
          frontier.push(j);
        }
      }
    };
    first.forEach(expand);
    while (wet.length < targetArea && frontier.length) {
      budget.spend(frontier.length);
      let k = 0,
        best = Infinity;
      for (let j = 0; j < frontier.length; j++) {
        const s = score(frontier[j] ?? 0);
        if (s < best) {
          k = j;
          best = s;
        }
      }
      const [next] = frontier.splice(k, 1);
      if (next === undefined) break;
      wet.push(next);
      expand(next);
    }
    return wet;
  }
  return undefined;
}

/** @param r - Resolved terrain quantities and bound stock. @param paint - Authoritative per-cell data.
 * @param trial - Deterministic alternative index. @param budget - Shared charge.
 * @param extents - Measured physical stock. @param landscape - Optional signed field.
 * @returns Owned height, density and wet coverage plus independently readable topology. */
export function makeTerrain(
  r: SiteRequest,
  paint: readonly Paint[],
  trial: number,
  budget: SpatialBudget,
  extents?: PreparedExtents,
  landscape?: SiteGroundProvider,
): Terrain | undefined {
  const { size } = r,
    count = size * size,
    seed = terrainWord(r, trial);
  budget.spend(count);
  const dry = new Uint8Array(count),
    wet = new Uint8Array(count),
    streams = new Uint8Array(count),
    basins = new Uint8Array(count);
  const ports: number[] = [];
  for (let i = 0; i < count; i++) {
    const p = paint[i] ?? {};
    if (p.water === 0 || (p.height ?? 0) * r.relief > 0 || requiresCover(p)) dry[i] = 1;
    if ((p.water ?? 0) > 0) wet[i] = 1;
  }
  // Every quarter-turn contains this inscribed square. A narrow rectangular pin retains its
  // alternative orientations instead of permanently clearing its original orientation's corners.
  for (const item of [...r.items].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (!item.pin) continue;
    const [x, z] = item.pin;
    if (item.support === "water") {
      ports.push(z * size + x);
      // A pinned floating body may bind an outward dry access station. Protect a candidate
      // landing while generating free water, so an otherwise feasible shore does not drown
      // the fixed hull on all four sides. A later variant reopens the orientation decision.
      if (
        item.entrance ||
        r.links.some((l) => l.kind === "connect" && (l.from === item.id || l.to === item.id))
      ) {
        const start = Math.floor(noise(seed ^ (z * size + x)) * 4);
        for (let k = 0; k < 4; k++) {
          const [dx, dz] = directions[(start + k) % 4] ?? [0, 1],
            reach = (item.depth + 1) / 2;
          const i = address(x + dx * reach, z + dz * reach, size),
            p = paint[i];
          if (
            i < 0 ||
            !p ||
            (p.water ?? 0) > 0 ||
            (p.exclude ?? 0) > 0 ||
            requiresCover(p) ||
            (p.height ?? 0) * r.relief > 0
          )
            continue;
          dry[i] = 1;
          break;
        }
      }
      continue;
    }
    const half = (Math.min(item.width, item.depth) - 1) / 2;
    for (let dz = -half; dz <= half; dz++)
      for (let dx = -half; dx <= half; dx++) {
        const i = address(x + dx, z + dz, size);
        if (i >= 0) dry[i] = 1;
      }
  }
  protectContacts(
    r,
    trial,
    (i) => {
      dry[i] = 1;
    },
    extents,
  );
  const rivers: Cell[][] = [],
    lakes: Cell[][] = [];
  let relief: Float64Array | undefined;
  if (landscape?.drainage && r.rivers && r.relief) {
    // One immutable elevation buffer shared by all candidate reaches.
    budget.spend(9 * count);
    relief = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      const [x, z] = cell(i, size);
      relief[i] = readGround(landscape, r, seed, x, z, Infinity).y / r.relief;
    }
  }
  // Each transport scope contributes a waypoint to the same watercourse.
  // These are search hints only: actual transverse landings are proved later.
  const reaches = r.crossings ? crossingScopes(r) : [];
  for (let k = 0; k < r.rivers; k++) {
    const river = r.features?.filter((f) => f.kind === "river")[k];
    const anchors = contactAnchors(r, river?.id, trial, (i) => !dry[i] && !streams[i], budget);
    const guides = reaches
      .filter((c) => c.ordinal === k && c.id !== river?.id)
      .map(({ id, allowedCells }) => ({ allowedCells, crossing: true, lane: itemKey(id, seed) }));
    // Preserve both the exact old random lane and its order relative to pinned contacts.
    if (river?.allowedCells)
      guides.unshift({
        allowedCells: river.allowedCells,
        crossing: !!river.crossing,
        lane: seed ^ Math.imul(k + 1, 0x9751),
      });
    const independent: ChannelGuide[] = [];
    for (const { allowedCells, crossing, lane } of guides) {
      const scope = new Set(allowedCells);
      budget.spend(scope.size);
      // Guide the actual routed stream, rather than painting disconnected blue cells.
      // A span needs room on both sides. Do not force a particular bank height or seat
      // here; grade and bearing checks still belong to the reversible road search.
      const candidates = allowedCells.filter((i) => {
        if (dry[i] || streams[i]) return false;
        if (!crossing) return true;
        const p = paint[i];
        if (p?.exclude || p?.road === 0) return false;
        const [x, z] = cell(i, size);
        return (
          (scope.has(address(x - 1, z, size)) && scope.has(address(x + 1, z, size))) ||
          (scope.has(address(x, z - 1, size)) && scope.has(address(x, z + 1, size)))
        );
      });
      if (!candidates.length) return;
      if (guides.length > 1) independent.push({ scope, candidates, lane });
      else if (!anchors.some((i) => scope.has(i))) {
        const pick = candidates[Math.floor(noise(lane) * candidates.length)];
        if (pick === undefined) return;
        anchors.push(pick);
      }
    }
    if (independent.length && !guideChannel(size, dry, streams, anchors, independent, budget))
      return;
    const path = channel(size, seed, k, r.rivers, dry, streams, anchors, budget, relief);
    if (!path) return;
    path.forEach((i) => {
      streams[i] = 1;
      wet[i] = 1;
    });
    rivers.push(path.map((i) => cell(i, size)));
  }
  const waterStockArea = r.items
    .filter((i) => i.support === "water")
    .reduce((sum, i) => sum + i.width * i.depth, 0);
  for (let k = 0; k < r.lakes; k++) {
    const area = Math.min(
      Math.floor(count * 0.24),
      Math.max(5, Math.round(count * (0.035 + noise(seed + k) * 0.026)), waterStockArea * 2),
    );
    const lake = r.features?.filter((f) => f.kind === "lake")[k];
    let forbidden = dry;
    if (lake?.allowedCells) {
      budget.spend(count);
      forbidden = new Uint8Array(count).fill(1);
      for (const i of lake.allowedCells) forbidden[i] = dry[i] ?? 1;
    }
    const patch = basin(
      size,
      seed ^ ((k + 1) * 21871),
      [
        ...contactAnchors(r, lake?.id, trial, (i) => !forbidden[i] && !basins[i], budget),
        ...ports.filter((i) => !wet[i]),
      ],
      area,
      forbidden,
      basins,
      budget,
    );
    if (!patch) return;
    patch.forEach((i) => {
      basins[i] = 1;
      wet[i] = 1;
    });
    lakes.push(patch.map((i) => cell(i, size)));
  }
  // A four-neighbour distance transform gently lowers the shore where the survey is unpainted.
  const coast = new Int16Array(count).fill(size * 2),
    queue: number[] = [];
  for (let i = 0; i < count; i++)
    if (wet[i]) {
      coast[i] = 0;
      queue.push(i);
    }
  const hasShore = queue.length > 0;
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q] ?? 0,
      [x, z] = cell(i, size),
      d = (coast[i] ?? 0) + 1;
    for (const [dx, dz] of directions) {
      const j = address(x + dx, z + dz, size);
      if (j >= 0 && d < (coast[j] ?? 0)) {
        coast[j] = d;
        queue.push(j);
      }
    }
  }
  // Historical shelf: leave space for the deck approach on either bank. A dry bearing
  // and a level hub leave a shorter rim-to-rim run. Let free heights
  // rise by half that admissible step per inland station. Explicit
  // elevation samples remain exact even when they make a route infeasible.
  const inlandRise = roadRise(r.cellSize, false, false);
  const shoreCeiling = (i: number) =>
    hasShore
      ? siteBridgeLiftM - sitePathLiftM + Math.max(0, (coast[i] ?? 0) - 1) * (inlandRise / 2)
      : Infinity;
  // Nine four-corner relief and weather bands. Charge in one bounded
  // batch before visiting any station, never inside an unbounded callback.
  if (landscape) budget.spend(9 * count);
  const tiles: Tile[] = [];
  for (let i = 0; i < count; i++) {
    const [x, z] = cell(i, size),
      p = paint[i] ?? {},
      water = !!wet[i],
      clear = water || (p.clear ?? 0) > 0;
    const natural = fieldProposal(
      landscape,
      r,
      seed,
      x,
      z,
      hasShore ? Number(coast[i]) : Infinity,
      shoreCeiling(i),
    );
    const { canopy, crags } = natural;
    const y = p.height === undefined ? natural.y : r.relief * p.height;
    let vegetation = clear ? 0 : (p.forest ?? natural.vegetation);
    let rock = clear ? 0 : (p.rock ?? natural.rock);
    if (p.clear === 0 && vegetation === 0 && rock === 0) {
      // Only fill an unpainted channel. Prefer the local field with the greater density
      // available from the landscape parameters. Hard cover can also mark a bare landscape.
      const forestWeight = p.forest === undefined ? (1 + canopy) / 2 : 0;
      const rockWeight = p.rock === undefined ? (1 + crags) / 2 : 0;
      const forestDensity = forestWeight * Math.min(1, 2.3 * r.vegetation);
      const rockDensity = rockWeight * Math.min(1, r.relief / 9);
      if (forestDensity > 0 || rockDensity > 0) {
        if (forestDensity >= rockDensity) vegetation = forestDensity;
        else rock = rockDensity;
      } else if (forestWeight >= rockWeight) vegetation = forestWeight;
      else rock = rockWeight;
    }
    tiles.push({
      y: water ? 0 : y,
      water,
      road: false,
      bridge: false,
      excluded: (p.exclude ?? 0) > 0,
      vegetation,
      rock,
    });
  }
  return { tiles, rivers, lakes, ...(landscape && { landing: freeLanding(r, hasShore) }) };
}
