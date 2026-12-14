import { expect, it } from "vitest";
import { canonicalHash, parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import { aircraftManifest, linkAircraft } from "@scenurgy/vehicles-pack/aircraft";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import { Aircraft, Pen } from "@scenurgy/vehicles-pack/aircraft/mesh";
import { assemble, types } from "@scenurgy/vehicles-pack/aircraft/fuselage";
import { parameters } from "@scenurgy/vehicles-pack/aircraft/parameters";

/** @param fields - Canonical parameter overrides. @returns The real
 * fabrication plan, including every opening and its interaction datum. */
function build(fields: unknown) {
  const a = new Aircraft(parameters(fields));
  assemble(a);
  return a;
}
/** @param a - Prepared test aircraft. @param level - Detail index.
 * @returns All unmodified transferable batches. A missing batch is a
 * budget or fabrication failure, never an empty optical result. */
function draw(a: Aircraft, level: number) {
  const batches = new Pen(level).render(a.parts);
  if (!batches) throw Error("Unexpected lease failure");
  return batches;
}
/** @param batches - Indexed triangles in actual upload precision.
 * @param y - Ray height. @param z - Longitudinal coordinate.
 * @returns All slots intersected by the ray from port to the centreline.
 * Project into YZ, solve the two barycentric coordinates and interpolate X.
 * Recording all intersections catches solid shell left behind a glass hit. */
function hits(batches: readonly GeometryBatch[], y: number, z: number) {
  const slots = new Set<string>();
  for (const { surfaces, positions: p, indices } of batches)
    for (const s of surfaces)
      for (let j = s.firstIndex; j < s.firstIndex + s.indexCount; j += 3) {
        const i = 3 * Number(indices[j]),
          k = 3 * Number(indices[j + 1]),
          l = 3 * Number(indices[j + 2]);
        const dy = y - Number(p[i + 1]),
          dz = z - Number(p[i + 2]);
        const ay = Number(p[k + 1]) - Number(p[i + 1]),
          az = Number(p[k + 2]) - Number(p[i + 2]);
        const by = Number(p[l + 1]) - Number(p[i + 1]),
          bz = Number(p[l + 2]) - Number(p[i + 2]);
        const det = ay * bz - az * by;
        if (!det) continue;
        const a = (dy * bz - dz * by) / det,
          b = (ay * dz - az * dy) / det;
        if (
          a >= 0 &&
          b >= 0 &&
          a + b <= 1 &&
          (1 - a - b) * Number(p[i]) + a * Number(p[k]) + b * Number(p[l]) < 0
        )
          slots.add(s.slot);
      }
  return [...slots];
}
it("a window has only its optical pane and an open door clears the port half of the shell", () => {
  for (const design of [
    { bodyShape: "boom", decks: 2, tailLength: 47 },
    { bodyShape: "spindle", bodySquareness: 84, decks: 1 },
  ]) {
    const spec = { ...design, windows: 8, doors: 2, interior: "none" };
    const closed = build(spec),
      open = build({ ...spec, doorOpen: 100 });
    const door = closed.parts.find((x) => x.id === "body.deck0.leftExit0.leaf");
    const pane = closed.parts.find((x) => x.id === "body.deck0.leftWindow1.pane");
    if (!door || !pane) throw Error("Missing optical probe targets");
    for (const level of [0, 1, 2]) {
      const before = draw(closed, level),
        after = draw(open, level);
      expect(hits(before, pane.at[1], pane.at[2])).toEqual([pane.id + ".glass"]);
      expect(hits(before, door.at[1], door.at[2])).toEqual([door.id + ".skin"]);
      expect(hits(after, door.at[1], door.at[2])).toEqual([]);
    }
  }
});
it("keeps the inventory and all surface ranges in agreement as geometry reduces", () => {
  const a = build({
    doors: 2,
    windows: 9,
    interior: "combi",
    cargoRows: 3,
    rows: 4,
    seatsAcross: 4,
    doorStyle: "stairs",
    doorOpen: 95,
    ramp: true,
    rampOpen: 55,
    livery: "fade",
  });
  const ids = new Set(a.parts.map((x) => x.id));
  expect(ids.size).toBe(a.parts.length);
  expect(a.parts.every((x) => new Set<string>(types).has(x.type))).toBe(true);
  expect(a.parts.filter((x) => x.type === "Seat")).toHaveLength(18);
  expect(a.parts.filter((x) => x.type === "Pallet")).toHaveLength(3);
  expect(a.joints.filter((x) => x.kind === "entry")).toHaveLength(4);
  let previous = Infinity,
    bytes = Infinity;
  for (const level of [0, 1, 2]) {
    const batches = draw(a, level);
    const slots = batches.flatMap((b) => b.surfaces.map((s) => s.slot));
    const declared = a.parts
      .filter((x) => x.last >= level)
      .flatMap((x) => x.paints.map((p) => x.id + "." + p));
    expect(new Set(slots)).toEqual(new Set(declared));
    const cost = batches.reduce((sum, b) => sum + b.indices.length / 3, 0);
    const size = batches.reduce(
      (sum, b) => sum + b.positions.byteLength + b.normals.byteLength + b.indices.byteLength,
      0,
    );
    expect(cost).toBeLessThan(previous);
    expect(size).toBeLessThan(bytes);
    bytes = size;
    previous = cost;
  }
});
it("never manufactures a pane or a vanishing final pallet bay at zero windows", () => {
  const a = build({
    interior: "combi",
    windows: 0,
    doors: 5,
    doorWidth: 91,
    cockpit: "panorama",
    cockpitStart: 35,
    cockpitLength: 8,
    noseLength: 20,
    tailLength: 17,
    freightShare: 36,
    cargoRows: 6,
  });
  expect(a.parts.filter((x) => x.type === "SideWindow")).toEqual([]);
  expect(a.parts.filter((x) => x.type === "Freight")).toHaveLength(6);
  for (const l of [0, 1, 2]) expect(draw(a, l).length).toBeGreaterThan(0);
  const plain = build({ interior: "none", doors: 0, cockpit: "none", windows: 0 });
  expect(hits(draw(plain, 0), plain.d.cy, 0)).toEqual(["body.barrel.skin"]);
});
it("pairs every internal pressure-panel edge, including the curved diagonal joins", () => {
  const a = build({ windows: 6, doors: 0, interior: "none", bodySquareness: 48 });
  const id = "body.deck0.leftWindow2.";
  for (const level of [0, 1, 2]) {
    const edges = new Map<string, number>();
    for (const b of draw(a, level))
      for (const s of b.surfaces) {
        if (!s.slot.startsWith(id)) continue;
        // Work in transferred Float32 values. A straight outer edge lies
        // entirely at constant station or constant height. Each oblique
        // edge must be shared by exactly two triangles, even across paints.
        const point = (i: number) => {
          const start = 3 * Number(b.indices[i]);
          return b.positions.slice(start, start + 3);
        };
        for (let j = s.firstIndex; j < s.firstIndex + s.indexCount; j += 3)
          for (let k = 0; k < 3; k++) {
            const l = point(j + k),
              r = point(j + ((k + 1) % 3));
            if (l[1] === r[1] || l[2] === r[2]) continue;
            const key = [l.join(","), r.join(",")].sort().join("/");
            edges.set(key, (edges.get(key) ?? 0) + 1);
          }
      }
    expect(edges.size).toBeGreaterThan(0);
    expect(new Set(edges.values())).toEqual(new Set([2]));
  }
});
it("retains each high-density seat and all of its stock in the reduced inventory", () => {
  const a = build({ rows: 17, decks: 2, seatsAcross: 6, windows: 0, cockpit: "none", doors: 0 });
  const seats = a.parts.filter((x) => x.type === "Seat");
  expect(seats).toHaveLength(204);
  expect(
    seats.every(
      (x) => x.paints.includes("dark") && x.paints.includes("liner") && x.paints.includes("seat"),
    ),
  ).toBe(true);
  for (const level of [0, 1]) {
    const slots = new Set<string>(draw(a, level).flatMap((b) => b.surfaces.map((s) => s.slot)));
    expect(seats.every((x) => x.paints.every((paint) => slots.has(x.id + "." + paint)))).toBe(true);
  }
});
it("seals the full airframe with every seat and pane address intact in a dense window bank", async () => {
  // Measuring the isolated hull buffers misses the cost of serialising
  // a seat path in its part, every slot and each exact-coverage list.
  const digest = await canonicalHash(aircraftManifest);
  const link = linkAircraft({
    namespace: aircraftManifest.namespace,
    version: aircraftManifest.version,
    digest,
  });
  const op = link.open();
  const frame = parseDurableId("fixture:terminal", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    revision: 0,
    writerEpoch: 1,
    branch: parseLocalId("base", ""),
    job: parseLocalId("verify", ""),
  };
  for (const rows of [10, 45]) {
    const result = await op.prepare(
      {
        token,
        frame,
        seed: parseWorldSeed(42),
        catalog: await canonicalHash([digest]),
        dependencyFingerprint: await canonicalHash([]),
        reads: [],
        feature: link.id,
        budget: { work: 128, triangles: 250000, bytes: 16 * 1024 * 1024 },
        scope: { min: [-500, -500, -500], max: [500, 500, 500] },
        params: parameters({ decks: 2, windows: 80, doors: 6, rows, seatsAcross: 10 }),
      },
      { signal: new AbortController().signal },
    );
    if (result.kind !== "Witness") throw Error("Dense aircraft failed recipe admission");
    // 900 kB leaves explicit room for transport metadata under the
    // one-MiB packing target. Count the entire sealed SDK descriptor.
    expect(new TextEncoder().encode(JSON.stringify(result.value)).byteLength).toBeLessThan(900_000);
    const { parts, slots } = result.value.construction;
    const chairs = parts.filter((x) => x.type === "aircraft:Seat" && x.id.startsWith("body.deck"));
    const panes = parts.filter((x) => x.type === "aircraft:SideWindow");
    expect(new Set(chairs.map((x) => x.id)).size).toEqual(rows * 20);
    expect(new Set(panes.map((x) => x.id)).size).toEqual(320);
    const transparent = new Set(
      slots.filter((s) => s.optical.kind === "transmissive").map((s) => s.part),
    );
    expect(panes.every((part) => transparent.has(part.id))).toBe(true);
    expect(chairs.some((part) => part.id === "body.deck1.row9.seat9")).toBe(true);
    expect(panes.some((part) => part.id === "body.deck1.rightWindow79.pane")).toBe(true);
  }
});
it("uses the existing door budget, aligns partition gaps to the aisle and carries loads on rollers", () => {
  const spec = {
    interior: "combi",
    doors: 3,
    windows: 16,
    rows: 10,
    bulkheads: 2,
    bulkheadGap: 30,
    cargoHatch: true,
    hatchWidth: 100,
    emergencyExits: 4,
    cargoRollers: 18,
    cargoRows: 2,
    doorSelection: "rearPair",
  };
  const a = build(spec),
    open = build({ ...spec, doorOpen: 100 });
  const hatch = a.parts.find((x) => x.type === "CargoHatch");
  if (!hatch) throw Error("Missing cargo exit");
  expect(hatch.id).toBe("body.deck0.leftExit2.leaf");
  expect(a.parts.filter((x) => x.type === "EmergencyExit")).toHaveLength(4);
  expect(a.joints.filter((x) => x.kind === "entry")).toHaveLength(6);
  expect(a.parts.filter((x) => x.type === "LoadingRoller")).toHaveLength(18);
  expect(a.parts.filter((x) => x.type === "CabinPartition")).toHaveLength(2);
  const panels = a.proxies.filter((x) => x.id.includes(".partition"));
  expect(panels).toHaveLength(4);
  // For six seats and one central aisle no panel can cover the centre.
  expect(panels.every((x) => Math.abs(x.at[0]) - x.size[0] / 2 > 0.18)).toBe(true);
  for (const level of [0, 1, 2]) {
    const near = draw(a, level),
      unlatched = draw(open, level);
    expect(hits(near, hatch.at[1], hatch.at[2])).toContain(hatch.id + ".skin");
    expect(hits(unlatched, hatch.at[1], hatch.at[2])).not.toContain(hatch.id + ".skin");
    let rollerTop = -Infinity,
      palletBottom = Infinity;
    for (const b of near)
      for (const s of b.surfaces) {
        const wall = s.slot.includes(".partition"),
          roller = s.slot.includes(".roller"),
          pallet = s.slot.endsWith(".pallet0.metal");
        if (!wall && !roller && !pallet) continue;
        for (let j = s.firstIndex; j < s.firstIndex + s.indexCount; j++) {
          const offset = Number(b.indices[j]) * 3,
            y = Number(b.positions[offset + 1]);
          if (wall) expect(Math.abs(Number(b.positions[offset]))).toBeGreaterThan(0.18);
          if (roller) rollerTop = Math.max(rollerTop, y);
          if (pallet) palletBottom = Math.min(palletBottom, y);
        }
      }
    if (level < 2) expect(rollerTop).toBeCloseTo(palletBottom, 5);
  }
});
it("leaves dormant equipment out of an unfitted shell and never adds missing door pairs", () => {
  const options = { bulkheads: 3, cargoRollers: 28, cargoHatch: true, emergencyExits: 4 };
  const plain = { interior: "none", windows: 3, doors: 2 };
  const absent = build({ ...plain, ...options }),
    original = build(plain);
  expect(absent.parts.map((x) => x.id)).toEqual(original.parts.map((x) => x.id));
  expect(draw(absent, 2)).toEqual(draw(original, 2));
  const blind = build({ ...options, doors: 0, interior: "passenger", aisles: 0 });
  expect(
    blind.parts.some((x) =>
      ["CabinPartition", "CargoHatch", "EmergencyExit", "LoadingRoller"].includes(x.type),
    ),
  ).toBe(false);
});

it("reserves the rectangular carry-through and retains a closed wall at each detail", () => {
  const a = build({
    length: 32,
    width: 4,
    height: 4,
    span: 30,
    wingLayout: "single",
    wingShape: "rectangular",
    wingHeight: 0,
    wingStation: 40,
    rootChord: 20,
    wingIncidence: 0,
    wingTwist: 0,
    dihedral: 0,
    sweep: 0,
    windows: 10,
    doors: 3,
    interior: "none",
    bodySquareness: 45,
  });
  // Project the chosen rectangular spar onto the body. It runs from 40%
  // to 60% of a 32 m hull. Inspect the actual glazing and moving leaves,
  // including their vertices nearest the boundary of the reserved web.
  for (const level of [0, 1, 2]) {
    const batches = draw(a, level);
    const panes = new Set<string>(),
      doors = new Set<string>();
    for (const b of batches)
      for (const r of b.surfaces) {
        if (!/\.(?:pane\.glass|leaf\.skin)$/u.test(r.slot) || !r.slot.startsWith("body.deck"))
          continue;
        (r.slot.endsWith(".glass") ? panes : doors).add(r.slot);
        for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++) {
          const z = Number(b.positions[Number(b.indices[i]) * 3 + 2]);
          if (Math.abs(z) <= 3.2) throw Error("Root crossed " + r.slot);
        }
      }
    expect(panes.size).toBe(20);
    expect(doors.size).toBe(6);
    expect(hits(batches, a.d.cy + 0.13, 0.08)).toEqual(["body.barrel.skin"]);
  }
});

