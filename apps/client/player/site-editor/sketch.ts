import { ContractFault, parseLocalId } from "@scenurgy/contracts";
import type {
  Cell,
  SiteLayer,
  SketchLink,
  SiteSample,
  SiteSketch,
  SketchItem,
} from "@scenurgy/settlement-pack";

/** @param count - Measured area or grid distance in whole cells.
 * @returns Human-readable units shared by proposal, editor and retained evidence. */
export function cellMeasure(count: number) {
  return String(count) + (count === 1 ? " cell" : " cells");
}

export const layers = {
  water: "Water",
  forest: "Forest",
  rock: "Stone",
  road: "Road",
  height: "Elevation",
  clear: "Clearing",
  exclude: "Exclusion",
} satisfies Record<SiteLayer, string>;
/** @param layer - A map tool. @returns Whether only explicit presence/absence is legal. */
export const binaryLayer = (layer: Brush) =>
  layer === "water" || layer === "road" || layer === "exclude" || layer === "clear";
export const relations = {
  connect: "Walkable route",
  servedBy: "Served by",
  near: "Within distance",
  apart: "At least apart",
  west: "West of",
  north: "North of",
} satisfies Record<SketchLink["kind"], string>;

/** @returns Editable example data. Pins mark only two named roles. The solver selects other
 * locations, supplies each functional goal and finds the crossing from the explicit link. */
export function initialSketch(): SiteSketch {
  const samples: SiteSample[] = [];
  for (let z = 0; z < 25; z++) {
    const x = 12 + Math.round(2 * Math.sin(z / 4));
    samples.push({ at: [x, z], layer: "water", value: 1 });
    if (z > 0) {
      const previous = 12 + Math.round(2 * Math.sin((z - 1) / 4));
      if (previous !== x) samples.push({ at: [previous, z], layer: "water", value: 1 });
    }
  }
  for (const [x, z, radius] of [
    [5, 5, 2],
    [19, 20, 2],
  ] as const)
    for (let dz = -radius; dz <= radius; dz++)
      for (let dx = -radius; dx <= radius; dx++)
        if (dx * dx + dz * dz <= radius * radius)
          samples.push({ at: [x + dx, z + dz], layer: "forest", value: 0.8 });
  return {
    size: 25,
    cellSize: 4,
    relief: 3,
    vegetation: 0.18,
    rivers: 0,
    lakes: 0,
    style: { period: 0.2, richness: 0.58, hue: 28 },
    samples,
    items: [
      { id: "wayhouse", form: "shelter", pin: [6, 12] },
      { id: "market", form: "trade", pin: [18, 10] },
      { id: "meeting", form: "rest" },
    ],
    links: [{ from: "wayhouse", to: "market", kind: "connect", distance: 1 }],
  };
}

export type Brush = SiteLayer | "erase" | "pin" | "region";
/** Detached edits use integer cells. One stroke can carry multiple layer facts at a position. */
export const cellKey = (at: Cell): string => at.join(",");

/** @param a - First selected cell. @param b - Opposite corner, in any drag direction.
 * @returns Inclusive rectangular bounds in the same survey frame as the authored role. */
export function cellBounds(a: Cell, b: Cell): readonly [number, number, number, number] {
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
}

/** @param from - Previously observed cell. @param to - Next sampled pointer cell.
 * @returns A face-connected stroke between cell centres. Compare exact integer multiples of
 * the next X/Z boundary times. When a line crosses a corner exactly, a canonical orientation
 * chooses one cardinal neighbour so painting a diagonal path in reverse marks the same cells. */
export function lineCells(from: Cell, to: Cell): Cell[] {
  const reverse = from[0] > to[0] || (from[0] === to[0] && from[1] > to[1]);
  const [a, b] = reverse ? [to, from] : [from, to];
  let [x, z] = a;
  const dx = b[0] - x,
    dz = Math.abs(b[1] - z),
    directionZ = Math.sign(b[1] - z);
  const cells: Cell[] = [[x, z]];
  while (x !== b[0] || z !== b[1]) {
    const nextX = (2 * (x - a[0]) + 1) * dz,
      nextZ = (2 * Math.abs(z - a[1]) + 1) * dx;
    if (z === b[1] || (x !== b[0] && nextX <= nextZ)) x++;
    else z += directionZ;
    cells.push([x, z]);
  }
  return reverse ? cells.reverse() : cells;
}

