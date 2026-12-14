import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Scene } from "@babylonjs/core/scene";
import { expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { defaults } from "@scenurgy/characters-pack";
import gallery from "@scenurgy/characters-pack/gallery";
import { studioStock } from "@scenurgy/characters-pack/studio-authoring";
import { RigPlayer } from "../../../apps/client/gallery/rendering/rig";

/** @param mesh - One material draw. @param id - Triangle owner.
 * @returns Directed boundary edges in actual delivered vertex IDs, not
 * rounded positions: independent normals or skin weights must fail. */
function boundary(mesh: GalleryMesh, id: string) {
  const range = mesh.surfaces?.find((r) => r.part === id);
  if (!range) throw Error("Missing " + id);
  const { indices } = mesh;
  const result = new Map<string, readonly [number, number]>();
  for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i++) {
    const a = Number(indices[i]),
      b = Number(indices[i % 3 === 2 ? i - 2 : i + 1]);
    if (!result.delete([b, a].join(":"))) result.set([a, b].join(":"), [a, b]);
  }
  return result;
}

/** @param stock - The source asset or rendered neck patch, metres.
 * @param y - Transverse measurement height in metres.
 * @returns Physical half width and rear extent in millimetres, independent of indexing. */
function section(stock: { positions: ArrayLike<number>; indices: ArrayLike<number> }, y: number) {
  const { positions: p, indices } = stock;
  let back = Infinity,
    width = 0;
  for (let i = 0; i < indices.length; i++) {
    const a = 3 * Number(indices[i]),
      b = 3 * Number(indices[i % 3 === 2 ? i - 2 : i + 1]);
    const l = Number(p[a + 1]),
      h = Number(p[b + 1]);
    if (l > y === h > y) continue;
    const t = (y - l) / (h - l);
    width = Math.max(width, Math.abs((1 - t) * Number(p[a]) + t * Number(p[b])));
    back = Math.min(back, (1 - t) * Number(p[a + 2]) + t * Number(p[b + 2]));
  }
  return { back: back * 1000, width: width * 1000 };
}