it("moves an intermediate door along a low wing while retaining the window pitch", () => {
  const p = {
    windows: 24,
    doors: 3,
    wingShape: "rectangular",
    wingHeight: -35,
    sweep: 0,
    wingIncidence: 0,
    wingTwist: 0,
    dihedral: 0,
    wingThickness: 9,
    wingCamber: 0,
    wingStation: 36,
    rootChord: 22,
  };
  const low = build(p),
    clear = build({ ...p, wingLayout: "none" });
  const leaf = (a: Aircraft) => a.parts.find((b) => b.id === "body.deck0.leftExit1.leaf")?.at[2];
  const boundary = 0.14 * low.p.length;
  expect(Math.abs(Number(leaf(clear)))).toBeLessThan(boundary);
  expect(Math.abs(Number(leaf(low)))).toBeGreaterThan(0.08 * low.p.length);
  expect(leaf(clear)).not.toBe(leaf(low));
  const pitch = (a: Aircraft) =>
    a.parts.filter((b) => /^body\.deck0\.leftWindow[01]\.pane$/u.test(b.id)).map((b) => b.at[2]);
  expect(pitch(low)).toEqual(pitch(clear));
});

it("rounds each upholstered panel with continuous normals and reclines its tapered shoulders", () => {
  const a = build({ rows: 2, seatsAcross: 2, headrests: true });
  const id = "body.deck0.row0.seat0";
  const parts = a.parts.filter((p) => p.id === id || p.id.startsWith(id + "."));
  expect(parts.map((p) => [p.id, p.type, p.paints])).toEqual([
    [id, "Seat", ["seat"]],
    [id + ".base", "SeatBase", ["dark"]],
    [id + ".pad", "SeatCushion", ["seat"]],
    [id + ".rest", "Headrest", ["liner"]],
  ]);
  const geo = new Pen(0).render(parts);
  if (!geo) throw Error("Missing seat upholstery");
  for (const b of geo)
    for (const s of b.surfaces) {
      if (s.slot.endsWith(".base.dark")) continue;
      // Vertices on opposite sides of a patch join have separate indices.
      // A shared normal at each coincident corner prevents hard lighting seams.
      const unique = new Map<string, string>(),
        points: { x: number; y: number; z: number }[] = [];
      for (let j = s.firstIndex; j < s.firstIndex + s.indexCount; j++) {
        const k = Number(b.indices[j]) * 3;
        const v = b.positions.slice(k, k + 3),
          n = b.normals.slice(k, k + 3);
        const old = unique.get(v.join());
        if (old !== undefined && old !== n.join()) throw Error("Hard upholstery join at " + s.slot);
        unique.set(v.join(), n.join());
        expect(Math.hypot(...n)).toBeCloseTo(1, 5);
        points.push({ x: Number(v[0]), y: Number(v[1]), z: Number(v[2]) });
      }
      expect(new Set(unique.values()).size).toBeGreaterThan(24);
      if (s.slot !== id + ".seat") continue;
      // Compare the actual shoulder and lumbar spans in upload precision.
      const mid = points.reduce((sum, p) => sum + p.y, 0) / points.length;
      const lower = points.filter((p) => p.y < mid),
        upper = points.filter((p) => p.y > mid);
      const width = (p: typeof points) =>
        Math.max(...p.map((v) => v.x)) - Math.min(...p.map((v) => v.x));
      expect(width(upper)).toBeLessThan(width(lower) * 0.95);
      expect(Math.min(...upper.map((v) => v.z))).toBeLessThan(Math.min(...lower.map((v) => v.z)));
    }
  const dense = build({ decks: 2, windows: 80, doors: 6, rows: 45, seatsAcross: 10 });
  const packed = dense.parts.filter((p) => p.id === id || p.id.startsWith(id + "."));
  expect(packed).toHaveLength(1);
  expect(packed[0]?.paints).toEqual(["seat"]);
  const chair = new Pen(0).render(packed);
  if (!chair) throw Error("Missing compact seat");
  expect(chair.reduce((n, b) => n + b.indices.length / 3, 0)).toBeLessThanOrEqual(76);
});
