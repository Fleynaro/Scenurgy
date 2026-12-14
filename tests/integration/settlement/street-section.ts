import { expect } from "vitest";
import type { Cell, SiteGeometry, SitePlacement } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierSide,
  supportsDryApproaches,
  verifyFrontierStock,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";

const pageOf = ([x, z]: Cell): Cell => [Math.floor(x / frontierSide), Math.floor(z / frontierSide)];
type Batch = SiteGeometry["batches"][number];
type Point = readonly [number, number, number];
function vertices(batch: Batch, run: Batch["parts"][number]): Point[] {
  const out: Point[] = [];
  for (let i = 3 * run.firstFace; i < 3 * (run.firstFace + run.faceCount); i++) {
    const v = 3 * Number(batch.indices[i]);
    out.push([
      Number(batch.positions[v]),
      Number(batch.positions[v + 1]),
      Number(batch.positions[v + 2]),
    ]);
  }
  return out;
}
function span(xs: number[]) {
  return Math.max(...xs) - Math.min(...xs);
}

/** Check the dimensioned, actual projected street, then break one stream at a
 * time. The visual attribution cannot certify its own corresponding collider.
 * @param field - Reopened ordinary Standard world. @param item - Native building.
 * @param front - The signed access station, possibly owned by a different page. */
export async function inspectStreetSection(field: SiteFrontier, item: SitePlacement, front: Cell) {
  const page = pageOf(front),
    plot = pageOf(item.at),
    pitch = field.plan.cellSize;
  const road = buildFrontierBlock(field, page).geometry,
    owner = buildFrontierBlock(field, plot).geometry;
  if (!road || !owner) throw Error("Missing street or building");
  const cooked = await readSiteSurfaces(
    road,
    {
      placed: field.growth?.plots(page).map((p) => p.item) ?? [],
      size: frontierSide,
      cellSize: pitch,
    },
    new AbortController().signal,
  );
  const solid = cooked?.contacts.find((c) => c.owner === null);
  if (!solid) throw Error("Missing street cook");
  expect(supportsDryApproaches(field, road, solid, page)).toBe(true);
  let edge: string | undefined;
  let corner: Point | undefined;
  for (const [family, width] of [
    ["kerb", 0.12],
    ["walk", 1.2968],
  ] as const) {
    const name = "street." + family + ".";
    const part = road.batches.flatMap((b) =>
      b.parts
        .filter((p) => p.part.startsWith(name) && p.part.includes(".side"))
        .map((p) => ({ b, p })),
    )[0];
    if (!part) throw Error("Missing street rim: " + family);
    const { b, p } = part;
    expect(b.material).toBe("stone");
    expect(p.owner).toBeNull();
    expect(p.faceCount).toBe(2);
    const points = vertices(b, p),
      a = span(points.map(([x]) => x)),
      c = span(points.map(([, , z]) => z));
    expect(Math.min(a, c)).toBeCloseTo(width, 4);
    expect(Math.max(a, c)).toBeCloseTo(2.7664, 4);
    expect(span(points.map(([, y]) => y))).toBe(0);
    if (family === "kerb") {
      edge = p.part;
      corner = points[0];
    }
  }
  if (!edge || !corner) throw Error("No measured kerb edge");
  const relabelled = {
    ...road,
    batches: road.batches.map((b) => ({
      ...b,
      parts: b.parts.map((p) => (p.part === edge ? { ...p, part: "street.foreign" } : p)),
    })),
  };
  expect(supportsDryApproaches(field, relabelled, solid, page)).toBe(false);
  const positions = solid.positions.slice();
  for (let i = 0; i < positions.length; i += 3) {
    if (
      positions[i] === corner[0] &&
      positions[i + 1] === corner[1] &&
      positions[i + 2] === corner[2]
    )
      positions[i + 1] = corner[1] + 0.1;
  }
  expect(supportsDryApproaches(field, road, { ...solid, positions }, page)).toBe(false);

  // Different signed origins matter just as much as different façade turns.
  // Measure in the building frame using only its turn and survey pitch, not
  // the construction routine's internal offsets or a nominal setback.
  const dx = Math.sign(front[0] - item.at[0]),
    dz = Math.sign(front[1] - item.at[1]);
  function axes([x, y, z]: Point, at: Cell): Point {
    const east = x + (at[0] * frontierSide + frontierSide / 2 - item.at[0] - 0.5) * pitch;
    const south = z + (at[1] * frontierSide + frontierSide / 2 - item.at[1] - 0.5) * pitch;
    return [east * dz - south * dx, y - item.y, east * dx + south * dz];
  }
  const doors: Point[] = [],
    walks: Point[] = [],
    terminals: Point[] = [];
  for (const batch of owner.batches)
    for (const run of batch.parts) {
      if (run.owner !== item.id) continue;
      if (run.part === "frontage.walk") {
        expect(batch.material).toBe("stone");
        walks.push(...vertices(batch, run).map((p) => axes(p, plot)));
      } else if (
        run.part.includes(".f0.") &&
        (/\.entry\.(left|right)\.(glass|panel|wood)$/.test(run.part) ||
          run.part.includes(".door.leaf."))
      )
        doors.push(...vertices(batch, run).map((p) => axes(p, plot)));
    }
  for (const batch of road.batches)
    for (const run of batch.parts) {
      if (run.owner === null && run.part === "path")
        terminals.push(...vertices(batch, run).map((p) => axes(p, page)));
    }
  expect(walks).toHaveLength(6);
  expect(doors.length).toBeGreaterThan(0);
  const along = (points: Point[]) => Math.min(...points.map(([, , v]) => v));
  expect(along(walks)).toBeCloseTo(along(doors), 4);
  for (const pts of [walks, terminals])
    for (const u of [-1.3832, 1.3832]) {
      expect(
        pts.some(
          ([x, y, z]) =>
            Math.abs(x - u) < 1e-4 &&
            Math.abs(y - 0.045) < 1e-4 &&
            Math.abs(z - (item.depth * pitch) / 2) < 1e-4,
        ),
      ).toBe(true);
    }
  const torn = {
    ...owner,
    batches: owner.batches.map((b) => {
      const apron = b.parts.find((p) => p.owner === item.id && p.part === "frontage.walk");
      if (!apron) return b;
      const positions = b.positions.slice(),
        i = 3 * Number(b.indices[3 * apron.firstFace]);
      positions[i] = Number(positions[i]) + 0.2;
      return { ...b, positions };
    }),
  };
  expect(verifyFrontierStock(field, plot, torn)).toBe(false);
}
