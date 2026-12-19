import { buildingContact } from "./building-contact";
import { gymPlan } from "@scenurgy/buildings-pack/commercial/gym";
import { marketPlan } from "@scenurgy/buildings-pack/commercial/passage";
import type { Bounds, Instance, ProjectedMesh } from "@scenurgy/generation-pack";
import type { GroundBlock } from "./contact";
import { fuelContact } from "./fuel-contact";
import { returnedBlockContact } from "./returned-block-contact";
import { walkUpContact, type WalkUpTread } from "./walk-up-contact";
import { pitch } from "./surface";

type Placed = Instance & { readonly contact?: Readonly<{ kind: "breakaway"; speed: number }> };

/** Local bounds of a shared template. No mesh or texture is retained in
 * this value, and a WeakMap entry may disappear when its last packet retires. */
class Envelope {
  west = Infinity;
  east = -Infinity;
  low = Infinity;
  high = -Infinity;
  south = Infinity;
  north = -Infinity;
  /** Measured only for mixed-use street shells. Undefined means unsurveyed. */
  streetFace?: number;
  /** @param x - Local right. @param y - Local up. @param z - Local forward. */
  include(x: number, y: number, z: number) {
    this.west = Math.min(this.west, x);
    this.east = Math.max(this.east, x);
    this.low = Math.min(this.low, y);
    this.high = Math.max(this.high, y);
    this.south = Math.min(this.south, z);
    this.north = Math.max(this.north, z);
  }
  /** @param item - Placed pivot. @param id - Stable occurrence or bridge submember.
   * @param rotation - Additional local yaw of a bridge beam.
   * @returns Solid with its actual offset, even on rotated asymmetric stock. */
  at(item: Placed, id = item.id, rotation = 0): GroundBlock {
    const dx = (this.west + this.east) / 2,
      dz = (this.south + this.north) / 2;
    const yaw = item.yaw + rotation,
      c = Math.cos(yaw),
      s = Math.sin(yaw);
    const contact = item.contact;
    return {
      id,
      yaw,
      x: item.at.x + dx * c + dz * s,
      z: item.at.z - dx * s + dz * c,
      halfWidth: Math.max(0.025, (this.east - this.west) / 2),
      halfLength: Math.max(0.025, (this.north - this.south) / 2),
      yMin: this.low + item.at.y,
      yMax: this.high + item.at.y,
      ...(id === item.id &&
        contact?.kind === "breakaway" &&
        Number.isFinite(contact.speed) &&
        contact.speed > 0 && { breakSpeed: contact.speed }),
    };
  }
}

export type EnvelopeCache = WeakMap<Instance["meshes"], Envelope>;

/** @param item - Native bridge. @param mesh - Batch of individual upright or rail prisms.
 * Treating one batched mesh as a single solid would block both the through
 * lane under the interchange and the road over it. RouteSkin's top EF edge
 * follows the member axis. Upright shafts retain the local XZ orientation. */
function* bridge(item: Instance, mesh: ProjectedMesh): Generator<GroundBlock | undefined> {
  const { positions: p, indices: i } = mesh;
  const rail = mesh.material === "routes:parapet";
  if (!rail && mesh.material !== "routes:shaft") return;
  for (const { part, firstIndex, indexCount } of mesh.surfaces ?? []) {
    const a = Number(i[firstIndex]) * 3,
      b = Number(i[firstIndex + 1]) * 3;
    const yaw = Math.atan2(Number(p[b]) - Number(p[a]), Number(p[b + 2]) - Number(p[a + 2]));
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      extent = new Envelope();
    for (let k = 0; k < indexCount; k++) {
      if (k && k % 3072 === 0) yield undefined;
      const j = 3 * Number(i[firstIndex + k]);
      const x = Number(p[j]),
        z = Number(p[j + 2]);
      extent.include(x * c - z * s, Number(p[j + 1]), x * s + z * c);
    }
    yield extent.at(item, JSON.stringify([item.id, part, firstIndex]), yaw);
  }
}

// First continuous walking clearance in asset metres. The lowest entry
// canopy sits above this line even at minimum floor height.
const headroom = 2.15;

/** @param item - One exterior block with a pair of street thresholds.
 * @returns The most projecting ground-level member in front of the shell.
 * Include whole triangles straddling head height, not just low vertices:
 * a raked wall, exterior pier or an inclined brace must stay solid. */
