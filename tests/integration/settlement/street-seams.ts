import { readFile } from "node:fs/promises";
import { join } from "node:path";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import {
  frontierContacts,
  prepareFrontierSolids,
  type FrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";

import { expect } from "vitest";
import {
  buildSiteGeometry,
  stockExtents,
  type Cell,
  type SiteGeometry,
} from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  verifyFrontierStock,
  densePageBytes,
  frontierPacketBytes,
  frontierDisplayKeyBytes,
  frontierSide,
  type SiteFrontier,
  type StreetPlot,
} from "@scenurgy/settlement-pack/frontier";
import { frontierReply } from "../../../apps/client/compute/site/packet";
import { inspectMetricFront } from "./street-fronts";
import { corners } from "./street-lanes";

const signal = new AbortController().signal;
type Point = readonly [number, number, number];

/** Independent raster census. Count reservation cells on their actual signed
 * pages, not the directory we mean to challenge. Ignore the grading ring. */
export function occupiedPages(item: StreetPlot["item"]) {
  const addresses = new Map<string, Cell>();
  const width = item.turn % 2 ? item.depth : item.width,
    depth = item.turn % 2 ? item.width : item.depth;
  const hx = (width - 1) / 2,
    hz = (depth - 1) / 2;
  for (let dx = -hx; dx <= hx; dx++)
    for (let dz = -hz; dz <= hz; dz++) {
      const p: Cell = [
        Math.floor((item.at[0] + dx) / frontierSide),
        Math.floor((item.at[1] + dz) / frontierSide),
      ];
      addresses.set(p.join(":"), p);
    }
  return [...addresses.values()];
}

const area = (p: Point, q: Point, r: Point) => {
  const [x, y, z] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
  const [u, v, w] = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
  return Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u) / 2;
};

/** Rebuild the admitted stock at the origin. No street rotation, trimming,
 * normal translation or secondary page lookup. All of those must preserve
 * the original area per slot, not just the aggregate footprint. */
/** Independent build of the exact uncut exterior. @param field - Cold projection.
 * @param lot - Original or counterfactual frontage. @param visit - Optional raw
 * point witness for every face, excluding only the regenerated entrance walk. */
export function nativeAreas(field: SiteFrontier, lot: StreetPlot, visit?: (point: Point) => void) {
  const { item } = lot,
    { cellSize, seed } = field.plan,
    stock = field.growth?.stock;
  const recipe = stock?.form(item.form);
  if (!stock || !recipe) throw Error("Lost authorized stock");
  const draw = (key: string) => {
    let state = seed;
    for (let i = 0; i < key.length; i++) state = Math.imul(state ^ key.charCodeAt(i), 16777619);
    return state >>> 0;
  };
  const variant = draw([recipe.provider, "exterior", draw(item.id) % 10].join(":"));
  const output = new Map<string, number>();
  expect(
    stockExtents(
      item,
      cellSize,
      seed,
      undefined,
      stock,
      (part, points, detail, material, approach) => {
        if (approach || detail !== "far") return;
        const [a, b, c] = points;
        if (!a || !b || !c || points.length !== 3)
          throw Error("Expected independent exact triangles");
        if (visit) for (const p of points) visit(p);
        const key = [material, part].join(":");
        output.set(key, (output.get(key) ?? 0) + area(a, b, c));
      },
      true,
      variant,
    ),
  ).toBeDefined();
  return output;
}

/** Recover same-owner inter-page edges from actual indexed triangles, not
 * pre-clipping points. Compare materials, slot IDs and every corner normal
 * and tint. Scan the native base separately from the landing and upper floors.
 * @param sectionFloorM2 - Fixture evidence threshold, not a runtime allowance.
 * Original sight lines require two square metres on each half. A smaller
 * parcel may have a narrow corner; still require a full square metre and
 * all of the common native area, joint, slot, colour and doorway checks. */
