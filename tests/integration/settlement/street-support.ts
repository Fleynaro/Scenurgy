import { expect } from "vitest";
import {
  siteRangeBehavior,
  sitePedestrian,
  type Cell,
  type SitePoint,
} from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierSide,
  verifyFrontierStock,
  type SiteFrontier,
  type StreetPlot,
} from "@scenurgy/settlement-pack/frontier";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { nativeAreas, occupiedPages } from "./street-seams";
import { corners } from "./street-lanes";

/** Independently project all native vertices into the station frame rather
 * than reuse the solver's directional support. @param field - Cold context.
 * @param lot - Address selecting this exact installed exterior variant. */
export function nativeDepth(field: SiteFrontier, lot: StreetPlot) {
  const { item, frontNormal: normal, front } = lot;
  if (!normal) throw Error("Lost oblique orientation");
  const theta =
    Math.atan2(normal[0], normal[1]) - Math.atan2(front[0] - item.at[0], front[1] - item.at[1]);
  const sin = Math.sin(theta),
    cos = Math.cos(theta);
  let xMax = 0,
    zMax = 0,
    rear = Infinity,
    nose = -Infinity;
  nativeAreas(field, lot, ([x, , z]) => {
    xMax = Math.max(xMax, Math.abs(x));
    zMax = Math.max(zMax, Math.abs(z));
    const forward = z * cos - x * sin;
    rear = Math.min(rear, forward);
    nose = Math.max(nose, forward);
  });
  return { box: zMax * Math.abs(cos) + xMax * Math.abs(sin), rear, nose };
}

// Independent Lipschitz certificate. The exact distance to a closed edge
// can change no faster than the distance travelled. Subtract the maximum
// unobserved travel from every measured minimum on the two centre lines.
function lowerBound(walk: readonly SitePoint[]) {
  const [a, b, c, , , d, e, f, g, , , h] = walk;
  if (!a || !b || !c || !d || !e || !f || !g || !h) throw Error("Lost indexed walk");
  expect(e).toEqual(b);
  expect(h).toEqual(c);
  const mid = (p: SitePoint, q: SitePoint): Cell => [(p[0] + q[0]) / 2, (p[2] + q[2]) / 2];
  const sides = [
    [a, b],
    [d, c],
    [e, f],
    [h, g],
  ] as const;
  const run = (u: Cell, v: Cell) => {
    const n = 1024,
      dx = (v[0] - u[0]) / n,
      dz = (v[1] - u[1]) / n;
    let clearance = Infinity;
    for (const [l, r] of sides) {
      const x = r[0] - l[0],
        z = r[2] - l[2],
        span = Math.hypot(x, z);
      for (let i = 0; i < n; i++) {
        const px = u[0] + (i + 0.5) * dx - l[0],
          pz = u[1] + (i + 0.5) * dz - l[2];
        const along = (px * x + pz * z) / span,
          off = Math.abs(px * z - pz * x) / span;
        const distance = Math.hypot(off, Math.max(0, -along, along - span));
        clearance = Math.min(clearance, distance);
      }
    }
    return clearance - Math.hypot(dx, dz) / 2;
  };
  return Math.min(run(mid(a, d), mid(b, c)), run(mid(e, h), mid(f, g)));
}

/** @param field - Signed near and far reads of one archived plan.
 * @param lot - One apartment whose old fictitious corner would overrun.
 * Check every indexed body triangle on both sides of a possible page cut.
 * Separately inspect all contact indices, which may omit optical glass. */
export async function inspectSupport(field: SiteFrontier, lot: StreetPlot) {
  const pitch = field.plan.cellSize,
    { item, front } = lot;
  const depth = (item.depth * pitch) / 2,
    width = (item.width * pitch) / 2;
  const dx = Math.sign(front[0] - item.at[0]),
    dz = Math.sign(front[1] - item.at[1]);
  const shift = (lot.advanceMm ?? 0) / 1000;
  const raw = nativeDepth(field, lot);
  expect(raw.box).toBeGreaterThan(depth);
  expect(raw.rear).toBeGreaterThan(-depth);
  expect(raw.nose + shift).toBeLessThan(depth);
  const solids = new Map<string, string>();
  for (const detail of ["near", "far"] as const) {
    let rear = Infinity,
      nose = -Infinity,
      aprons = 0,
      over = -Infinity;
    for (const page of occupiedPages(item)) {
      const mesh = buildFrontierBlock(field, page, detail).geometry;
      if (!mesh) throw Error("Missing occupied page");
      expect(verifyFrontierStock(field, page, mesh)).toBe(true);
      const origin = (i: 0 | 1) =>
        (page[i] * frontierSide + (frontierSide - 1) / 2 - item.at[i]) * pitch;
      const ox = origin(0),
        oz = origin(1);
      const inside = (x: number, z: number) => {
        const u = (x + ox) * dz - (z + oz) * dx,
          v = (x + ox) * dx + (z + oz) * dz;
        over = Math.max(over, Math.abs(u) - width, Math.abs(v) - depth);
        return v;
      };
      const nominated: string[] = [];
      for (const batch of mesh.batches)
        for (const part of batch.parts) {
          if (part.owner !== item.id) continue;
          const polygon = corners(batch, part);
          if (siteRangeBehavior(batch, part).solid)
            for (let i = 0; i < polygon.length; i += 3)
              nominated.push(polygon.slice(i, i + 3).join(":"));
          if (part.part === "frontage.walk") {
            aprons++;
            expect(polygon).toHaveLength(12);
            expect(lowerBound(polygon)).toBeGreaterThanOrEqual(
              sitePedestrian.radius + sitePedestrian.skinMetres + sitePedestrian.lateralMarginM,
            );
            continue;
          }
          for (const [x, , z] of polygon) {
            const v = inside(x, z);
            rear = Math.min(rear, v);
            nose = Math.max(nose, v);
          }
        }
      const cooked = await readSiteSurfaces(
        mesh,
        {
          placed: field.growth?.plots(page).map((p) => p.item) ?? [],
          size: frontierSide,
          cellSize: pitch,
        },
        new AbortController().signal,
      );
      // The viewer intentionally cooks only near pages. Do not relabel
      // a far DTO. Check all its nominated oriented triangles against the
      // actual near owner's independently indexed physical input instead.
      const key = page.join(":");
      if (detail === "far") {
        expect(cooked).toBeUndefined();
        expect(nominated.sort().join("|") === solids.get(key)).toBe(true);
        continue;
      }
      const body = cooked?.contacts.find((c) => c.owner === item.id);
      if (!body?.indices.length) throw Error("Missing physical fragment");
      const triangles: string[] = [];
      for (let i = 0; i < body.indices.length; i += 3) {
        const tri: string[] = [];
        for (let j = 0; j < 3; j++) {
          const v = 3 * Number(body.indices[i + j]);
          const x = Number(body.positions[v]),
            y = Number(body.positions[v + 1]),
            z = Number(body.positions[v + 2]);
          inside(x, z);
          tri.push([x, y, z].join(","));
        }
        triangles.push(tri.join(":"));
      }
      solids.set(key, triangles.sort().join("|"));
      expect(nominated.sort().join("|") === solids.get(key)).toBe(true);
    }
    expect(aprons).toBe(1);
    expect(over).toBeLessThanOrEqual(0.00001);
    expect(rear).toBeCloseTo(raw.rear + shift, 4);
    expect(nose).toBeCloseTo(raw.nose + shift, 4);
  }
}