function* streetFace(item: Placed): Generator<undefined, number> {
  let face = -Infinity,
    left = 1024;
  for (const { positions: p, indices: t } of item.meshes) {
    for (let k = 0; k < t.length; k += 3) {
      const a = 3 * Number(t[k]),
        b = 3 * Number(t[k + 1]),
        c = 3 * Number(t[k + 2]);
      if (Math.min(Number(p[a + 1]), Number(p[b + 1]), Number(p[c + 1])) <= headroom)
        face = Math.max(face, Number(p[a + 2]), Number(p[b + 2]), Number(p[c + 2]));
      if (--left === 0) {
        left = 1024;
        yield undefined;
      }
    }
  }
  return face;
}

/** @param item - Apartment occurrence.
 * @param key - Stable component identifier; undefined retains the body owner.
 * @param min - Local corner, in metres. @param max - Opposing local corner.
 * @returns Native-oriented obstruction clipped only within its proven bounds. */
function stripBlock(
  item: Placed,
  key: string | undefined,
  min: readonly [number, number, number],
  max: readonly [number, number, number],
): GroundBlock {
  const segment = new Envelope();
  segment.include(...min);
  segment.include(...max);
  return segment.at(item, key === undefined ? item.id : JSON.stringify([item.id, "walk-up", key]));
}

/** @param item - Installed stair owner. @param stair - True measured, grade-rooted prism.
 * @returns Solid to vehicles/camera, and a riser to the bounded pedestrian walker. */
function stairBlock(item: Placed, stair: WalkUpTread): GroundBlock {
  const ext = new Envelope();
  ext.include(...stair.min);
  ext.include(...stair.max);
  return { ...ext.at(item, JSON.stringify([item.id, stair.id])), walkTread: true };
}

/** @param item - Single installed occurrence. @param cache - Template measurements.
 * @returns A stream of proxy boxes, with undefined yielding a staging budget checkpoint.
 * The tree's root/trunk, not foliage, owns clearance at vehicle height. */
