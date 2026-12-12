import { expect, it } from "vitest";
import { applyPose, composePoses, rotateVector } from "@scenurgy/asset-sdk";
import type { AssetConstruction, AttachmentPort, BuiltAsset, LocalPose } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { budget, fixture } from "./apartment-fixture";
import { axisHit, draws, extents, triangleCount, type Draw } from "./starship-probes";

// An occupied L puts two different outward normals in one recipe. Derive the
// measurements below from public dimensions, physical ports and actual mesh
// vertices. No production plan or facade helper predicts an expected hit.
const pins = {
  footprint: "ell",
  floors: 2,
  width: 18,
  depth: 14,
  storeyHeight: 3.15,
  doorWidth: 1.6,
  wallThickness: 0.31,
  apartmentsPerFloor: 2,
  roomsPerApartment: 1,
  interior: true,
  cladding: "concrete",
  panel: 0.74,
  gothic: 0.38,
  scifi: 0.15,
  glazing: 0.58,
  balconies: 0,
  loggias: 0,
  bayWindows: 0,
  mullions: 0.18,
  roof: "flat",
};

/** @param c - Prepared construction only, with no gallery overrides.
 * @returns Absolute poses and conservative collision envelopes in asset metres.
 * Checking whole boxes catches thin blockers between sample rays. A box's half
 * range on an axis is the sum of its three absolute half-edge projections.
 * These bounds are exact for the two orthogonal entrance orientations. */
function contacts(c: AssetConstruction) {
  const parts = new Map(c.parts.map((p) => [String(p.id), p]));
  const cache = new Map<string, LocalPose>();
  /** @param id - Local owner key. @returns Composed asset-space pose. */
  function frame(id: string): LocalPose {
    const saved = cache.get(id);
    if (saved) return saved;
    const part = parts.get(id);
    if (!part) throw Error("Missing apartment owner " + id);
    const result = part.parent ? composePoses(frame(part.parent), part.pose) : part.pose;
    cache.set(id, result);
    return result;
  }
  const boxes = c.colliders.flatMap((collider) => {
    if (collider.response !== "solid") return [];
    if (collider.shape.kind !== "box") throw Error("Unexpected apartment contact primitive");
    const { position, rotation } = composePoses(frame(collider.part), collider.pose);
    const [w, h, d] = collider.shape.size;
    const u = rotateVector([w / 2, 0, 0], rotation),
      v = rotateVector([0, h / 2, 0], rotation),
      r = rotateVector([0, 0, d / 2], rotation);
    /** @param i - Asset axis. @returns Half of the projected contact extent in metres. */
    const half = (i: 0 | 1 | 2) => Math.abs(u[i]) + Math.abs(v[i]) + Math.abs(r[i]);
    const radius: Vec3 = [half(0), half(1), half(2)];
    return [{ part: collider.part, position, radius }];
  });
  /** @param port - Ground access advertised by the occupied construction.
   * @returns Every solid that penetrates its clear volume. The closed-control
   * construction uses the original port as the measuring jig. Ignore contact
   * within a micrometre on a jamb, lintel, or finished walking surface. */
  function obstructions(port: AttachmentPort) {
    const bounds = port.clearance;
    if (!bounds) throw Error("Entry has no clearance");
    const pose = composePoses(frame(port.part), port.pose);
    const a = applyPose(bounds.min, pose),
      b = applyPose(bounds.max, pose);
    return boxes
      .filter(({ position, radius }) =>
        ([0, 1, 2] as const).every(
          (i) =>
            Math.abs(position[i] - (a[i] + b[i]) / 2) <
            radius[i] + Math.abs(a[i] - b[i]) / 2 - 1e-6,
        ),
      )
      .map((b) => b.part);
  }
  return { parts, frame, obstructions };
}

/** @param runs - Every draw, including possible blockers.
 * @param station - Ground port position in XYZ.
 * @param west - True for the quarter-turned return wing.
 * @returns Nearest surface on the shoulder-height ray, offset from the
 * central meeting stile so a closed door has an unambiguous first leaf. */
