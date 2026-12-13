import { readFile } from "node:fs/promises";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { expect } from "vitest";
import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  densePageBytes,
  frontierDisplayKeyBytes,
  frontierHalo,
  frontierPacketBytes,
  frontierSide,
  visitPad,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import { corners } from "./street-lanes";
import { frontierReply } from "../../../apps/client/compute/site/packet";
import { prepareFrontierSolids } from "../../../apps/client/rendering/site/frontier-contact";

const address = (x: number, z: number): Cell => [
  Math.floor(x / frontierSide),
  Math.floor(z / frontierSide),
];

/** Independently enumerate all impacted signed pages, including an empty
 * neighbour reading a changed shoulder only through its construction halo.
 * @param field - Restored Standard generation, not the original producer.
 * @param slabs - Projection of actual indexed ground plates, excluding roofs.
 * @param common - Independently derived shared lateral samples, absent by default.
 * @returns Physical land occupation, independent native bearings and peak
 * live bytes measured from the repacked page and its cooked contacts. */
export async function inspectPairs(
  field: SiteFrontier,
  slabs: (mesh: SiteGeometry, id: string) => { ground: number },
  common: ReadonlySet<string> = new Set(),
) {
  const second = new Set<string>();
  const pages = new Map<string, Cell>();
  // Bring independent page origins into a common metre frame. Solid plates
  // and motor strips are measured from actual indexed vertices. Axis-aligned
  // envelopes give a conservative lower bound even for a rotated plate.
  const frames = (cell: Cell, points: readonly (readonly [number, number, number])[]) => {
    const xs = points.map((p) => p[0] + cell[0] * frontierSide * field.plan.cellSize);
    const zs = points.map((p) => p[2] + cell[1] * frontierSide * field.plan.cellSize);
    return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  };
  const lanes = new Map<string, ReturnType<typeof frames>[]>(),
    bases = new Map<string, ReturnType<typeof frames>[]>();
  const reserved = new Set<string>(),
    spans = new Set<string>();
  let foundations = 0,
    plates = 0,
    peak = 0,
    shared = 0,
    mixed = 0,
    owners = 0,
    motorFronts = 0;
  const graph = field.plan.blockStreets?.[0];
  if (!graph) throw Error("Missing cold street graph");
  for (const { item, front, port } of field.plan.districts ?? []) {
    const home = address(...item.at).join(":");
    spans.add([item.width, item.depth].join(":"));
    expect(field.sample(...front)).toMatchObject({ road: true, water: false, port, y: item.y });
    expect(
      visitPad(item, (x, z, foundation) => {
        const station = [x, z].join(":");
        const t = field.sample(x, z);
        if (
          t.water ||
          t.bridge ||
          t.excluded ||
          t.y !== item.y ||
          (common.has(station) && foundation)
        )
          return false;
        if (reserved.has(station)) {
          if (!common.has(station) || second.has(station)) return false;
          second.add(station);
        }
        reserved.add(station);
        if (foundation) {
          if (t.road || address(x, z).join(":") !== home) return false;
          foundations++;
        }
        for (const a of [-frontierHalo, frontierHalo])
          for (const b of [-frontierHalo, frontierHalo]) {
            const cell = address(x + a, z + b);
            pages.set(cell.join(":"), cell);
          }
        return true;
      }),
    ).toBe(true);
  }
  expect(second).toEqual(common);
  const bytes = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
  const native = await HavokPhysics({ wasmBinary: new Uint8Array(bytes).buffer });
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, native));
  try {
    for (const cell of [...pages.values()].reverse()) {
      const plots = field.growth?.plots(cell) ?? [];
      const packet = structuredClone(buildFrontierBlock(field, cell));
      const { geometry } = frontierReply(packet, field, cell, densePageBytes);
      if (!geometry) {
        expect(plots).toHaveLength(0);
        continue;
      }
      for (const batch of geometry.batches)
        for (const part of batch.parts) {
          const lane = /^street\.collector\.(-?\d+)\.(-?\d+)\.lane\./.exec(part.part);
          if (lane) {
            const key = [lane[1], lane[2]].join(":");
            const strips = lanes.get(key) ?? [];
            strips.push(frames(cell, corners(batch, part)));
            lanes.set(key, strips);
          } else if (
            part.owner !== null &&
            (part.part === "base.stone" || part.part.includes(".f0.slab."))
          ) {
            const bearing = bases.get(part.owner) ?? [];
            bearing.push(frames(cell, corners(batch, part)));
            bases.set(part.owner, bearing);
          }
        }
      expect(plots.length).toBeLessThanOrEqual(2);
      if (plots.length === 2) {
        if (!shared) {
          expect(() => field.growth?.at(cell)).toThrow();
          expect(() =>
            frontierReply(
              { cell, geometry: { ...geometry, owners: geometry.owners.slice(0, 1) } },
              field,
              cell,
            ),
          ).toThrow();
          expect(() =>
            frontierReply(
              { cell, geometry: { ...geometry, owners: [...geometry.owners].reverse() } },
              field,
              cell,
            ),
          ).toThrow();
        }
        shared++;
        if (plots[0]?.item.form !== plots[1]?.item.form) mixed++;
      }
      for (const { item } of plots) {
        const area = slabs(geometry, item.id).ground;
        expect(area).toBeGreaterThan(75);
        expect(area).toBeLessThan(item.depth * item.width * field.plan.cellSize ** 2);
        plates += area;
      }
      const lease = await prepareFrontierSolids(
        scene,
        field,
        geometry,
        new AbortController().signal,
        cell,
      );
      try {
        expect(lease.armsCovered).toBe(true);
        expect(lease.witnesses.map((w) => w.id)).toEqual(
          plots.map(({ item }) => "district:" + item.id),
        );
        owners += lease.witnesses.length;
        peak = Math.max(
          peak,
          frontierPacketBytes(geometry) + frontierDisplayKeyBytes(geometry) + lease.bytes,
        );
      } finally {
        lease.dispose();
      }
    }
  } finally {
    scene.dispose();
    engine.dispose();
  }
  // Only a match against actual lane strips on the front's own signed
  // page counts as a motor approach. A parallel road label is not enough.
  let setback = Infinity;
  for (const { item, front } of field.plan.districts ?? []) {
    const strips = lanes.get(front.join(":"));
    if (!strips?.length) continue;
    motorFronts++;
    const plates = bases.get(item.id);
    if (!plates?.length) throw Error("Missing native footing");
    for (const a of plates)
      for (const b of strips) {
        const dx = Math.max(0, a.x0 - b.x1, b.x0 - a.x1),
          dz = Math.max(0, a.z0 - b.z1, b.z0 - a.z1);
        setback = Math.min(setback, Math.hypot(dx, dz));
      }
  }
  if (graph.collectorLane)
    expect(setback).toBeGreaterThan(
      field.plan.cellSize / 2 - Math.min(graph.collectorLane, graph.transverseLane ?? Infinity),
    );
  expect(peak).toBeLessThanOrEqual(densePageBytes);
  return {
    owners,
    shared,
    mixed,
    motorFronts,
    setback,
    foundations,
    collar: reserved.size,
    plates,
    spans: [...spans].sort(),
    peak,
    pages: pages.size,
  };
}