export function* obstacles(item: Placed, cache: EnvelopeCache): Generator<GroundBlock | undefined> {
  const stock=yield* buildingContact(item);
  if(stock){
    yield* stock;
    return;
  }
  switch (item.classId) {
    case "terrain":
    case "water":
    case "cave":
    case "grass":
    case "flower":
    case "shrub":
    case "public-paving":
    case "entry-apron":
    case "survey":
      return;
    case "bridge":
    case "road":
    case "junction":
    case "interchange":
      for (const mesh of item.meshes) yield* bridge(item, mesh);
      return;
    case "commercial": {
      // A shifted low wing leaves a real forecourt in the elbow. No
      // invisible extension across the forecourt or under the awning.
      const gym = item.providerId === "buildings.commercial" && item.params && gymPlan(item.params);
      if (gym) {
        for (const b of [gym.hall, gym.lobby]) {
          const extent = new Envelope();
          extent.include(b.x - b.width / 2, 0, b.z - b.depth / 2);
          extent.include(b.x + b.width / 2, b === gym.hall ? gym.top : b.height, b.z + b.depth / 2);
          yield extent.at(item, b === gym.hall ? item.id : JSON.stringify([item.id, "clubhouse"]));
        }
        return;
      }
      // Use the same four trading banks as the builder. One bounding box
      // for an open shelter creates invisible walls across both streets.
      // The overhead proxy is above head level and admits normal walkers.
      const plan =
        item.providerId === "buildings.commercial" && item.params && marketPlan(item.params);
      if (!plan) break;
      for (const [i, row] of plan.rows.entries()) {
        const bank = new Envelope();
        bank.include(row.x - row.width / 2, 0, row.z - row.depth / 2);
        bank.include(row.x + row.width / 2, plan.eave, row.z + row.depth / 2);
        yield bank.at(item, JSON.stringify([item.id, "row", i]));
      }
      const cover = new Envelope();
      cover.include(-plan.width / 2, plan.eave - 0.8, -plan.depth / 2);
      cover.include(plan.width / 2, plan.top + 0.2, plan.depth / 2);
      yield cover.at(item, JSON.stringify([item.id, "cover"]));
      return;
    }
    case "filling-station": {
      const fit = fuelContact(item);
      if (!fit) break;
      for (const { key, min, max } of fit.boxes) {
        const extent = new Envelope();
        extent.include(...min);
        extent.include(...max);
        yield extent.at(item, JSON.stringify([item.id, "fuel", key]));
      }
      return;
    }
    case "tree": {
      const r = item.params?.trunkRadius,
        height = item.params?.height;
      if (typeof r === "number" && r > 0 && Number.isFinite(r)) {
        const extent = new Envelope();
        extent.include(-r, 0, -r);
        extent.include(
          r,
          typeof height === "number" && height > 0 && Number.isFinite(height) ? height : 3,
          r,
        );
        yield extent.at(item);
        return;
      }
      break;
    }
  }
  const returnContact = yield* returnedBlockContact(item);
  // Preserve the existing street flight/solid policy, but apply it to
  // the measured street bar rather than to the whole L-shaped premise.
  // The two returning solids remain conservative on all three axes.
  let extent: Envelope | undefined;
  if (returnContact) {
    for (const k of ["corner", "wing"] as const) {
      const shaped = new Envelope();
      shaped.include(...returnContact[k].min);
      shaped.include(...returnContact[k].max);
      yield shaped.at(item, JSON.stringify([item.id, "return", k]));
    }
    extent = new Envelope();
    extent.include(...returnContact.street.min);
    extent.include(...returnContact.street.max);
  } else extent = cache.get(item.meshes);
  if (!extent) {
    extent = new Envelope();
    let remaining = 2048;
    for (const { positions: p } of item.meshes)
      for (let i = 0; i < p.length; i += 3) {
        extent.include(Number(p[i]), Number(p[i + 1]), Number(p[i + 2]));
        if (--remaining === 0) {
          remaining = 2048;
          yield undefined;
        }
      }
    if (
      !Number.isFinite(
        extent.low + extent.high + extent.south + extent.north + extent.west + extent.east,
      )
    )
      throw RangeError("Invalid drive proxy.");
    cache.set(item.meshes, extent);
  }
  const porch = yield* walkUpContact(item);
  if (porch?.mode === "strips" && porch.strips.every(s =>
      s.minX > extent.west && s.maxX < extent.east && s.lowFront > extent.south &&
      s.lowFront < extent.north && s.cut < extent.high)) {
    // All unmeasured frontage remains occupied. Partition the old OBB in X,
    // carve only on the physically measured outward side of each flight,
    // and retain the solid shell and overhead envelope on both elevations.
    let x = extent.west;
    for (const s of porch.strips) {
      yield stripBlock(item, x === extent.west ? undefined : s.id + ".shoulder",
        [x, extent.low, extent.south], [s.minX, extent.high, extent.north]);
      yield stripBlock(item, s.id + ".body",
        [s.minX, extent.low, s.outward === -1 ? s.lowFront : extent.south],
        [s.maxX, s.cut, s.outward === -1 ? extent.north : s.lowFront]);
      yield stripBlock(item, s.id + ".overhead",
        [s.minX, s.cut, extent.south], [s.maxX, extent.high, extent.north]);
      x = s.maxX;
    }
    yield stripBlock(item, "right",
      [x, extent.low, extent.south], [extent.east, extent.high, extent.north]);
    for (const stairs of porch.byMesh.values()) for (const stair of stairs) yield stairBlock(item, stair);
    return;
  }
  if (porch?.mode === "continuous" && extent.south < porch.lowFront && extent.high > porch.cut) {
    const base = new Envelope(), upper = porch.highFront > porch.lowFront + 0.0001;
    base.include(extent.west, extent.low, extent.south);
    base.include(extent.east, upper ? porch.cut : extent.high, porch.lowFront);
    yield base.at(item);
    if (upper) {
      const overhang = new Envelope();
      overhang.include(extent.west, porch.cut, extent.south);
      overhang.include(extent.east, extent.high, porch.highFront);
      yield overhang.at(item, JSON.stringify([item.id, "overhang"]));
    }
    for (const stairs of porch.byMesh.values()) for (const stair of stairs) yield stairBlock(item, stair);
    return;
  }
  const p = item.params;
  if (
    item.classId === "apartment" &&
    item.providerId === "buildings.apartments" &&
    p?.interior === false &&
    Number(p.guestFloors) > 0 &&
    p.sections === 1 &&
    p.annex === "none" &&
    (p.footprint === "bar" || p.footprint === "soft") &&
    extent.low <= 0 &&
    extent.high > headroom
  ) {
    // The public address faces +Z. Do not relax the side or back walls,
    // nor let a tall vehicle drive through the balcony or canopy above it.
    const face = extent.streetFace ?? (extent.streetFace = yield* streetFace(item));
    if (face > extent.south && face < extent.north - 0.05) {
      const base = new Envelope();
      base.include(extent.west, extent.low, extent.south);
      base.include(extent.east, headroom, face);
      yield base.at(item);
      yield {
        ...extent.at(item, JSON.stringify([item.id, "overhang"])),
        yMin: item.at.y + headroom,
      };
      return;
    }
  }
  yield extent.at(item);
}