function entrance(runs: readonly Draw[], station: Vec3, west: boolean) {
  return west
    ? axisHit(runs, 1.46, station[2] + 0.16, 0, -1)
    : axisHit(runs, station[0] + 0.16, 1.46, 2, 1);
}

/** @param built - Registry-validated geometry at one level.
 * @returns Actual backing storage in bytes, counting aliased buffers once. */
function bytes(built: BuiltAsset) {
  const stores = new Set<ArrayBufferLike>();
  for (const g of built.geometry) {
    stores.add(g.indices.buffer).add(g.positions.buffer).add(g.normals.buffer);
    if (g.mapping.kind === "uv0") stores.add(g.mapping.uv.buffer);
  }
  return [...stores].reduce((sum, b) => sum + b.byteLength, 0);
}

it("picks apartment glazing and clears perpendicular entrances at three levels", async () => {
  const { prepare, build } = await fixture();
  const recipe = await prepare(pins),
    c = recipe.construction;
  const { parts, frame, obstructions } = contacts(c);
  const site = c.supports.find((p) => p.contract === "buildings:levelSite");
  if (!site) throw Error("Missing level-site support");
  expect(site).toMatchObject({ mode: "requiresSupport", required: true });
  // Two identical rectangles with two floors each require the documented
  // 5 kN per square metre allowance. The re-entrant corner contributes no load.
  expect(site.loadNewtons).toBeCloseTo(4 * pins.width * pins.depth * 5000);
  const ports = c.attachments.filter((p) => p.contract === "buildings:entry");
  expect(ports).toHaveLength(2);
  const probes = ports.map((port) => {
    expect(port.required).toBe(true);
    expect(port.clearance).toMatchObject({
      min: [-pins.doorWidth / 2, 0, -pins.wallThickness],
      max: [pins.doorWidth / 2, 2.25, 0.12],
    });
    expect(obstructions(port)).toEqual([]);
    const pose = composePoses(frame(port.part), port.pose);
    const normal = rotateVector([0, 0, 1], pose.rotation),
      west = normal[0] < -0.99;
    expect(normal[west ? 0 : 2]).toBeCloseTo(west ? -1 : 1);
    expect(pose.position[1]).toBeCloseTo(0);
    return { port, station: pose.position, west };
  });
  const front = probes.find((p) => !p.west);
  if (!front || !probes.some((p) => p.west)) throw Error("No perpendicular entrance pair");
  const handle = c.parts.find(
    (part) => part.type === "buildings:DoorHandle" && frame(part.id).position[2] > front.station[2],
  );
  if (!handle?.parent) throw Error("No individual handle in front of the street wall");
  expect(parts.get(handle.parent)?.type).toBe("buildings:DoorLeaf");
  const [pullX, pullY] = frame(handle.id).position;
  // Identify a pane by its physical role and world-facing position, away
  // from the folded doors. No reliance on allocation or mesh ordering.
  const pane = c.parts.find((p) => {
    if (p.type !== "buildings:WindowPane") return false;
    const [x, y, z] = frame(p.id).position;
    return (
      x > 2 * pins.doorWidth &&
      y > 0 &&
      y < pins.storeyHeight &&
      z > front.station[2] - pins.wallThickness
    );
  });
  if (!pane?.parent) throw Error("Missing ground-floor street glazing");
  const glass = c.slots.find((s) => s.part === pane.id);
  if (glass?.optical.kind !== "transmissive") throw Error("Missing transmissive window slot");
  expect(glass.substance).toBe("buildings:glass");
  expect(glass.optical.transmittance).toBeGreaterThan(0);
  expect(glass.optical.transmittance).toBeLessThan(1);
  expect(c.colliders.some((b) => b.part === pane.id && b.response === "solid")).toBe(true);
  expect(parts.get(pane.parent)?.type).toBe("buildings:Window");

  let previousTriangles = Infinity,
    previousBytes = Infinity;
  expect(c.lods.map((l) => l.level)).toEqual([0, 1, 2]);
  for (const lod of c.lods) {
    const built = await build(recipe, lod.level),
      runs = draws(recipe, built);
    const triangles = triangleCount(built),
      size = bytes(built);
    expect(triangles).toBeLessThan(previousTriangles);
    expect(size).toBeLessThan(previousBytes);
    previousTriangles = triangles;
    previousBytes = size;
    expect(triangles).toBeLessThanOrEqual(Math.min(budget.triangles, lod.maxTriangles));
    expect(size).toBeLessThanOrEqual(Math.min(budget.bytes, lod.maxBytes));
    expect(new Set(runs.map((r) => r.part))).toEqual(new Set(lod.exactParts));
    expect(lod.ports).toContain(site.id);
    // Omitted hardware cannot hide the parked leaf behind it at Far.
    const pull = axisHit(runs, pullX, pullY, 2, 1);
    if (lod.level === 2) expect(pull?.part).toBe(handle.parent);
    else expect(pull).toMatchObject({ part: handle.id, appearance: "buildings:finish.metal" });
    for (const { port, station, west } of probes) {
      expect(lod.ports).toContain(port.id);
      const hit = entrance(runs, station, west);
      // A wall or a visual-only cover across either aperture must fail.
      const depth = hit ? (west ? hit.height - station[0] : station[2] - hit.height) : Infinity;
      expect(depth).toBeGreaterThan(pins.wallThickness + 0.12);
      // Drop a ray 0.8 m inside the entrance to verify the ground landing.
      const floor = axisHit(
        runs,
        station[0] + (west ? 0.8 : 0.1),
        station[2] - (west ? 0.1 : 0.8),
        1,
        1,
        1.3,
      );
      expect(floor?.height).toBeCloseTo(0, 5);
      expect(parts.get(floor?.part ?? "")?.type).toBe("buildings:FloorSlab");
    }
    const paneRanges = runs.filter((s) => s.part === pane.id);
    const [left, right] = extents(paneRanges, 0),
      [base, top] = extents(paneRanges, 1);
    const [inner, outer] = extents(paneRanges, 2);
    // Off-centre interior samples avoid the mullion, perimeter frame and
    // upper transom. Both rays include every competing triangle in the building.
    const x = left + 0.39 * (right - left),
      y = base + 0.38 * (top - base);
    const outside = axisHit(runs, x, y, 2, 1);
    const inside = axisHit(runs, x, y, 2, -1, front.station[2] - pins.wallThickness - 0.18);
    expect(outside).toMatchObject({ part: pane.id, appearance: glass.appearance });
    expect(inside?.part).toBe(pane.id);
    expect(outside?.height).toBeCloseTo(outer, 5);
    expect(inside?.height).toBeCloseTo(inner, 5);
    const opaque = axisHit(runs, x, 0.22, 2, 1);
    expect(c.slots.find((s) => s.part === opaque?.part)).toMatchObject({
      substance: "buildings:concrete",
      optical: { kind: "opaque" },
    });
    // The 50 mm or wider frame is omitted at Far. That view must return
    // the actual glass at this pixel, never a logical hit on an absent sash.
    const edge = axisHit(runs, left + 0.021, y, 2, 1);
    const reverse = axisHit(
      runs,
      left + 0.021,
      y,
      2,
      -1,
      front.station[2] - pins.wallThickness - 0.18,
    );
    expect(reverse?.part).toBe(edge?.part);
    if (lod.level === 2) expect(edge?.part).toBe(pane.id);
    else
      expect(parts.get(edge?.part ?? "")).toMatchObject({
        type: "buildings:WindowFrame",
        parent: pane.parent,
      });
  }

  // Counterexample using exactly the same approach rays and clearance volumes.
  const closed = await prepare({ ...pins, interior: false });
  const blocked = contacts(closed.construction);
  expect(closed.construction.attachments).toHaveLength(0);
  const exterior = draws(closed, await build(closed, 2));
  for (const { port, station, west } of probes) {
    const hit = entrance(exterior, station, west);
    expect(blocked.parts.get(hit?.part ?? "")?.type).toBe("buildings:DoorLeaf");
    expect(blocked.obstructions(port)).toContain(hit?.part);
  }
}, 15000);
