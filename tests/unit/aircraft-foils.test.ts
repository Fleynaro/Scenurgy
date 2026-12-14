import { expect, it } from "vitest";
import { assemble, types } from "@scenurgy/vehicles-pack/aircraft/foils";
import { wing, wingPoint } from "@scenurgy/vehicles-pack/aircraft/foils/profile";
import { parameters, type AircraftParameters } from "@scenurgy/vehicles-pack/aircraft/parameters";
import { Aircraft, Pen } from "@scenurgy/vehicles-pack/aircraft/mesh";

/** @param input - Sparse authoring controls.
 * @returns The ordinary production part list before unrelated components. */
function plan(input: Partial<AircraftParameters>) {
  const a = new Aircraft(parameters(input));
  assemble(a);
  return a;
}

/** @param a - Resolved assembly.
 * @param level - Requested representation, near to far.
 * @returns Component points indexed by semantic owner, measured from the
 * actual index buffer. Verify exact surfaces, independent of draw ordering. */
function inspect(a: Aircraft, level: number) {
  const draws = new Pen(level).render(a.parts);
  if (!draws) throw Error("No foil geometry");
  const live = a.parts.filter((b) => b.last >= level);
  const slots = new Set(live.flatMap((b) => b.paints.map((paint) => b.id + "." + paint)));
  const points = new Map<string, number[][]>();
  let triangles = 0,
    bytes = 0;
  for (const b of draws) {
    triangles += b.indices.length / 3;
    bytes += b.positions.byteLength + b.indices.byteLength + b.normals.byteLength;
    expect(b.positions.every(Number.isFinite)).toBe(true);
    expect(b.normals.every(Number.isFinite)).toBe(true);
    for (const r of b.surfaces) {
      if (!slots.delete(r.slot)) throw Error("Undeclared or repeated foil surface " + r.slot);
      const id = r.slot.slice(0, r.slot.lastIndexOf("."));
      const vertices = points.get(id) ?? [];
      for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++) {
        const k = 3 * Number(b.indices[i]);
        vertices.push([
          Number(b.positions[k]),
          Number(b.positions[k + 1]),
          Number(b.positions[k + 2]),
        ]);
      }
      points.set(id, vertices);
    }
  }
  expect([...slots]).toEqual([]);
  expect(points.size).toBe(live.length);
  return { points, triangles, bytes };
}

it("preserves a common delta trailing station and independent thickness law over 121 sizes and stations", () => {
  for (let i = 0; i < 11; i++) {
    const p = parameters({
      wingShape: "delta",
      length: 1 + i * 7,
      span: 2 + i * 9,
      rootChord: 72 - i,
      tipChord: 5 + i,
      wingCamber: 3,
      wingTwist: 0,
      wingIncidence: 0,
    });
    for (let j = 0; j < 11; j++) {
      const s = j / 10,
        q = wing(p, 10, s),
        top = wingPoint(p, 10, s, 0.3, 1),
        bottom = wingPoint(p, 10, s, 0.3, -1);
      // A NACA thickness law reaches its maximum near 30% of the
      // chord. The mean of the two skins follows the mean line.
      expect(top[0]).toBeCloseTo((s * p.span) / 2, 9);
      expect((top[1] - bottom[1]) / q.chord).toBeCloseTo(0.12, 4);
      expect((top[1] + bottom[1]) / 2 - q.y).toBeCloseTo(q.chord * 0.03 * 4 * 0.3 * 0.7, 9);
      expect(q.z - q.chord).toBeCloseTo(p.length * (0.5 - (p.wingStation + p.rootChord) / 100), 9);
    }
  }
  expect(() => parameters({ wingShape: "triangular" })).toThrow();
  expect(() => parameters({ tipChord: 0 })).toThrow();
});