export async function inspectSplit(
  field: SiteFrontier,
  lot: StreetPlot,
  slabs: (mesh: SiteGeometry, id: string) => { ground: number },
  sectionFloorM2: 1 | 2 = 2,
) {
  const { item, front } = lot,
    pitch = field.plan.cellSize;
  // Infer the cutting plane independently from the actual occupied cells,
  // not from a receipt flag or the axis of its door.
  const cells = occupiedPages(item);
  expect(cells).toHaveLength(2);
  const axis = cells[0]?.[0] !== cells[1]?.[0] ? 0 : 1,
    side = axis ? 0 : 1;
  const lateral = front[axis] === item.at[axis];
  const depth = axis === 1 ? 2 : 0,
    width = depth === 0 ? 2 : 0;
  const home = cells.find((c) => c[axis] === Math.floor(item.at[axis] / frontierSide));
  const peer = cells.find((c) => c !== home);
  if (!home || !peer) throw Error("Missing cut");
  expect(peer[side]).toBe(home[side]);
  expect((lateral ? home : peer)[axis]).toBe(Math.floor(front[axis] / frontierSide));
  expect(home[side]).toBe(Math.floor(front[side] / frontierSide));
  expect(Math.abs(peer[axis] - home[axis])).toBe(1);
  const owner = (c: Cell) => field.growth?.plots(c).find((s) => s.item.id === item.id);
  expect(owner(home)).toBeDefined();
  expect(owner(home)).toBe(owner(peer));
  expect(Object.isFrozen(owner(peer))).toBe(true);
  const reference = nativeAreas(field, lot);
  const step = peer[axis] - home[axis];
  const wing = (step * pitch * frontierSide) / 2;
  const sections: number[] = [];
  let span = 0,
    centre = 0,
    total = 0;
  const index = (cell: Cell, detail: "near" | "far") => {
    const raw = buildFrontierBlock(field, cell, detail);
    const mesh =
      detail === "near"
        ? frontierReply(structuredClone(raw), field, cell, densePageBytes).geometry
        : raw.geometry;
    if (!mesh) throw Error("Missing native split");
    expect(verifyFrontierStock(field, cell, mesh)).toBe(true);
    const value = slabs(mesh, item.id).ground;
    expect(value).toBeGreaterThan(sectionFloorM2);
    const opening = lateral ? cell === home : cell === peer,
      cut = cell === peer ? -wing : wing;
    const edges: string[] = [];
    let approach = 0,
      cornersSeen = 0;
    const areas = new Map<string, number>();
    let fault: SiteGeometry | undefined;
    let crossedDoor: SiteGeometry | undefined;
    for (const batch of mesh.batches)
      for (const part of batch.parts) {
        if (part.owner !== item.id) continue;
        const at = corners(batch, part),
          label = [batch.material, part.part].join(":");
        if (part.part === "frontage.walk") approach += part.faceCount;
        if (part.part.includes(".door.leaf.") || part.part.includes(".entry.")) {
          expect(opening).toBe(true);
          if (lateral && !crossedDoor) {
            // Keep every owner and slot unchanged; move one real threshold
            // corner to the far side. A coherent-looking header cannot cure it.
            const positions = batch.positions.slice();
            positions[3 * Number(batch.indices[3 * part.firstFace]) + depth] = cut + 0.01 * step;
            crossedDoor = {
              ...mesh,
              batches: mesh.batches.map((b) => (b === batch ? { ...b, positions } : b)),
            };
          }
        }
        const onCut = (p: Point) => p[depth] === cut;
        if (at.some((p) => (p[depth] - cut) * step * (cell === peer ? -1 : 1) > 0))
          throw Error("Wrong half-space");
        const signature = (i: number, p: Point) => {
          const k = Number(batch.indices[part.firstFace * 3 + i]);
          return [
            p[width],
            p[1],
            ...batch.normals.slice(3 * k, 3 * k + 3),
            ...batch.colors.slice(4 * k, 4 * k + 4),
          ].join(",");
        };
        for (let i = 0; i < at.length; i += 3) {
          const a = at[i],
            b = at[i + 1],
            c = at[i + 2];
          if (!a || !b || !c) throw Error("Truncated native triangle");
          if (part.part !== "frontage.walk")
            areas.set(label, (areas.get(label) ?? 0) + area(a, b, c));
          cornersSeen += 3;
          const plane = [a, b, c].map((p, j) => ({ p, j })).filter((v) => onCut(v.p));
          const [u, v] = plane;
          if (!u || !v) continue;
          expect(plane).toHaveLength(2);
          edges.push(
            [label, ...[signature(i + u.j, u.p), signature(i + v.j, v.p)].sort()].join("|"),
          );
          if (
            detail === "near" &&
            (part.part === "base.stone" || part.part.includes(".f0.slab."))
          ) {
            const d = Math.abs(u.p[width] - v.p[width]);
            if (d > span) {
              span = d;
              centre = (u.p[width] + v.p[width]) / 2;
            }
            if (!fault) {
              const positions = batch.positions.slice(),
                k = Number(batch.indices[part.firstFace * 3 + i + u.j]) * 3 + depth;
              positions[k] = cut + 0.008;
              fault = {
                ...mesh,
                batches: mesh.batches.map((b) => (b === batch ? { ...b, positions } : b)),
              };
            }
          }
        }
      }
    if (lateral && opening) {
      if (!crossedDoor) throw Error("Missing measured threshold");
      expect(verifyFrontierStock(field, cell, crossedDoor)).toBe(false);
      if (detail === "near")
        expect(() =>
          frontierReply({ cell, geometry: crossedDoor }, field, cell, densePageBytes),
        ).toThrow();
    }
    expect(approach).toBe(opening ? 4 : 0);
    expect(edges.length).toBeGreaterThan(6);
    if (detail === "near") {
      expect(fault).toBeDefined();
      expect(() => frontierReply({ cell, geometry: fault }, field, cell, densePageBytes)).toThrow();
      sections.push(value);
      total += value;
      for (const [k, v] of areas) {
        if (!reference.has(k)) throw Error("Unknown rendered native section");
        reference.set(k, Number(reference.get(k)) - v);
      }
    }
    return { edges: edges.sort(), areas, value, cornersSeen };
  };
  // Order and residency have no bearing on either fragment.
  const b = index(peer, "near"),
    a = index(home, "near");
  expect(a.edges).toEqual(b.edges);
  expect(index(home, "far")).toEqual(a);
  expect(index(peer, "far")).toEqual(b);
  const drift = [...reference.values()].reduce((sum, n) => sum + Math.abs(n), 0);
  expect(drift).toBeLessThan(0.02);
  expect(span).toBeGreaterThan(1);
  expect(total).toBeGreaterThan(75);
  expect(total).toBeLessThan(item.width * item.depth * pitch ** 2);
  await inspectMetricFront(field, lot, front);
  return {
    home,
    peer,
    id: item.id,
    axis,
    wing,
    centre,
    span,
    sections,
    total,
    drift,
    edges: a.edges.length,
  };
}

