import { expect, it } from "vitest";
import { applyPose, composePoses } from "@scenurgy/asset-sdk";
import { contacts, fixture } from "./industrial-fixture";
import { axisHit, draws, extents } from "./starship-probes";

it("measures industrial loading clearances, sealed shutters and broken glazing at three levels", async () => {
  const { prepare, build } = await fixture();
  const dimensions = {
    purpose: "warehouse",
    width: 32,
    depth: 20,
    wallThickness: 0.31,
    gateWidth: 4.4,
    gateHeight: 4.1,
    storeyHeight: 5.4,
    gates: 3,
    gateSystem: "sectional",
    stacks: 0,
    glazing: 0.74,
    mullions: 0.25,
    windowSystem: "grid",
    cladding: "concrete",
    serviceRooms: "open",
    bracing: 0,
  };
  const closed = await prepare({ ...dimensions, openGates: 0 });
  const open = await prepare({ ...dimensions, openGates: 1, brokenGlass: 1 });
  const c = closed.construction;
  const { frame, parts, obstructions } = contacts(c);
  const raised = contacts(open.construction);
  const [port] = c.attachments;
  if (!port?.clearance) throw Error("Missing industrial entrance clearance");
  expect(port).toMatchObject({
    required: true,
    contract: "buildings:entry",
    clearance: { min: [-0.75, 0, -dimensions.wallThickness], max: [0.75, 2.25, 0.12] },
  });
  const pose = composePoses(frame(port.part), port.pose);
  const front = dimensions.depth / 2 + dimensions.wallThickness;
  expect(pose.position).toEqual([0, 0, front]);
  expect(
    obstructions(applyPose(port.clearance.min, pose), applyPose(port.clearance.max, pose)),
  ).toEqual([]);
  // The main vehicle opening is deliberately much larger than the required
  // personnel port. A centre ray alone could miss tracks projecting into it.
  const half = dimensions.gateWidth / 2;
  expect(obstructions([-half, 0, front - 0.7], [half, dimensions.gateHeight, front + 0.6])).toEqual(
    [],
  );
  const gates = c.parts.filter((p) => p.type === "buildings:LoadingGate");
  expect(gates).toHaveLength(dimensions.gates);
  const secondary = gates.filter((g) => Math.abs(frame(g.id).position[0]) > half);
  expect(secondary).toHaveLength(2);
  for (const gate of secondary) {
    const [x] = frame(gate.id).position;
    const stop = obstructions(
      [x - half, 0, front - 0.6],
      [x + half, dimensions.gateHeight, front + 0.6],
    );
    expect(stop).toHaveLength(1);
    expect(parts.get(stop[0] ?? "")).toMatchObject({ type: "buildings:DoorLeaf", parent: gate.id });
    expect(
      raised.obstructions(
        [x - half, 0, front - 0.6],
        [x + half, dimensions.gateHeight, front + 0.6],
      ),
    ).toEqual([]);
  }

  // Pick an actual panel in the street wall, away from the two sectional
  // doors. Reuse the probe on a matching opening in the unglazed building.
  const pane = c.parts.find(
    (p) =>
      p.type === "buildings:WindowPane" &&
      frame(p.id).position[2] > front - dimensions.wallThickness,
  );
  if (!pane?.parent) throw Error("Missing front pane");
  expect(parts.get(pane.parent)?.type).toBe("buildings:Window");
  const glass = c.slots.find((s) => s.part === pane.id);
  if (glass?.optical.kind !== "transmissive") throw Error("Missing optical glass slot");
  expect(glass.substance).toBe("buildings:glass");
  expect(glass.optical.transmittance).toBeGreaterThan(0);
  expect(glass.optical.transmittance).toBeLessThan(1);
  expect(c.colliders.some((b) => b.part === pane.id && b.response === "solid")).toBe(true);
  expect(raised.parts.has(pane.id)).toBe(false);
  expect(open.construction.colliders.some((b) => b.part === pane.id)).toBe(false);

  for (const level of [0, 1, 2]) {
    const shut = draws(closed, await build(closed, level));
    const clear = draws(open, await build(open, level));
    const deck = axisHit(shut, 0.2, front - 1.2, 1, 1, 1.4);
    expect(deck?.height).toBeCloseTo(0, 5);
    expect(parts.get(deck?.part ?? "")?.type).toBe("buildings:FloorSlab");
    expect(axisHit(shut, 0.13, 1.44, 2, 1)?.height ?? Infinity).toBeLessThan(front - 1);
    for (const gate of secondary) {
      const [x] = frame(gate.id).position;
      const hit = axisHit(shut, x + 0.18, 1.44, 2, 1);
      expect(parts.get(hit?.part ?? "")).toMatchObject({
        type: "buildings:DoorLeaf",
        parent: gate.id,
      });
      // The same ray may leave through a missing rear pane. A second
      // ray below the sill must reach the far wall of the empty hall.
      expect(axisHit(clear, x + 0.18, 1.44, 2, 1)?.height ?? -Infinity).toBeLessThan(front - 1);
      expect(axisHit(clear, x + 0.18, 0.37, 2, 1)?.height ?? Infinity).toBeLessThan(
        -dimensions.depth / 2 + 0.01,
      );
    }
    const selected = shut.filter((d) => d.part === pane.id);
    const [west, east] = extents(selected, 0),
      [base, top] = extents(selected, 1),
      [back, face] = extents(selected, 2);
    const x = west + 0.37 * (east - west),
      y = base + 0.42 * (top - base);
    const outer = axisHit(shut, x, y, 2, 1),
      inner = axisHit(shut, x, y, 2, -1, front - 0.5);
    expect(outer).toMatchObject({ part: pane.id, appearance: glass.appearance });
    expect(inner?.part).toBe(pane.id);
    expect(outer?.height).toBeCloseTo(face, 5);
    expect(inner?.height).toBeCloseTo(back, 5);
    expect(axisHit(clear, x, y, 2, 1)?.height ?? -Infinity).toBeLessThan(front - 1);
    expect(
      raised.obstructions([x - 0.01, y - 0.01, back - 0.01], [x + 0.01, y + 0.01, face + 0.01]),
    ).toEqual([]);
    const frameHit = axisHit(shut, west - 0.012, y, 2, 1);
    expect(parts.get(frameHit?.part ?? "")?.parent).toBe(pane.parent);
    expect(parts.get(frameHit?.part ?? "")?.type).toMatch(/^buildings:(WindowFrame|Mullion)$/u);
    const opaque = axisHit(shut, x, 0.25, 2, 1);
    expect(c.slots.find((s) => s.part === opaque?.part)).toMatchObject({
      substance: "buildings:concrete",
      optical: { kind: "opaque" },
    });
  }
}, 30000);

