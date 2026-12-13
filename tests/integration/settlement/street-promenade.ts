import { expect } from "vitest";
import { sitePartAtFace, type Cell, type SiteGeometry } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierSide,
  frontierPacketBytes,
  densePageBytes,
  supportsDryApproaches,
  supportsFrontierArms,
  verifyFrontierStock,
  type SiteFrontier,
  type BlockStreets,
} from "@scenurgy/settlement-pack/frontier";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { corners } from "./street-lanes";
const pageOf = ([x, z]: Cell): Cell => [Math.floor(x / frontierSide), Math.floor(z / frontierSide)];
const projected = (mesh: SiteGeometry) =>
  mesh.batches.flatMap((b) =>
    b.parts
      .filter((p) => p.part.startsWith("street.promenade."))
      .map((p) => [p.part, corners(b, p)]),
  );

/** @param field - Cold authoritative ordinary signed world.
 * @param route - Validated topological receipt. @param axis - Expected longitudinal dimension.
 * Measure physical width normal to the actual indexed line, not across
 * a page-aligned tile. Test both *sides* of every section separately,
 * including both longitudinal and transverse page seams. No imports of
 * the writer, clipping math or reservation algorithm for the expected cuts. */
export async function inspectPromenade(field: SiteFrontier, route: BlockStreets, axis: 0 | 1) {
  const pitch = field.plan.cellSize,
    cross = axis === 0 ? 1 : 0;
  const ends = route.promenade;
  if (!ends) throw Error("Missing surveyed alignment");
  const [a, b] = ends[0][axis] < ends[1][axis] ? ends : ([ends[1], ends[0]] as const);
  const first = a[axis],
    last = b[axis],
    slope = (b[cross] - a[cross]) / (last - first - 4);
  const centre = (u: number) => a[cross] + 0.5 + (u - first - 2.5) * slope;
  const chart = (u: number, v: number): Cell => (axis === 0 ? [u, v] : [v, u]);
  const pages = new Map<string, Cell>();
  for (let i = first; i <= last; i++)
    for (let j = Math.min(a[cross], b[cross]); j <= Math.max(a[cross], b[cross]); j++) {
      if (!field.sample(...chart(i, j)).road) continue;
      const page = pageOf(chart(i, j));
      pages.set(page.join(), page);
    }
  const profiles = new Map<string, number[]>();
  const transverse = new Map<string, Set<number>>();
  const covered = new Map<string, number>();
  let torn = false,
    tornFlare = false;
  const flares = new Map<string, number>();
  for (const page of [...pages.values()].reverse()) {
    const mesh = buildFrontierBlock(field, page).geometry,
      far = buildFrontierBlock(field, page, "far").geometry;
    if (!mesh || !far) throw Error("Missing physical street");
    expect(frontierPacketBytes(mesh)).toBeLessThan(densePageBytes);
    expect(verifyFrontierStock(field, page, mesh)).toBe(true);
    expect(supportsFrontierArms(field, page, mesh)).toBe(true);
    expect(projected(far)).toEqual(projected(mesh));
    const observed = await readSiteSurfaces(
      mesh,
      {
        placed: field.growth?.plots(page).map((p) => p.item) ?? [],
        cellSize: pitch,
        size: frontierSide,
      },
      new AbortController().signal,
    );
    const ground = observed?.contacts.find((c) => c.owner === null);
    if (!ground) throw Error("Uncooked promenade");
    expect(supportsDryApproaches(field, mesh, ground, page)).toBe(true);
    const coord = (p: readonly [number, number, number], d: 0 | 1) =>
      page[d] * frontierSide + frontierSide / 2 + p[d === 0 ? 0 : 2] / pitch;
    for (const batch of mesh.batches)
      for (const run of batch.parts) {
        if (!run.part.startsWith("street.promenade.")) continue;
        expect(run.owner).toBeNull();
        expect(batch.material).toBe("stone");
        expect(sitePartAtFace(batch, run.firstFace)?.part).toBe(run.part);
        const [, , x, z, material] = run.part.split(".");
        const station: Cell = [Number(x), Number(z)];
        const i = station[axis],
          j = station[cross];
        const points = corners(batch, run);
        // Each clipped band is contained, upward and contributes once.
        // Historical stations were fully paved. Explicit walks clip the
        // exterior to a prescribed width except for the two entry wings.
        const key = station.join();
        for (let k = 0; k < points.length; k += 3) {
          const p = points[k],
            q = points[k + 1],
            r = points[k + 2];
          if (!p || !q || !r) throw Error("Incomplete promenade face");
          const twice = (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]);
          expect(twice).toBeGreaterThan(0);
          covered.set(key, (covered.get(key) ?? 0) + twice / 2);
        }
        if (material === "flare") flares.set(key, (flares.get(key) ?? 0) + 1);
        for (const p of points) {
          const u = coord(p, axis),
            v = coord(p, cross);
          if (
            Math.abs(u - i - 0.5) > 0.500001 ||
            Math.abs(v - j - 0.5) > 0.500001 ||
            Math.abs(p[1] - field.sample(...station).y - 0.045) > 1e-5
          )
            throw Error("Street surface left its footing");
          if (
            material !== "lane" &&
            material !== "kerb" &&
            material !== "walk" &&
            material !== "flare"
          )
            continue;
          const cut = Math.round(u);
          if (Math.abs(u - cut) < 1e-6 && cut >= first + 3 && cut <= last - 2) {
            const id = [i, cut, material === "flare" ? "walk" : material].join(),
              values = profiles.get(id) ?? [];
            values.push(((v - centre(cut)) * pitch) / Math.hypot(1, slope));
            profiles.set(id, values);
          }
          if (
            material === "lane" &&
            Math.abs(v / frontierSide - Math.round(v / frontierSide)) < 1e-7
          ) {
            const rim = [Math.round(v), Math.round(u * 10000)].join(),
              sides = transverse.get(rim) ?? new Set<number>();
            sides.add(page[cross]);
            transverse.set(rim, sides);
          }
          if (
            (!torn &&
              material === "lane" &&
              cut % frontierSide === 0 &&
              Math.abs(u - cut) < 1e-6) ||
            (!tornFlare && material === "flare")
          ) {
            const positions = ground.positions.slice();
            for (let k = 0; k < positions.length; k += 3)
              if (positions[k] === p[0] && positions[k + 1] === p[1] && positions[k + 2] === p[2])
                positions[k + 1] = p[1] + 0.04;
            expect(supportsDryApproaches(field, mesh, { ...ground, positions }, page)).toBe(false);
            const edited = batch.positions.slice();
            for (let k = 0; k < edited.length; k += 3)
              if (edited[k] === p[0] && edited[k + 1] === p[1] && edited[k + 2] === p[2])
                edited[k + 1] = p[1] + 0.04;
            const batches = mesh.batches.map((b) =>
              b === batch ? { ...batch, positions: edited } : b,
            );
            expect(supportsDryApproaches(field, { ...mesh, batches }, ground, page)).toBe(false);
            if (material === "flare") tornFlare = true;
            else torn = true;
          }
        }
      }
  }
  expect(torn).toBe(true);
  expect(transverse.size).toBeGreaterThan(0);
  for (const sides of transverse.values()) expect(sides.size).toBe(2);
  if (route.walkWidth === undefined) {
    for (const area of covered.values()) expect(area).toBeCloseTo(pitch * pitch, 3);
  } else {
    expect(tornFlare).toBe(true);
    expect(new Set(flares.keys())).toEqual(
      new Set(
        field.plan.districts?.filter((p) => p.port === route.port).map((p) => p.front.join()),
      ),
    );
    for (const n of flares.values()) expect(n).toBe(2);
    for (const area of covered.values()) expect(area).toBeLessThanOrEqual(pitch * pitch + 1e-4);
    expect([...covered.values()].some((a) => a < (pitch * pitch) / 2)).toBe(true);
  }
  const half = pitch * 0.247;
  for (let cut = first + 3; cut <= last - 2; cut++)
    for (const i of [cut - 1, cut]) {
      const lane = profiles.get([i, cut, "lane"].join()) ?? [],
        kerb = profiles.get([i, cut, "kerb"].join()) ?? [];
      // A page may contribute an extra clipping vertex between the edges.
      expect(Math.min(...lane)).toBeCloseTo(-half, 4);
      expect(Math.max(...lane)).toBeCloseTo(half, 4);
      expect(lane.some((v) => Math.abs(v) < 1e-5)).toBe(true);
      expect(Math.min(...kerb)).toBeCloseTo(-half - 0.12, 4);
      expect(Math.max(...kerb)).toBeCloseTo(half + 0.12, 4);
      if (route.walkWidth !== undefined) {
        const walk = profiles.get([i, cut, "walk"].join()) ?? [];
        // Every clear section reaches the same metric offset, even at
        // the start/end of an entry flare on a signed page boundary.
        expect(Math.min(...walk)).toBeCloseTo(-half - 0.12 - route.walkWidth, 4);
        expect(Math.max(...walk)).toBeCloseTo(half + 0.12 + route.walkWidth, 4);
      }
    }
  return { slope, pages: pages.size, paved: [...covered.values()].reduce((s, n) => s + n, 0) };
}