it("measures the deflected trailing edge and mirror pair directly in all three representations", () => {
  const controls = {
    wingShape: "rectangular",
    sweep: 0,
    dihedral: 0,
    wingCamber: 0,
    wingTwist: 0,
    wingIncidence: 0,
    rootChord: 20,
    length: 20,
    wingHeight: 0,
    flapChord: 25,
  } as const;
  const idle = plan(controls),
    lowered = plan({ ...controls, flaps: 30, ailerons: -16 });
  let previous = Infinity,
    previousBytes = Infinity;
  for (const level of [0, 1, 2]) {
    const neutral = inspect(idle, level),
      pose = inspect(lowered, level);
    const low = (points: Map<string, number[][]>, id: string) =>
      Math.min(...(points.get(id) ?? []).map((v) => Number(v[1])));
    // A 1 m panel rotated through 30° drops 0.5 m. Account for the tiny
    // residual thickness of the trailing lip in the measured extremum.
    for (const side of ["leftwing", "rightwing"]) {
      expect(low(pose.points, side + ".flap")).toBeCloseTo(lowered.d.cy - 0.5 - 0.00504, 6);
      expect(pose.points.get(side)).toEqual(neutral.points.get(side));
      if (level < 2) {
        // A stowed fairing once pierced a lowered flap. Inspect the most
        // aft point of its indexed geometry, not just the part transform.
        const rear = (points: Map<string, number[][]>) =>
          points.get(side + ".track0")?.reduce((a, b) => (Number(a[2]) < Number(b[2]) ? a : b));
        const fixed = rear(neutral.points),
          moving = rear(pose.points);
        if (!fixed || !moving) throw Error("No flap fairing");
        expect(Number(moving[1])).toBeLessThan(Number(fixed[1]) - 0.49);
        expect(Number(moving[2])).toBeGreaterThan(Number(fixed[2]));
      }
    }
    expect(low(pose.points, "leftwing.aileron")).toBeLessThan(
      low(pose.points, "rightwing.aileron"),
    );
    expect(pose.triangles).toBeLessThan(previous);
    expect(pose.bytes).toBeLessThan(previousBytes);
    previous = pose.triangles;
    previousBytes = pose.bytes;
  }
});

it("keeps articulated surfaces, braces and attachments independent on a forward-swept triplane", () => {
  const a = plan({
    wingLayout: "triplane",
    wingShape: "cranked",
    sweep: -31,
    outerSweep: 10,
    outerDihedral: 3,
    wingtip: "split",
    tailType: "twinBoom",
    struts: "crossed",
    rigging: true,
    canards: true,
    spoilers: 45,
  });
  const count = (type: string) => a.parts.filter((b) => b.type === type).length;
  expect(count("Wing")).toBe(6);
  expect(count("Winglet")).toBe(12);
  expect(count("TailBoom")).toBe(2);
  expect(count("BracingWire")).toBeGreaterThan(0);
  expect(count("Canard")).toBe(2);
  expect(count("TailFin")).toBe(2);
  expect(a.d.wing(0.38).z).toBeGreaterThan(a.d.wing(0).z);
  expect(a.d.wing(1).z).toBeLessThan(a.d.wing(0.38).z);
  expect(new Set(a.parts.map((b) => b.id)).size).toBe(a.parts.length);
  for (const part of a.parts) expect(types).toContain(part.type);
  for (const joint of a.joints) expect(Math.hypot(...joint.axis)).toBeCloseTo(1, 10);
  const levels = [0, 1, 2].map((level) => inspect(a, level));
  expect(levels.map((b) => b.points.has("leftwing.wire"))).toEqual([false, false, false]);
  expect(levels.map((b) => b.points.has("leftwing.tier1.wire"))).toEqual([true, false, false]);
  expect(levels.every((b) => b.points.has("rightwing.tier2.flapouter"))).toBe(true);
  expect(levels.every((b) => b.points.has("rightwing.spoiler"))).toBe(true);
});

it("removes unused lifting structures and mixes elevator and rudder on the inclined pair", () => {
  const bare = plan({ wingLayout: "none", tailType: "none", canards: false });
  expect(bare.parts).toHaveLength(0);
  expect(bare.joints).toHaveLength(0);
  const base = { wingLayout: "none", tailType: "vee" } as const;
  const before = inspect(plan(base), 1),
    after = inspect(plan({ ...base, rudder: 9, elevator: 9 }), 1);
  expect(after.points.has("fin")).toBe(false);
  expect(after.points.get("lefttail.ruddervator")).toEqual(
    before.points.get("lefttail.ruddervator"),
  );
  expect(after.points.get("righttail.ruddervator")).not.toEqual(
    before.points.get("righttail.ruddervator"),
  );
});