it.each([0, 0.5, 1])(
  "welds the animated jaw and nape to one skin at every LOD, blend %s",
  async (femininity) => {
    const card = gallery[0];
    if (!card) throw Error("Missing human");
    const k = (1.76 * 0.134) / 230,
      chin = 1.76 - 230 * k;
    const left = studioStock("male", 0),
      right = studioStock("female", 0);
    for (const lod of ["near", "mid", "far"] as const) {
      const model = await card.build({
        ...defaults,
        top: "suit",
        femininity,
        asymmetry: 0,
        complexion: 1 - femininity,
        skinColor: femininity === 0 ? 0x71382a : 0xdbac8d,
        lod,
      });
      const source = model.meshes.find((m) => m.surfaces?.some((r) => r.part === "head"));
      const neck = source?.surfaces?.find((r) => r.part === "neck");
      if (!source || !neck || !model.rig) throw Error("Missing common human draw");
      const head = boundary(source, "head");
      // Exclude only the collar. Every other boundary must be a single
      // closed cycle with a counter-oriented edge on the face.
      const edges = [...boundary(source, "neck").values()].filter(
        ([a, b]) =>
          Math.max(Number(source.positions[3 * a + 1]), Number(source.positions[3 * b + 1])) >
          chin - 0.01,
      );
      expect(edges.length).toBeGreaterThan(30);
      const next = new Map(edges);
      expect(next.size).toBe(edges.length);
      let current = edges[0]?.[0] ?? -1;
      while (next.has(current)) {
        const step = next.get(current) ?? -1;
        expect(head.has([step, current].join(":"))).toBe(true);
        next.delete(current);
        current = step;
      }
      expect(current).toBe(edges[0]?.[0]);
      expect(next.size).toBe(0);
      // One physical draw implies shared normals, pigment, bone indices
      // and expression offsets. Check both sides of its posterior seam
      // as well: cheek tint must fade before it reaches the back.
      const { normals, colors, positions } = source;
      if (!normals) throw Error("Missing smooth skin normals");
      const rearEdges = edges.filter(
        ([a, b]) => Math.max(Number(positions[a * 3 + 2]), Number(positions[b * 3 + 2])) < -0.03,
      );
      expect(rearEdges.length).toBeGreaterThan(4);
      for (const [a, b] of rearEdges) {
        const dot = [0, 1, 2].reduce(
          (sum, i) => sum + Number(normals[a * 3 + i]) * Number(normals[b * 3 + i]),
          0,
        );
        expect(dot).toBeGreaterThan(0.82);
        for (const i of [0, 1, 2]) expect(colors?.[a * 4 + i] ?? 1).toBeCloseTo(1, 5);
      }
      // Compare against the unprojected Studio sculpts, not the compiled table.
      // Chin → lip → nose in the source chart, shifted onto the upright rig.
      const shape = {
        positions: source.positions,
        indices: source.indices.subarray(neck.firstIndex, neck.firstIndex + neck.indexCount),
      };
      for (const [y, male, female] of [
        [14, 1.539, 1.539],
        [45, 1.569, 1.571],
        [76, 1.608, 1.612],
      ] as const) {
        const reference =
          (((section(left, male).back - 57) * (1 - femininity) +
            (section(right, female).back - 62) * femininity) *
            230) /
          239;
        expect(Math.abs(section(shape, chin + y * k).back / (1000 * k) - reference)).toBeLessThan(
          1.6,
        );
      }

      if (lod === "near") {
        // A buried tube or a linear loft can pass the rear check yet show
        // triangular shelves in front. Bound width gain below the jaw
        // and disallow contraction as the collar opens into the head.
        const widths = [-30, -25, -19, -13, -6, -1, 2, 5, 9, 14].map(
          (h) => section(shape, chin + h / 1000).width,
        );
        const base = Number(widths[0]);
        expect(base).toBeCloseTo(51.96 - 7 * femininity, 0);
        expect(Number(widths[6]) - base).toBeLessThan(3.5);
        for (let i = 1; i < widths.length; i++) {
          expect(Number(widths[i]) - Number(widths[i - 1])).toBeGreaterThan(-0.45);
        }
        // Include the diagonal inside each quad, not just ring edges.
        // A hard normal break below the chin can survive a width check.
        let flank = 1;
        for (const [i, a] of shape.indices.entries()) {
          const b = Number(shape.indices[i % 3 === 2 ? i - 2 : i + 1]);
          if (Math.max(Number(positions[a * 3 + 1]), Number(positions[b * 3 + 1])) > chin + 0.018)
            continue;
          const dot = [0, 1, 2].reduce(
            (sum, c) => sum + Number(normals[3 * a + c]) * Number(normals[3 * b + c]),
            0,
          );
          flank = Math.min(flank, dot);
        }
        expect(flank).toBeGreaterThan(0.76);
      }

      // Exercise native inverse binds and expression offsets as in the
      // viewer, with an additional opposing 40-degree head turn for stress.
      const engine = new NullEngine();
      try {
        const scene = new Scene(engine);
        scene.useRightHandedSystem = true;
        const mesh = new Mesh("neck", scene),
          data = new VertexData();
        data.positions = source.positions;
        data.indices = source.indices;
        data.normals = source.normals ?? null;
        data.applyToMesh(mesh, true);
        const attention = { joint: "head", yaw: 0.7, pitch: 0.2 };
        const player = new RigPlayer(
          scene,
          { ...model.rig, attention },
          [{ mesh, source }],
          () => undefined,
        );
        const length = (p: ArrayLike<number>, a: number, b: number) =>
          Math.hypot(...[0, 1, 2].map((i) => Number(p[3 * a + i]) - Number(p[3 * b + i])));
        for (const yaw of [-1, 1]) {
          player.set({
            clip: "walk",
            phase: yaw < 0 ? 0.25 : 0.75,
            playing: false,
            weights: { jawOpen: 0.6 },
            look: { joint: "head", yaw, pitch: 0.35 },
          });
          mesh.skeleton?.prepare(true);
          const posed = mesh.getPositionData(true);
          if (!posed) throw Error("Missing posed positions");
          const travel = edges.map(([a]) =>
            Math.hypot(
              ...[0, 1, 2].map(
                (i) => Number(posed[3 * a + i]) - Number(source.positions[3 * a + i]),
              ),
            ),
          );
          expect(Math.max(...travel)).toBeGreaterThan(0.02);
          const lengths = edges.map(
            ([a, b]) => length(posed, a, b) / length(source.positions, a, b),
          );
          expect(Math.min(...lengths)).toBeGreaterThan(0.65);
          expect(Math.max(...lengths)).toBeLessThan(1.42);
        }
        player.dispose();
      } finally {
        engine.dispose();
      }
    }
  },
  20000,
);