it("sweeps an elevated transfer between staggered industrial halls and through their open wells", async () => {
  const { prepare, build } = await fixture();
  // The site is translated and both right-angle bends are nontrivial.
  // Locate the route from the two real entry poses and public spans only.
  const p = {
    width: 18,
    depth: 22,
    wallThickness: 0.29,
    storeyHeight: 5.3,
    bodies: 2,
    layout: "ell",
    wingWidth: 1,
    wingHeight: 1,
    wingLength: 1.25,
    floors: 2,
    linkLevel: 2,
    linkWidth: 3,
    linkSkin: "glass",
    gap: 7,
    bridges: true,
    stacks: 0,
    stairSide: "right",
    serviceRooms: "single",
    bayPitch: 10,
    glazing: 0.36,
  };
  const prepared = await prepare(p);
  const c = prepared.construction;
  const { parts, frame, boxes, obstructions } = contacts(c);
  const entries = c.attachments
    .map((a) => composePoses(frame(a.part), a.pose).position)
    .sort((a, b) => a[0] - b[0]);
  const [a, b] = entries;
  if (!a || !b || entries.length !== 2) throw Error("Missing paired hall thresholds");
  const left = a[0] + p.width / 2,
    right = b[0] - p.width / 2,
    mid = (left + right) / 2;
  const za = a[2] - p.depth / 2 - p.wallThickness,
    zb = b[2] - (p.depth * p.wingLength) / 2 - p.wallThickness;
  expect(za - zb).toBeCloseTo((p.depth * (p.wingLength - 1)) / 2);
  expect(c.supports[0]).toMatchObject({
    required: true,
    mode: "requiresSupport",
    contract: "buildings:levelSite",
  });
  expect(c.supports[0]?.loadNewtons).toBeCloseTo(
    5000 * p.floors * p.width * p.depth * (1 + p.wingLength),
  );
  const y = p.storeyHeight;
  /** @param x0 - West end of a route segment. @param x1 - East end.
   * @param z0 - Rear limit. @param z1 - Front limit.
   * Measure an entire 1.2 m walking strip. Overlap of the three tests at
   * the elbows is intentional. Each segment includes both approach edges. */
  function cross(x0: number, x1: number, z0: number, z1: number) {
    expect(obstructions([x0, y, z0], [x1, y + 2.1, z1])).toEqual([]);
    let area = 0;
    for (const plate of boxes)
      if (
        (plate.type === "buildings:BridgeDeck" || plate.type === "buildings:FloorSlab") &&
        Math.abs(plate.y1 - y) < 1e-7
      )
        area +=
          Math.max(0, Math.min(x1, plate.x1) - Math.max(x0, plate.x0)) *
          Math.max(0, Math.min(z1, plate.z1) - Math.max(z0, plate.z0));
    expect(area).toBeCloseTo((x1 - x0) * (z1 - z0), 6);
  }
  cross(a[0], mid + 0.6, za - 0.6, za + 0.6);
  cross(mid - 0.6, mid + 0.6, zb - 0.6, za + 0.6);
  cross(mid - 0.6, b[0], zb - 0.6, zb + 0.6);
  const shafts = c.parts.filter(
    (part) => part.type === "buildings:ElevatorShaft" && frame(part.id).position[1] > 0,
  );
  expect(shafts).toHaveLength(2);
  const arrivals = boxes.filter(
    (s) => s.type === "buildings:StairTread" && s.y1 > y - 0.2 && s.y1 < y,
  );
  expect(arrivals).toHaveLength(2);
  for (const level of [0, 1, 2]) {
    const runs = draws(prepared, await build(prepared, level));
    const landing = axisHit(runs, mid, (za + zb) / 2, 1, 1, y + 1);
    expect(landing?.height).toBeCloseTo(y, 5);
    expect(parts.get(landing?.part ?? "")?.type).toBe("buildings:BridgeDeck");
    for (const shaft of shafts) {
      const [x, , z] = frame(shaft.id).position;
      expect(obstructions([x - 1, 0, z - 1], [x + 1, y + 1, z + 1])).toEqual([]);
      const bottom = axisHit(runs, x, z, 1, 1, y + 0.2);
      expect(bottom?.height).toBeCloseTo(0, 5);
      expect(parts.get(bottom?.part ?? "")?.type).toBe("buildings:FloorSlab");
    }
    for (const step of arrivals) {
      expect(
        obstructions([step.x - 0.3, step.y1, step.z0], [step.x + 0.3, step.y1 + 2.1, step.z1]),
      ).toEqual([]);
      const hit = axisHit(runs, step.x, step.z, 1, 1, y + 0.2);
      if (!level) {
        expect(hit?.height).toBeCloseTo(step.y1, 5);
        expect(hit?.part).toBe(step.part);
      } else {
        // The solid stair persists in the recipe, but an omitted flight
        // cannot generate an optical hit or be replaced with a solid floor.
        expect(hit?.height).toBeCloseTo(0, 5);
      }
    }
  }
}, 30000);