it("moves the boom socket onto a forward spar when wing and tail seats coincide", () => {
  // Both planes have a common leading station, flat mean lines and no
  // taper. A 37% socket on a 40 cm wing exactly meets a 40% socket on
  // a 37 cm stabiliser, giving a nominal boom length of zero.
  const a = plan({
    length: 1,
    width: 0.12,
    height: 0.1,
    span: 1.5,
    tailType: "twinBoom",
    wingStation: 50,
    tailStation: 50,
    wingHeight: 0,
    tailHeight: 0,
    wingIncidence: 0,
    wingTwist: 0,
    wingCamber: 0,
    sweep: 0,
    tailSweep: 0,
    dihedral: 0,
    tailDihedral: 0,
    rootChord: 40,
    tipChord: 100,
    tailChord: 37,
    tailTaper: 100,
  });
  for (const level of [0, 1, 2]) {
    const mesh = inspect(a, level);
    for (const id of ["lefttail.boom", "righttail.boom"]) {
      const depth = mesh.points.get(id)?.map((v) => Number(v[2]));
      if (!depth) throw Error("Missing boom");
      expect(Math.max(...depth)).toBeCloseTo(-0.4 * 0.2, 6);
      expect(Math.min(...depth)).toBeCloseTo(-0.37 * 0.4, 6);
    }
  }
});

it("fits only crossing tail surfaces and preserves overlapping plans with clear vertical spacing", () => {
  // A rectangular wing spans stations 35–70%. A stabiliser starting at
  // 60% would emerge through the exposed trailing edge on both sides.
  const input = {
    wingStation: 35,
    rootChord: 35,
    tipChord: 100,
    wingIncidence: 0,
    wingTwist: 0,
    wingCamber: 0,
    sweep: 0,
    dihedral: 0,
    wingHeight: 0,
    tailHeight: 0,
    tailStation: 60,
    tailSweep: 0,
    tailDihedral: 0,
    tailChord: 15,
    tailTaper: 100,
  };
  const crossing = plan(input),
    high = plan({ ...input, wingHeight: 100 });
  for (const level of [0, 1, 2]) {
    const fitted = inspect(crossing, level),
      clear = inspect(high, level);
    for (const id of ["lefttail", "righttail"]) {
      const front = (m: typeof fitted) =>
        Math.max(...(m.points.get(id) ?? []).map((v) => Number(v[2])));
      expect(front(fitted)).toBeLessThan(crossing.d.z(0.7));
      expect(front(clear)).toBeCloseTo(high.d.z(0.6), 5);
    }
  }
});

it("keeps a central fin and its rudder clear of a transverse rotor duct", () => {
  const a = plan({
    family: "rotorcraft",
    wingLayout: "none",
    tailType: "fin",
    tailRotor: "fenestron",
    tailDiameter: 2,
    tailPosition: 95,
    finStation: 90,
    finChord: 12,
    finSweep: 0,
    finTaper: 100,
  });
  for (const level of [0, 1, 2]) {
    const mesh = inspect(a, level);
    for (const [id, points] of mesh.points) {
      if (id === "fin" || id.startsWith("fin."))
        expect(Math.min(...points.map((v) => Number(v[2])))).toBeGreaterThan(a.d.z(0.95) + 1.17);
    }
  }
});

it("keeps the authored station and adds an upright if a long wing leaves no aft travel", () => {
  const a = plan({
    length: 50,
    width: 2,
    height: 2,
    span: 25,
    wingStation: 30,
    rootChord: 74,
    tipChord: 100,
    sweep: 0,
    dihedral: 0,
    wingHeight: 0,
    wingIncidence: 0,
    wingTwist: 0,
    wingCamber: 0,
    tailHeight: 0,
    tailStation: 88,
    tailChord: 20,
    tailTaper: 100,
    tailSweep: 0,
    tailDihedral: 0,
  });
  const mesh = inspect(a, 2);
  const tail = mesh.points.get("righttail");
  if (!tail) throw Error("Missing stabiliser");
  expect(Math.max(...tail.map((v) => Number(v[2])))).toBeCloseTo(a.d.z(0.88), 5);
  expect(Math.min(...tail.map((v) => Number(v[1])))).toBeGreaterThan(a.d.cy);
  expect(mesh.points.has("tailpost")).toBe(true);
});

