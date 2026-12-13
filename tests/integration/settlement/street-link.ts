import { supportsDryApproaches } from "@scenurgy/settlement-pack/frontier";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { expect } from "vitest";
import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierSide,
  type SiteFrontier,
  type StreetPlot,
} from "@scenurgy/settlement-pack/frontier";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { occupiedPages, verifyStreetWindow } from "./street-seams";
import { slabAreas } from "./street-continuity";
import { corners } from "./street-lanes";

// An actual plated area, not the advertised area of a room or the area
// of the reserve. Count one winding and every page of split geometry once.
/** @param field - Independently reopened geometry. @param port - One signed street.
 * @returns Native plate areas and top of the highest occupied floor (not the roof). */
export function compiledFloors(field: SiteFrontier, port: string) {
  const data = [];
  for (const { item, port: root } of field.plan.districts ?? []) {
    if (root !== port) continue;
    let base = 0,
      area = 0,
      top = -Infinity;
    const levels = new Set<number>();
    for (const page of occupiedPages(item)) {
      const mesh = buildFrontierBlock(field, page).geometry;
      if (!mesh) throw Error("Missing floor page");
      const { ground, all } = slabAreas(mesh, item.id);
      base += ground;
      area += all;
      for (const b of mesh.batches)
        for (const p of b.parts) {
          if (p.owner !== item.id) continue;
          const match = /\.f(\d+)\.slab\./.exec(p.part);
          if (p.part !== "base.stone" && !match) continue;
          levels.add(Number(match?.[1] ?? 0));
          for (const [, y] of corners(b, p)) top = Math.max(top, y - item.y);
        }
    }
    expect(base).toBeGreaterThan(0);
    expect(levels.size).toBe(item.floors);
    expect([...levels].sort((a, b) => a - b)).toEqual(
      Array.from({ length: item.floors }, (_, i) => i),
    );
    data.push({ form: item.form, levels: levels.size, top, base, area });
  }
  return {
    base: data.reduce((k, q) => k + q.base, 0),
    area: data.reduce((k, q) => k + q.area, 0),
    top: Math.max(...data.map((q) => q.top)),
    data,
  };
}

type Tri = readonly [Cell, Cell, Cell];
// A walkable grassy shortcut would also pass a pure support check. Require
// every observed capsule centre to project onto a real indexed surface of
// the street or either entrance, even at a bent mouth or a page boundary.
function within([x, z]: Cell, [a, b, c]: Tri) {
  const d = (u: Cell, v: Cell) => (x - u[0]) * (v[1] - u[1]) - (z - u[1]) * (v[0] - u[0]);
  const i = d(a, b),
    j = d(b, c),
    k = d(c, a);
  return Math.abs(i + j + k) > 1e-7 && (Math.min(i, j, k) > -0.0002 || Math.max(i, j, k) < 0.0002);
}

/** @param field - Recovered world with two named districts. @param link - Required
 * through cut, in the fixture's west/east survey.
 * @param addresses - Optional west/east measured doorway plot centers.
 * @returns Actual doorway
 * walk across the *new* ramp with no teleport, walking on pavement throughout.
 * A previous U on the retained survey is not even in this resident window. */
