import {
  createResolver, LIMITS, macroFeatures, openVectorGeneration, owner, pageBounds,
  type Context, type Page, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { surfaceFor, caveReservations } from "@scenurgy/generation-pack/terrain";
import { frontages, publicWay, relative, streets } from "@scenurgy/generation-pack/urban";
import { describe, expect, it } from "vitest";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
/* eslint-disable no-restricted-imports -- Probe private native garden placement invariants without exporting production internals. */
import { estateGardenStock } from "../../../asset-packs/generation/urban/estate-garden";
import { pavementRise } from "../../../asset-packs/generation/urban/forecourt";
import { offset } from "../../../asset-packs/generation/urban/metric";
import { conflict } from "../../../asset-packs/generation/urban/wayside";
import { expand, touches } from "../../../asset-packs/generation/core/spatial";
/* eslint-enable no-restricted-imports */

type Surface = Parameters<typeof frontages>[2];

const area = [
  { x: -64.5585787, z: -86.6494822 }, { x: 20.6905248, z: -72.8343126 },
  { x: 19.1115, z: 15.5245 }, { x: -77.9859415, z: -1.9654170 },
] as const;
const context = {
  era: "modern", region: "russia", density: 0.71, cost: 0.42,
  urbanDetail: 0.85, warmth: 0.46,
} as const satisfies Context;
const map: VectorMap = { mode: "exterior", version: 1, seed: 176, context, features: [] };
const pages = [{ x: -1, z: -1 }, { x: 0, z: -1 }, { x: -1, z: 0 }, { x: 0, z: 0 }] as const;
const resolve = createResolver([], { domain: "exterior" });

const inner = (p: XZ) => area.every((a, i) => {
  const b = area[(i + 1) % area.length];
  return !!b && (b.x - a.x) * (p.z - a.z) > (b.z - a.z) * (p.x - a.x);
});

function terrain(page: Page) {
  const bounds = pageBounds(page);
  const known = { ...map, features: macroFeatures(map, bounds, []) };
  const surface = surfaceFor(known);
  return { map: known, bounds, surface, reservations: caveReservations(known, surface) };
}

function survey(page: Page) {
  const { surface, ...drawing } = terrain(page);
  const input = {
    ...drawing, page, lod: 1 as const, resolve, contextAt: () => context,
    surveyAt: (p: XZ) => terrain(owner(p)),
  };
  const plan = streets(input, surface);
  const layout = publicWay(plan, input, surface).layout;
  return { plan, input: layout, surface, lots: frontages(plan, layout, surface) };
}

describe("connected gardens on signed Russian estate frontages", () => {
  it("keeps a single plot on a physical sidewalk, with the same anchors across its seam", () => {
    const first = survey(pages[0]);
    const gardens = first.lots.filter((p) => p.estateGarden && inner(p.at));
    expect(gardens.length).toBeGreaterThan(0);
    expect(new Set(gardens.map((p) => p.corridor)).size).toBe(gardens.length);
    const nearby = pages.slice(1).flatMap((page) => survey(page).lots.filter((p) => p.estateGarden && inner(p.at)));
    for (const p of gardens) {
      const slot = estateGardenStock(p, map.seed, pavementRise);
      const path = slot.find((s) => s.id.endsWith(":footpath"));
      const landing = slot.find((s) => s.id.endsWith(":seat-landing"));
      const road = [...first.plan.estateFeeders].find((piece) => piece.id === p.corridor);
      const link = road?.route.links[0];
      if (!path || !landing || !road || !link) throw Error("Garden without certified native approach");
      expect(path.width).toBeGreaterThanOrEqual(2.1);
      // Both ends of the real mouth lie on the trimmed road's outside
      // sidewalk line, not in the carriageway or beyond the junction.
      for (const end of [-1, 1]) {
        const lip = relative(road.at, road.yaw, offset(path.at, p.yaw, end * path.width / 2, path.depth / 2));
        expect(Math.abs(lip.x)).toBeCloseTo(link.width / 2, 8);
        const [a, b] = road.route.nodes;
        if (!a || !b) throw Error("Missing end station");
        expect(lip.z).toBeGreaterThan(Math.min(a.z, b.z) + 5.35);
        expect(lip.z).toBeLessThan(Math.max(a.z, b.z) - 5.35);
      }
      const furniture = slot.filter((s) => s.options[0]?.classId !== "public-paving");
      const tree = furniture.filter((s) => s.options[0]?.classId === "tree");
      expect(tree.map((s) => s.options[0]?.params?.height).sort()).toEqual([10.5, 12.2]);
      expect(Math.abs(relative(path.at, p.yaw, landing.at).x))
        .toBeCloseTo((path.width + landing.width) / 2, 8);
      for (const s of furniture)
        expect(Math.abs(relative(path.at, p.yaw, s.at).x)).toBeGreaterThanOrEqual((path.width + s.width) / 2);
      for (const other of first.lots)
        if (other.id !== p.id && touches(expand(p.bounds, 0.2), other.bounds))
          expect(conflict(p, other)).toBe(false);
    }
    expect(nearby.length).toBeGreaterThan(0);
    for (const p of nearby) expect(gardens.find((g) => g.id === p.id)).toEqual(p);
  }, 20_000);

  it("honours explicit zero, a split district, grade, water and authored veto", () => {
    const { plan, input, surface } = survey(pages[0]);
    const ground: Surface = { groundAt: surface.groundAt.bind(surface),
      waterAt: surface.waterAt.bind(surface), wetDistance: surface.wetDistance.bind(surface) };
    const none = (a: typeof input, b: Surface = surface) => {
      expect(frontages(plan, a, b).filter((p) => p.estateGarden)).toEqual([]);
    };
    none({ ...input, contextAt: () => ({ ...context, urbanDetail: 0 }) });
    none({ ...input, contextAt: () => ({ ...context, region: "american" }) });
    none({ ...input, protectedLand: () => "reserved heritage fixture" });
    none(input, { ...ground, wetDistance: () => 0 });
    none(input, { ...ground, urbanReliefAt: () => 0.2 });
  }, 20_000);

  it("builds the actual walk, wood bench and layered native crowns within the page budget", async () => {
    const live = openVectorGeneration(map);
    const seen = new Set<string>();
    const planted = new Set<number>();
    const classes = new Set<string>();
    let pathCount = 0, parkBytes = 0;
    for (const page of pages.slice(0, 3)) {
      const lod = 1;
      const result = await live.page({ page, lod });
      const stamp = { page, lod, revision: 1, epoch: 1 } as const;
      expect(result.issues).toEqual([]);
      expect(packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp))).toBeLessThanOrEqual(LIMITS.pageBytes);
      for (const i of result.instances.filter((i) => i.id.includes('"estate-garden"') && inner(i.at))) {
        expect(seen.has(i.id)).toBe(false);
        expect(owner(i.at)).toEqual(page);
        seen.add(i.id);
        classes.add(i.classId);
        if (i.id.endsWith(":footpath")) {
          expect(i.meshes.length).toBeGreaterThan(0);
          expect(i.params?.rise).toBe(pavementRise);
          let top = -Infinity;
          for (const mesh of i.meshes)
            for (let at = 1; at < mesh.positions.length; at += 3)
              top = Math.max(top, mesh.positions[at] ?? -Infinity);
          // Measured indexed paving top meets the existing 150 mm road
          // sidewalk on the 5.08 m native street datum.
          expect(i.at.y + top).toBeCloseTo(5.23, 6);
          pathCount++;
        }
        if (i.classId === "tree") planted.add(Number(i.params?.height));
        if (i.classId === "bench") expect(i.params?.shell).toBe("wood");
        for (const mesh of i.meshes)
          parkBytes += mesh.positions.byteLength + mesh.indices.byteLength + (mesh.normals?.byteLength ?? 0);
      }
    }
    expect(pathCount).toBeGreaterThan(0);
    expect(classes.has("bench")).toBe(true);
    expect(planted).toEqual(new Set([10.5, 12.2]));
    expect(parkBytes).toBeLessThan(420_000);
  }, 45_000);
});
