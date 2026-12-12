import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Ray } from "@babylonjs/core/Culling/ray";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { describe, expect, it } from "vitest";
import {
  buildSiteGeometry,
  sitePartAtFace,
  solveSite,
  type SiteRequest,
  type SiteBatch,
  type Cell,
  type SitePlan,
} from "@scenurgy/settlement-pack";
import { buildFrontierBlock, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { inspectResident } from "../../../apps/client/rendering/site/resident-sight";
import { geometryBytes } from "../../../apps/client/compute/site/packet";
import { rasterBudget } from "../../../apps/client/rendering/site/raster-budget";
import {
  providerBatch,
  providerRun,
  rasterEdges,
} from "../../../apps/client/rendering/site/raster-edges";

/** @param seed - World field. @param cellSize - Survey station spacing.
 * @returns One independently verified source, not a hand-built mesh. */
function subject(seed: number, cellSize: number) {
  const style = { period: 0.5, richness: 0.45, hue: 55 };
  const request: SiteRequest = {
    seed,
    cellSize,
    style,
    size: 15,
    links: [],
    samples: [],
    vegetation: 0.15,
    relief: 1.3,
    rivers: 1,
    lakes: 0,
    items: [
      {
        id: "stand",
        form: "lamp",
        width: 1,
        depth: 1,
        floors: 1,
        support: "land",
        entrance: false,
        style,
      },
    ],
  };
  const result = solveSite(request);
  if (result.kind !== "Witness") throw Error("No retained geometry");
  const field = planSiteFrontier(request, result.plan);
  if (field.kind !== "Planned") throw Error(field.detail);
  const source = buildSiteGeometry(result.plan, "far").batches.find((b) => b.material === "earth");
  if (!source) throw Error("No terrain");
  return { source, field, plan: result.plan };
}

/** @param source - Untouched provider bytes. @param plan - Authoritative survey.
 * @param cell - Optional signed page. @returns Presentation stream.
 *
 * Recover every subdivision from signed projected areas, independently of
 * the producer's edge detection. A child must stay on this very triangle,
 * cover it exactly once with matching winding and interpolate height, tint
 * and normal from its own corners. A neighbour is never a donor of shading. */
function audit(source: SiteBatch, plan: SitePlan, cell?: Cell) {
  const before = structuredClone(source);
  const view = rasterEdges(source, plan, cell);
  expect(rasterEdges(view, plan, cell)).toBe(view);
  const admitted = rasterBudget(plan, cell).project(source);
  for (const key of ["positions", "indices", "normals", "colors"] as const) {
    expect(admitted[key].length).toBe(view[key].length);
    expect(admitted[key].every((v, k) => Object.is(v, view[key][k]))).toBe(true);
  }
  expect(admitted.parts).toEqual(view.parts);
  const added = (view.indices.length - source.indices.length) / 3;
  expect(added).toBeGreaterThan(0);
  expect(added).toBeLessThanOrEqual(512);
  expect(view.positions.length - source.positions.length).toBe(3 * added);
  expect(view.parts).toHaveLength(source.parts.length);
  const fields = [view.positions, view.normals, view.colors];
  for (const key of ["positions", "normals", "colors", "indices"] as const)
    expect(source[key].every((x, k) => x === before[key][k])).toBe(true);
  expect(source.parts).toEqual(before.parts);
  const x = (i: number) => Number(view.positions[3 * i]);
  const z = (i: number) => Number(view.positions[3 * i + 2]);
  const area = (a: number, b: number, c: number) =>
    (x(b) - x(a)) * (z(c) - z(a)) - (z(b) - z(a)) * (x(c) - x(a));
  let cursor = 0,
    worst = 0;
  for (const [k, part] of view.parts.entries()) {
    const src = providerRun(part);
    if (src !== source.parts[k] || part.firstFace * 3 !== cursor)
      throw Error("Changed original part");
    for (let i = src.firstFace * 3; i < 3 * (src.firstFace + src.faceCount); i += 3) {
      const a = Number(source.indices[i]),
        b = Number(source.indices[i + 1]),
        c = Number(source.indices[i + 2]);
      if (
        a === view.indices[cursor] &&
        b === view.indices[cursor + 1] &&
        c === view.indices[cursor + 2]
      ) {
        cursor += 3;
        continue;
      }
      if (src.owner !== null || !["bank", "ground"].includes(src.part))
        throw Error("Foreign face changed");
      const total = area(a, b, c);
      let coverage = 0;
      do {
        const p = Number(view.indices[cursor++]),
          q = Number(view.indices[cursor++]),
          r = Number(view.indices[cursor++]);
        const share = area(p, q, r) / total;
        if (!(share > 0)) throw Error("Missing, flipped or degenerate child");
        coverage += share;
        for (const v of [p, q, r]) {
          const u = area(v, b, c) / total,
            w = area(a, v, c) / total,
            t = 1 - u - w;
          worst = Math.max(worst, Math.abs(Math.min(u, w, t)));
          for (const values of fields) {
            const width = values === view.colors ? 4 : 3;
            for (let j = 0; j < width; j++) {
              const value = (index: number) => Number(values[index * width + j]);
              worst = Math.max(
                worst,
                Math.abs(value(v) - u * value(a) - w * value(b) - t * value(c)),
              );
            }
          }
        }
      } while (coverage < 0.99999);
      worst = Math.max(worst, Math.abs(1 - coverage));
    }
    if (cursor !== (part.firstFace + part.faceCount) * 3)
      throw Error("Moved an inspection boundary");
  }
  expect(cursor).toBe(view.indices.length);
  expect(worst).toBeLessThan(0.00001);
  return view;
}

describe("station-aligned dry raster cuts", () => {
  it.each([
    [127, 2],
    [617, 3.25],
    [421, 1.5],
    [230, 4.3],
  ] as const)(
    "preserves actual indexed planes, pigments and signed ownership for %i / %f",
    (seed, pitch) => {
      const { source, field, plan } = subject(seed, pitch);
      const view = audit(source, plan);
      const shared: string[][] = [];
      for (const cell of [
        [-2, 1],
        [-2, 0],
        [-2, 4],
        [-2, 3],
        [-1, -1],
        [37, -42],
        [-3900011, 3900097],
      ] as const) {
        const batch = buildFrontierBlock(field, cell, "far").geometry?.batches.find(
          (b) => b.material === "earth",
        );
        if (!batch) throw Error("Missing signed ground");
        const display = audit(batch, plan, cell);
        // Compare opposite contours without welding the two pages or
        // allowing either projection to inspect the other owner's fields.
        if (cell[0] === -2) {
          const edge = new Set<string>();
          const z = (cell[1] === 0 || cell[1] === 3 ? 4.5 : -3.5) * pitch;
          for (const p of display.parts)
            if (p.owner === null && (p.part === "ground" || p.part === "bank"))
              for (let i = p.firstFace * 3; i < 3 * (p.firstFace + p.faceCount); i++) {
                const j = 3 * Number(display.indices[i]),
                  v = display.positions;
                if (Math.abs(Number(v[j + 2]) - z) < 0.00001)
                  edge.add([Number(v[j]).toFixed(4), Number(v[j + 1]).toFixed(4)].join(":"));
              }
          shared.push([...edge].sort());
        }
      }
      expect(shared).toHaveLength(4);
      // A river can run along an entire boundary. Do not invent a dry point there.
      expect(shared.flat().length).toBeGreaterThan(16);
      expect(shared[2]).toEqual(shared[3]);
      expect(shared[0]).toEqual(shared[1]);
      const engine = new NullEngine(),
        scene = new Scene(engine);
      try {
        scene.useRightHandedSystem = true;
        const bind = (b: SiteBatch) => {
          const mesh = new Mesh("terrain", scene);
          mesh.material = new PBRMaterial("terrain", scene);
          const data = new VertexData();
          data.positions = b.positions;
          data.indices = b.indices;
          data.applyToMesh(mesh);
          mesh.computeWorldMatrix(true);
          return (ray: Ray) => {
            const hit = ray.intersectsMesh(mesh);
            return {
              point: hit.pickedPoint,
              run: hit.hit ? sitePartAtFace(b, hit.faceId) : undefined,
            };
          };
        };
        const actual = bind(view),
          original = bind(source);
        let hits = 0;
        for (let x = -7; x <= 7; x++)
          for (let z = -7; z <= 7; z++) {
            const ray = new Ray(
              new Vector3((x + 0.177) * pitch, 100, (z - 0.123) * pitch),
              Vector3.Down(),
            );
            const a = actual(ray),
              b = original(ray);
            if (!a.run && !b.run) continue;
            if (
              !a.run ||
              !b.run ||
              providerRun(a.run) !== b.run ||
              !a.point ||
              !b.point ||
              Vector3.Distance(a.point, b.point) > 0.00001
            )
              throw Error("Changed inspection");
            hits++;
          }
        expect(hits).toBeGreaterThan(120);
      } finally {
        scene.dispose();
        engine.dispose();
      }
    },
  );
  it("charges full optional copies and returns the original surface to resident sight", () => {
    const { source, plan } = subject(127, 2);
    const room = rasterBudget(plan);
    const draw = room.project(source);
    expect(providerBatch(draw)).toBe(source);
    expect(room.added).toBe((draw.indices.length - source.indices.length) / 3);
    expect(rasterEdges(source, plan, undefined, room.added - 1)).toBe(source);
    const wide = { ...source, indices: Uint32Array.from(source.indices) };
    const exact = rasterBudget(plan, undefined, room.bytes);
    const narrow = exact.project(wide);
    expect(narrow.indices).toBeInstanceOf(Uint16Array);
    expect(narrow.indices.every((v, k) => v === draw.indices[k])).toBe(true);
    expect(exact.bytes).toBe(room.bytes);
    expect(providerBatch(structuredClone(draw))).not.toBe(source);
    expect(room.batches).toEqual([draw]);
    expect(room.bytes).toBeGreaterThan(geometryBytes([draw]));
    expect(room.bytes).toBeLessThanOrEqual(512 * 1024);

    for (const remaining of [NaN, -5, 0, room.bytes - 1, room.bytes]) {
      const cut = rasterBudget(plan, undefined, remaining);
      const projected = cut.project(source);
      expect(projected !== source).toBe(remaining === room.bytes);
      expect(cut.project(source)).toBe(source);
      expect(cut.bytes).toBe(remaining === room.bytes ? remaining : 0);
    }

    const engine = new NullEngine(),
      scene = new Scene(engine);
    try {
      const mesh = new Mesh("survey", scene);
      const data = new VertexData();
      data.positions = draw.positions;
      data.indices = draw.indices;
      data.applyToMesh(mesh);
      mesh.computeWorldMatrix(true);
      const resident = new Map([[mesh, draw]]),
        reference = new Map([[mesh, source]]);
      let hits = 0;
      for (let i = -14; i <= 14; i++) {
        const eye = [i + 0.13, 24, -3.7] as const;
        const part = inspectResident(resident, eye, [0, -1, 0], 48);
        expect(part).toBe(inspectResident(reference, eye, [0, -1, 0], 48));
        if (part) {
          expect(source.parts.includes(part)).toBe(true);
          hits++;
        }
      }
      expect(hits).toBeGreaterThan(10);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
  it("keeps oversized pages, stock owners and wet finishes intact", () => {
    const { source, plan } = subject(127, 2);
    const foreign = { ...source, parts: source.parts.map((p) => ({ ...p, owner: "stock" })) };
    const wet = { ...source, material: "water" as const };
    const heavy = { ...source, indices: new Uint16Array(4097 * 3) };
    const overflow: SiteBatch = {
      material: "earth",
      positions: Float32Array.of(-15, 0, -14, -15, 0, -12, -14, 0, -12),
      colors: new Float32Array(12),
      normals: new Float32Array(9),
      parts: [{ owner: null, part: "ground", firstFace: 0, faceCount: 200 }],
      indices: Uint16Array.from({ length: 600 }, (_, i) => i % 3),
    };
    for (const draw of [foreign, wet, heavy, overflow]) expect(rasterEdges(draw, plan)).toBe(draw);
  });
});