interface Occupant {
  body: GroundBlock;
  west: number;
  south: number;
  rx: number;
  rz: number;
}

/** Same cell convention as terrain. Object shape stays an OBB for the
 * solver; only the cell reservation uses an axis-aligned enclosure. */
export class BlockGrid {
  private readonly size: number;
  private readonly cells: Occupant[][];
  count = 0;
  private references = 0;
  /** @param bounds - Foreground window in global metres. */
  constructor(private readonly bounds: Bounds) {
    this.size = (bounds.max.x - bounds.min.x) / pitch;
    this.cells = Array.from({ length: this.size * this.size }, () => []);
  }

  /** @param body - Occurrence proxy; never allocate bins beyond the live frame. */
  add(body: GroundBlock) {
    // A zero-height decal or horizontal sheet cannot be a Havok box.
    if (!(body.yMax > body.yMin)) return;
    const c = Math.abs(Math.cos(body.yaw)),
      s = Math.abs(Math.sin(body.yaw));
    const rx = c * body.halfWidth + s * body.halfLength,
      rz = s * body.halfWidth + c * body.halfLength;
    const x = body.x - this.bounds.min.x,
      z = body.z - this.bounds.min.z;
    const west = Math.max(0, Math.floor((x - rx) / pitch)),
      east = Math.min(this.size - 1, Math.floor((x + rx) / pitch));
    const south = Math.max(0, Math.floor((z - rz) / pitch)),
      north = Math.min(this.size - 1, Math.floor((z + rz) / pitch));
    if (west > east || south > north) return;
    this.references += (east - west + 1) * (north - south + 1);
    if (++this.count > 16_384 || this.references > 98_304)
      throw RangeError("Drive obstacle budget exceeded.");
    const entry = { body, west, south, rx, rz };
    for (let row = south; row <= north; row++)
      for (let col = west; col <= east; col++) this.cells[row * this.size + col]?.push(entry);
  }

  /** @param id - Exact occurrence to remove before installing a verified remnant.
   * @returns Detached bins with shared immutable entries. Counting the first
   * southwest reference recovers the member count without a duplicate-id set.
   * This avoids a new triangle/contact survey of unrelated city blocks. */
  *withoutBuilding(id: string): Generator<void, BlockGrid> {
    const next = new BlockGrid(this.bounds);
    for (const [i, cell] of this.cells.entries()) {
      if (!(i % 128)) yield;
      const out = next.cells[i];
      if (!out) throw Error("Inconsistent contact grid");
      for (const entry of cell) {
        if ("building" in entry.body && entry.body.building === id) continue;
        out.push(entry);
        next.references++;
        if (entry.south * this.size + entry.west === i) next.count++;
      }
    }
    return next;
  }

  /** @param x - Global X. @param z - Global Z. @param radius - Local reach.
   * @param removed - Session-local knocked down occurrences. @param visit - Read-only callback.
   * @param includeSheets - Only projectile sweeps can test the actual triangle pair.
   * Emit from the southwest bin of the query/body intersection only. This
   * avoids a new Set or traversal stamp on every physics/camera query. */
  nearby(
    x: number,
    z: number,
    radius: number,
    removed: ReadonlySet<string>,
    visit: (body: GroundBlock) => void,
    includeSheets = false,
  ) {
    if (!(radius >= 0) || !Number.isFinite(x + z + radius)) return;
    const x0 = x - this.bounds.min.x,
      z0 = z - this.bounds.min.z;
    const west = Math.max(0, Math.floor((x0 - radius) / pitch)),
      east = Math.min(this.size - 1, Math.floor((x0 + radius) / pitch));
    const south = Math.max(0, Math.floor((z0 - radius) / pitch)),
      north = Math.min(this.size - 1, Math.floor((z0 + radius) / pitch));
    for (let row = south; row <= north; row++)
      for (let col = west; col <= east; col++) {
        for (const entry of this.cells[row * this.size + col] ?? []) {
          if (col !== Math.max(west, entry.west) || row !== Math.max(south, entry.south)) continue;
          const b = entry.body;
          if (
            (includeSheets || !b.pane) &&
            Math.abs(x - b.x) <= radius + entry.rx &&
            Math.abs(z - b.z) <= radius + entry.rz &&
            !removed.has(b.id)
          )
            visit(b);
        }
      }
  }
}