export async function throughDoors(
  field: SiteFrontier,
  link: readonly [Cell, Cell],
  addresses?: readonly [Cell, Cell],
) {
  const pitch = field.plan.cellSize;
  const across = link[0][0] === link[1][0] ? 1 : 0,
    along = across === 1 ? 0 : 1;
  const cell = (lateral: number, station: number): Cell =>
    across === 0 ? [lateral, station] : [station, lateral];
  const [left, right] = link[0][across] < link[1][across] ? link : [link[1], link[0]];
  // Keep the five-page window centred at signed longitudinal page −3 in both axes.
  const page: Cell = cell(Math.floor((left[across] + right[across]) / 2 / frontierSide), -3);
  const ox = frontierSide * (page[0] + 0.5),
    oz = frontierSide * (page[1] + 0.5);
  const station = ([x, z]: Cell): Cell => [(x + 0.5 - ox) * pitch, (z + 0.5 - oz) * pitch];
  const triangles = new Map<number, Tri[]>();
  const entries = new Map<string, Cell[]>();
  const bucket = (x: number, z: number) => x * 10000 + z;
  const inspect = ([x, z]: Cell, geo: SiteGeometry) => {
    const X = (x - page[0]) * pitch * frontierSide,
      Z = (z - page[1]) * pitch * frontierSide;
    for (const b of geo.batches)
      for (const p of b.parts) {
        if (
          p.owner !== null
            ? p.part !== "frontage.walk"
            : !(p.part === "path" || p.part.startsWith("street."))
        )
          continue;
        const vertices = corners(b, p).map(([u, , v]): Cell => [u + X, v + Z]);
        if (p.owner) {
          const entry = entries.get(p.owner) ?? [];
          entry.push(...vertices);
          entries.set(p.owner, entry);
        }
        for (let i = 0; i < vertices.length; i += 3) {
          const a = vertices[i],
            m = vertices[i + 1],
            n = vertices[i + 2];
          if (!a || !m || !n) throw Error("Torn approach");
          for (
            let xi = Math.floor((Math.min(a[0], m[0], n[0]) - 0.001) / pitch);
            xi <= Math.floor((Math.max(a[0], m[0], n[0]) + 0.001) / pitch);
            xi++
          )
            for (
              let zi = Math.floor((Math.min(a[1], m[1], n[1]) - 0.001) / pitch);
              zi <= Math.floor((Math.max(a[1], m[1], n[1]) + 0.001) / pitch);
              zi++
            ) {
              const key = bucket(xi, zi),
                list = triangles.get(key) ?? [];
              list.push([a, m, n]);
              triangles.set(key, list);
            }
        }
      }
  };
  const entry = (owner: StreetPlot) => {
    const corners = entries.get(owner.item.id);
    if (corners?.length !== 12) throw Error("Missing actual door landing");
    const middle = (i: number, j: number): Cell => {
      const a = corners[i],
        b = corners[j];
      if (!a || !b) throw Error("Missing walk vertex");
      return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    };
    const lip = middle(7, 8),
      turn = middle(1, 2),
      door = middle(0, 5);
    const dx = turn[0] - door[0],
      dz = turn[1] - door[1],
      k = 0.7 / Math.hypot(dx, dz);
    const front: Cell = [door[0] + dx * k, door[1] + dz * k];
    return k < 1 ? [front, turn, lip] : [front, lip];
  };
  // Each street has an independent offset in its last two-station
  // transition, inherited from the original road. Follow those real bends.
  const approach = (tip: Cell) => {
    const t = field.sample(...tip);
    const route = field.plan.blockStreets?.find((r) => r.port === t.port);
    const address = addresses?.[tip === left ? 0 : 1];
    const owner = field.plan.districts?.find(
      (r) =>
        r.port === t.port &&
        (address
          ? r.item.at[0] === address[0] && r.item.at[1] === address[1]
          : r.front[along] === -20),
    );
    if (!route?.promenade || !owner) throw Error("Missing actual street catchment");
    const [a, b] = route.promenade;
    const z = owner.front[along];
    const x =
      b[across] + ((b[across] - a[across]) * (z - b[along] + 2)) / (b[along] - a[along] - 4);
    // Always enter the measured pavement. With a selected doorway,
    // target the nearer half of the lane rather than striding beyond the
    // resident five-page window on an off-axis approach.
    const lane = address ? x + (Math.sign(address[across] - x) * 1.15) / pitch : x;
    const bends: Cell[] = [cell(lane, z), cell(b[across], b[along] - 2), b];
    // The first two rows repeat and taper the original lead offset. Read
    // the actual commissioned stations instead of mirroring another seed.
    let tracking = b[across];
    const supports = (i: number, k: number) => {
      const s = field.sample(...cell(i, k));
      return s.road && s.port === t.port && !s.water && !s.bridge && !s.excluded;
    };
    for (let j = b[along]; j > tip[along]; j--) {
      const target = [0, -1, 1, -2, 2]
        .map((offset) => tip[across] + offset)
        .find((i) => supports(i, j) && supports(i, j - 1));
      if (target === undefined) throw Error("Lost original approach");
      if (target !== tracking) {
        if (j !== b[along]) bends.push(cell(tracking, j));
        bends.push(cell(target, j));
        tracking = target;
      }
    }
    if (tracking !== tip[across]) throw Error("No public tip");
    bends.push(tip);
    return { owner, points: [...entry(owner), ...bends.map(station)] };
  };
  const trail: [number, number, number][] = [];
  let ticks = 0,
    distance = 0;
  const peak = await verifyStreetWindow(
    field,
    page,
    undefined,
    undefined,
    ({ ground, shift }) => {
      const west = approach(left),
        east = approach(right);
      const waypoints = [...west.points, ...east.points.reverse()];
      const start = waypoints.shift();
      if (!start) throw Error("Empty itinerary");
      waypoints.unshift(start);
      const placed = ground.controller.reset(ground.current(), [
        start[0] + shift[0],
        west.owner.item.y + 1.12,
        start[1] + shift[1],
      ]);
      if (placed.kind !== "Placed") throw Error(JSON.stringify(placed));
      expect(placed.pose.support).toBe("district:" + west.owner.item.id);
      for (const [x, z] of waypoints)
        for (;;) {
          const p = ground.controller.snapshot();
          if (!p || ticks > 7500) throw Error("No doorway arrival");
          const u = p.centre[0] - shift[0],
            v = p.centre[2] - shift[1];
          const cover = triangles.get(bucket(Math.floor(u / pitch), Math.floor(v / pitch)));
          if (!cover?.some((t) => within([u, v], t)))
            throw Error("Off pavement: " + JSON.stringify({ x, z, u, v, ticks }));
          const dx = x - u,
            dz = z - v,
            d = Math.hypot(dx, dz);
          if (d < 0.0001) {
            trail.push([u / pitch + ox, p.centre[1] - siteWalker.height / 2, v / pitch + oz]);
            break;
          }
          const step = Math.max(d, siteWalker.stepMetres);
          ground.advance();
          ticks++;
          const next = ground.controller.step(ground.current(), [dx / step, dz / step]);
          if (next.kind !== "Moved") throw Error(JSON.stringify({ x, z, u, v, ticks, next }));
          distance += Math.hypot(
            next.pose.centre[0] - p.centre[0],
            next.pose.centre[2] - p.centre[2],
          );
        }
      expect(ground.controller.snapshot()?.support).toBe("district:" + east.owner.item.id);
    },
    inspect,
  );
  return { ticks, distance, peak, trail };
}