/** @param vertices - Draw positions in triangle index order.
 * @param x - Signed transverse probe point in metres.
 * @param z - Longitudinal coordinate in metres.
 * @returns Heights of intersections of a vertical sight line with rendered
 * triangles. Project into XZ and solve for the two barycentric coordinates.
 * A face parallel to the ray has zero projected area. No collider or
 * semantic datum participates in the optical result. */
function verticalHits(vertices: number[][], x: number, z: number) {
  const hits: number[] = [];
  for (let i = 0; i < vertices.length; i += 3) {
    const a = vertices[i],
      b = vertices[i + 1],
      c = vertices[i + 2];
    if (!a || !b || !c) throw Error("Incomplete triangle");
    const dx = Number(b[0]) - Number(a[0]),
      dz = Number(b[2]) - Number(a[2]),
      ex = Number(c[0]) - Number(a[0]),
      ez = Number(c[2]) - Number(a[2]),
      det = dx * ez - dz * ex;
    if (Math.abs(det) < 1e-12) continue;
    const rx = x - Number(a[0]),
      rz = z - Number(a[2]),
      u = (rx * ez - rz * ex) / det,
      v = (dx * rz - dz * rx) / det;
    if (u >= 0 && v >= 0 && u + v <= 1)
      hits.push((1 - u - v) * Number(a[1]) + u * Number(b[1]) + v * Number(c[1]));
  }
  return hits;
}

it("clears mid and low cabin sight lines without changing slats or opening an exterior gap", () => {
  for (const wingHeight of [0, -48]) {
    const a = plan({ wingHeight });
    for (const level of [0, 1, 2]) {
      const mesh = inspect(a, level);
      for (const side of [-1, 1]) {
        const id = side < 0 ? "leftwing" : "rightwing";
        expect(a.parts.find((part) => part.id === id + ".leading0")?.type).toBe("LeadingEdge");
        expect(a.parts.find((part) => part.id === id + ".leading1")?.type).toBe("Slat");
        const root = [...(mesh.points.get(id) ?? []), ...(mesh.points.get(id + ".leading0") ?? [])];
        // Probe the central seats and the projected wing just outside
        // the fuselage. Both skins must continue up to the body.
        for (const chord of [0.065, 0.37, 0.79]) {
          for (const fraction of [0.03, 0.31, 0.58, 1.01]) {
            const x = fraction * a.d.r;
            const q = a.d.wing((2 * x) / a.p.span);
            const hits = verticalHits(root, side * x, q.z - chord * q.chord);
            if (fraction < 1) expect(hits).toHaveLength(0);
            else expect(hits.length).toBeGreaterThanOrEqual(2);
          }
        }
        // On this cylindrical barrel the two skin contacts follow the
        // 94% interior ellipse. Intermediate span rows sit outside the
        // cap, including some on the round belly with |X| below radius.
        const radii = root.map((v) =>
          Math.hypot(Number(v[0]) / a.d.r, (Number(v[1]) - a.d.cy) / a.d.h),
        );
        expect(Math.min(...radii)).toBeCloseTo(0.94, 3);
        expect(radii.filter((r) => Math.abs(r - 0.94) < 0.0005).length).toBeGreaterThan(8);
      }
    }
  }
});

it("retains an uninterrupted upper plane and a root extension beyond the tail", () => {
  const stack = plan({ wingLayout: "biplane", tierGap: 125 });
  const long = plan({ wingShape: "delta", rootChord: 88, wingStation: 24 });
  for (const level of [0, 1, 2]) {
    const upper = inspect(stack, level).points.get("rightwing.tier1") ?? [];
    expect(verticalHits(upper, 0.04, stack.d.z(0.4)).length).toBeGreaterThanOrEqual(2);
    const root = inspect(long, level).points.get("rightwing") ?? [];
    expect(verticalHits(root, 0.04, long.d.tail - 0.5).length).toBeGreaterThanOrEqual(2);
  }
});