/** @param sketch - Current authoring draft. @param cells - Exact touched coordinates.
 * @param brush - Painted semantic layer, or explicit removal of all samples at these cells.
 * @param value - Strength in [0,1]. Returns the same draft for a no-op. Independent layers
 * at the same cell coexist. Erasing data restores unknown; zero is an explicit sample. */
export function paintSketch(
  sketch: SiteSketch,
  cells: ReadonlyMap<string, Cell>,
  brush: Exclude<Brush, "pin" | "region">,
  value: number,
): SiteSketch {
  const pending = new Map(cells);
  const samples = sketch.samples.filter((s) => {
    const key = cellKey(s.at);
    if (!cells.has(key) || (brush !== "erase" && s.layer !== brush)) return true;
    if (s.layer === brush && s.value === value) {
      pending.delete(key);
      return true;
    }
    return false;
  });
  if (brush !== "erase")
    for (const at of pending.values()) samples.push({ at, layer: brush, value });
  if (samples.length > 4096) throw Error("The plan can hold up to 4,096 painted samples.");
  const changed =
    samples.length !== sketch.samples.length || (brush !== "erase" && pending.size > 0);
  return changed ? { ...sketch, samples } : sketch;
}

/** @param sketch - Current draft. @param id - User-entered local name or empty for automatic names.
 * @param form - User-selected service or stock. @param quantity - Number of independent roles.
 * @returns New roles with stable names. Colliding explicit names fail before changing the draft. */
export function addItems(
  sketch: SiteSketch,
  id: string,
  form: SketchItem["form"],
  quantity: number,
): SiteSketch {
  const used = new Set(sketch.items.map((item) => item.id));
  if (!Number.isInteger(quantity) || quantity < 1 || used.size + quantity > 80)
    throw Error("Choose a positive quantity within the 80-object limit.");
  const items = [...sketch.items];
  let sequence = 1;
  for (let i = 0; i < quantity; i++) {
    let name = id && quantity === 1 ? id : "";
    if (!name && id) name = id + "-" + String(i + 1);
    if (!name)
      do {
        // Qualified package symbols may contain a namespace delimiter and exceed the local
        // identifier budget. Preserve a readable prefix and probe against existing names.
        name = form.replace(":", ".").slice(0, 116) + "-" + String(sequence++);
      } while (used.has(name));
    parseLocalId(name, "/roles");
    if (used.has(name)) throw Error("An object named " + name + " already exists.");
    used.add(name);
    items.push({ id: name, form });
  }
  return { ...sketch, items };
}

/** @param sketch - The local draft, including already declared region geometry.
 * @param id - Optional name passed to the ordinary role allocator, never a durable ID.
 * @param form - Installed object or functional type selected by the authoring surface.
 * @param regions - Distinct requested region identities, not polygons or position overrides.
 * @param path - Source field for a scoped validation fault.
 * @returns One new role per selected polygon in declaration order. The caller attaches
 * the same quantitative predicate to each role; the World chooses every group member.
 * Selection order cannot rename roles because scope order comes from the map. */
export function addScopedPopulationRoles(
  sketch: SiteSketch,
  id: string,
  form: SketchItem["form"],
  regions: readonly string[],
  path: string,
): SiteSketch {
  const selected = new Set(regions);
  const scopes = (sketch.zones ?? []).filter(({ id }) => selected.has(id));
  if (!scopes.length || scopes.length !== regions.length || selected.size !== regions.length)
    throw new ContractFault("InvalidRequirement", path, "Choose distinct existing regions");
  const added = addItems(sketch, id, form, scopes.length);
  return {
    ...added,
    items: added.items.map((item, index) => {
      const region = scopes[index - sketch.items.length];
      return region ? { ...item, zones: [region.id] } : item;
    }),
  };
}

/** @param sketch - Current draft. @param size - New square dimension in cells.
 * @returns A resized draft, or a diagnostic if it would silently crop a pin, region or layer. */
export function resizeSketch(sketch: SiteSketch, size: number): SiteSketch {
  const outside = ([x, z]: Cell) => x >= size || z >= size;
  if (
    sketch.samples.some((s) => outside(s.at)) ||
    sketch.courses?.some((c) => c.vertices.some(outside)) ||
    sketch.zones?.some((p) => p.vertices.some(([x, z]) => x > size || z > size)) ||
    sketch.items.some(
      (i) => (i.pin && outside(i.pin)) || (i.region && outside([i.region[2], i.region[3]])),
    )
  )
    throw Error("Move or erase marks outside the smaller grid first.");
  return { ...sketch, size };
}