// On adjacent pages read both material lips. The cross-district transfer
// need not coincide with a page boundary; verify that cut separately too.
/** @param field - Signed through connection with the new grading.
 * @param prior - Same lock with neither stroke authorized.
 * @param link - Confirmed row of this test. @returns Number of matched
 * page and land-title cuts, each observed in near and far detail. */
export async function inspectCrossSections(
  field: SiteFrontier,
  prior: SiteFrontier,
  link: readonly [Cell, Cell],
) {
  const [left, right] = link[0][0] < link[1][0] ? link : [link[1], link[0]];
  const pitch = field.plan.cellSize,
    side = frontierSide,
    z = left[1],
    half = pitch * 0.247;
  const at = (x: number) => field.sample(x, z);
  const pages = new Map<number, number[]>();
  for (let i = left[0]; i <= right[0]; i++) {
    const page = Math.floor(i / side);
    if (!pages.has(page)) pages.set(page, []);
    const t = at(i);
    expect(t.road && !t.water && !t.excluded && !t.bridge).toBe(true);
    if (i === right[0]) break;
    const next = at(i + 1),
      peer = Math.floor((i + 1) / side);
    expect(Math.abs(t.y - next.y) / (pitch - 2 * half)).toBeLessThanOrEqual(0.05);
    if (page === peer && t.port === next.port) continue;
    const cells = pages.get(page);
    if (!cells) throw Error("Unseen connector page");
    cells.push(i);
    if (page !== peer) pages.set(peer, [i]);
  }
  let cuts = 0,
    torn = false;
  for (const [u, edges] of pages) {
    const page: Cell = [u, Math.floor(z / side)];
    const centre = (u + 0.5) * side,
      cz = (z + 0.5 - (page[1] + 0.5) * side) * pitch;
    // Changes on the longitudinal leads are limited to the actual new
    // junctions. Compare every outside street triangle on these pages.
    const paved = (mesh: SiteGeometry, omitRow: boolean) => {
      const vertices = [];
      for (const b of mesh.batches)
        for (const p of b.parts) {
          if (p.owner !== null || !(p.part === "path" || p.part.startsWith("street."))) continue;
          const v = corners(b, p);
          for (let i = 0; i < v.length; i += 3) {
            const tri = v.slice(i, i + 3);
            if (omitRow && tri.every(([, , w]) => Math.abs(w - cz) <= pitch * 0.5 + 1e-5)) continue;
            vertices.push(JSON.stringify([b.material, p.part, tri]));
          }
        }
      return vertices.sort();
    };
    const near = buildFrontierBlock(field, page).geometry;
    if (!near) throw Error("Missing link");
    for (const level of ["near", "far"] as const) {
      const mesh = level === "near" ? near : buildFrontierBlock(field, page, level).geometry,
        old = buildFrontierBlock(prior, page, level).geometry;
      if (!mesh || !old) throw Error("Unobserved old/new street");
      expect(paved(mesh, true)).toEqual(paved(old, true));
      if (level === "far") expect(paved(mesh, false)).toEqual(paved(near, false));
      for (const edge of edges) {
        const x = (edge + 1 - centre) * pitch,
          surface = (at(edge).y + at(edge + 1).y) / 2 + 0.045;
        const bands = { path: new Set<number>(), walk: new Set<number>(), kerb: new Set<number>() };
        for (const b of mesh.batches)
          for (const p of b.parts) {
            const kind =
              p.part === "path"
                ? "path"
                : p.part.startsWith("street.walk.")
                  ? "walk"
                  : p.part.startsWith("street.kerb.")
                    ? "kerb"
                    : undefined;
            if (p.owner !== null || !kind) continue;
            for (const [X, Y, Z] of corners(b, p)) {
              if (Math.abs(x - X) > 1e-5 || Math.abs(Z - cz) > pitch * 0.5 + 1e-5) continue;
              expect(Y).toBeCloseTo(surface, 5);
              bands[kind].add(Z - cz);
            }
          }
        const profile = (values: number[]) => values.map((v) => Math.fround(cz + v) - cz);
        const ext = (a: number, b: number) => profile([-b, -a, a, b]);
        expect([...bands.path].sort((a, b) => a - b)).toEqual(profile([-half, 0, half]));
        expect([...bands.kerb].sort((a, b) => a - b)).toEqual(ext(half, half + 0.12));
        expect([...bands.walk].sort((a, b) => a - b)).toEqual(ext(half + 0.12, pitch * 0.5));
        if (level === "near") cuts++;
      }
    }
    if (!torn && at(u * side).road && u * side > left[0] && u * side < right[0]) {
      const native = await readSiteSurfaces(
        near,
        { placed: field.growth?.plots(page).map((q) => q.item) ?? [], size: side, cellSize: pitch },
        new AbortController().signal,
      );
      const ground = native?.contacts.find((c) => c.owner === null);
      if (!ground) throw Error("Missing graded contact");
      expect(supportsDryApproaches(field, near, ground, page)).toBe(true);
      const key = ["street", "walk", u * side, z].join(".") + ".";
      const unlabelled = {
        ...near,
        batches: near.batches.map((b) => ({
          ...b,
          parts: b.parts.map((p) => (p.part.startsWith(key) ? { ...p, part: "path" } : p)),
        })),
      };
      expect(supportsDryApproaches(field, unlabelled, ground, page)).toBe(false);
      const positions = ground.positions.slice();
      const h = (at(u * side - 1).y + at(u * side).y) / 2 + 0.045;
      // Drop only the walk at this exact inter-page grade. Matching path
      // and matching visual samples alone cannot authorize the transfer.
      for (let j = 0; j < positions.length; j += 3) {
        const delta = Math.abs(Number(positions[j + 2]) - cz);
        if (
          Math.abs(Number(positions[j]) + side * pitch * 0.5) < 1e-5 &&
          delta > half + 0.1 &&
          delta <= pitch * 0.5 + 1e-5 &&
          Math.abs(Number(positions[j + 1]) - h) < 1e-5
        )
          positions[j + 1] = h - 0.08;
      }
      expect(supportsDryApproaches(field, near, { ...ground, positions }, page)).toBe(false);
      torn = true;
    }
  }
  expect(torn).toBe(true);
  return cuts;
}