/** Hold a complete real 5x5 signed contact neighbourhood. Each native
 * fragment must pass its own bearing gate, but the published count and
 * physical hit owner are singular after both halves are installed. */
export async function inspectSplitContacts(
  field: SiteFrontier,
  cut: Awaited<ReturnType<typeof inspectSplit>>,
) {
  return verifyWindow(field, cut.home, cut);
}

/** Compare an archived 1.1.0 block to the same request on the split
 * edition, without granting any seams. Run the real native admission
 * on the old installation and compare every transferred byte to its peer. */
export async function inspectPriorLane(
  archived: SiteFrontier,
  current: SiteFrontier,
  centre: Cell,
) {
  return verifyWindow(archived, centre, undefined, current);
}
async function verifyWindow(
  field: SiteFrontier,
  centre: Cell,
  cut?: Awaited<ReturnType<typeof inspectSplit>>,
  control?: SiteFrontier,
) {
  if (!field.growth) throw Error("Missing physical stock");
  const bytes = await readFile(
    join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
  );
  const native = await HavokPhysics({ wasmBinary: new Uint8Array(bytes).buffer });
  const engine = new NullEngine(),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, native));
  const base = await prepareFrontierSolids(
    scene,
    field,
    buildSiteGeometry(field.plan, "near", 0, field.plan.size, undefined, field.growth.stock),
    signal,
  );
  const contacts = frontierContacts(scene, field, base, () => true);
  const leases: FrontierSolids[] = [];
  let peak = 0;
  try {
    const [x, z] = centre;
    const ids = new Set<string>();
    for (let i = 2; i >= -2; i--)
      for (let j = 2; j >= -2; j--) {
        const cell: Cell = [x + i, z + j];
        const { geometry } = frontierReply(
          structuredClone(buildFrontierBlock(field, cell)),
          field,
          cell,
          densePageBytes,
        );
        if (control) {
          const mirror = buildFrontierBlock(control, cell).geometry;
          if (!geometry || !mirror) throw Error("Incomplete historical window");
          expect(mirror.owners).toEqual(geometry.owners);
          expect(mirror.batches.length).toBe(geometry.batches.length);
          for (const [k, b] of geometry.batches.entries()) {
            const other = mirror.batches[k];
            if (!other) throw Error("Missing historical material");
            expect(other.parts).toEqual(b.parts);
            expect(other.material).toBe(b.material);
            for (const name of ["indices", "positions", "normals", "colors"] as const) {
              const left = b[name],
                right = other[name];
              expect(left.constructor).toBe(right.constructor);
              expect(
                Buffer.from(left.buffer, left.byteOffset, left.byteLength).equals(
                  Buffer.from(right.buffer, right.byteOffset, right.byteLength),
                ),
              ).toBe(true);
            }
          }
        }
        const blocks = await prepareFrontierSolids(scene, field, geometry, signal, cell);
        leases.push(blocks);
        const owners = field.growth.plots(cell);
        expect(owners.length).toBeLessThanOrEqual(2);
        expect(blocks.witnesses.map((p) => p.id)).toEqual(
          owners.map((p) => "district:" + p.item.id),
        );
        for (const p of owners) ids.add(p.item.id);
        peak = Math.max(
          peak,
          frontierPacketBytes(geometry) + frontierDisplayKeyBytes(geometry) + blocks.bytes,
        );
      }
    expect(peak).toBeLessThanOrEqual(densePageBytes);
    expect(contacts.admit(centre, leases), contacts.rejection).toBe(true);
    const current = contacts.ready;
    if (!current) throw Error("Missing resident evidence");
    expect(current.districtOwners.map((o) => o.id)).toEqual([...ids].sort());
    expect(current.premises).toBe(ids.size);
    if (!cut) {
      expect(current.premises).toBeGreaterThan(0);
      expect(current.districtOwners.some((o) => o.measured)).toBe(true);
      return peak;
    }
    expect(current.districtOwners).toContainEqual({ id: cut.id, measured: true });
    const ray = createSolidRayQuery(
      scene,
      () => current.ground.current(),
      1,
      siteWalker.endpointError,
    );
    const plot = field.plan.districts?.find((q) => q.item.id === cut.id);
    if (!plot) throw Error("Missing durable owner");
    const y = plot.item.y;
    const overhead = createSolidRayQuery(
      scene,
      () => current.ground.current(),
      60,
      siteWalker.endpointError,
    );
    for (const d of [-0.07, -0.015, 0, 0.015, 0.07]) {
      const x = (cut.axis === 0 ? cut.wing + d : cut.centre) + current.shift[0];
      const z = (cut.axis === 1 ? cut.wing + d : cut.centre) + current.shift[1];
      const hit = ray({
        ...current.ground.current(),
        from: [x, y + 0.42, z],
        to: [x, y - 0.17, z],
      });
      // Soil and the plate can be exactly flush with one another.
      // Test the actual joint height there. Only the independently
      // elevated physical hits may count as owner-specific evidence.
      if (hit.kind !== "Hit") throw Error("Broken grade across foundation");
      expect(Math.abs(hit.position[1] - y)).toBeLessThan(0.004);
      expect(hit.normal[1]).toBeGreaterThan(0.9);
      const upper = overhead({
        ...current.ground.current(),
        from: [x, y + 60, z],
        to: [x, y + 0.15, z],
      });
      expect(upper).toMatchObject({ kind: "Hit", owner: "district:" + cut.id });
    }
    // Neither a missing peer packet nor a second copy of the home
    // packet may discharge the other half's coverage on a fresh admission.
    const absent = leases.filter((p) => p.cell?.join(":") !== cut.peer.join(":"));
    expect(contacts.admit(cut.home, absent)).toBe(false);
    const duplicate = absent.find((p) => p.cell?.join(":") === cut.home.join(":"));
    if (!duplicate) throw Error("Missing centre");
    expect(contacts.admit(cut.home, [...absent, duplicate])).toBe(false);
    expect(contacts.ready?.premises).toBe(ids.size);
    return peak;
  } finally {
    contacts.dispose();
    for (const b of leases) b.dispose();
    base.dispose();
    scene.dispose();
    engine.dispose();
  }
}
