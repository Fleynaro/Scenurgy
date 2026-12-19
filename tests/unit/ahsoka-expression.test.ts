import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { describe, it, expect } from "vitest";
import { rigBuffers, type AssetRig, type GalleryMesh, type MotionClip } from "@scenurgy/asset-sdk";
import {
  channels,
  expressions,
  speechKeys,
  facialMorphs,
} from "../../asset-packs/star-wars/characters/ahsoka-original/face";
import source from "../../asset-packs/star-wars/characters/ahsoka-original/geometry";
import { chartNormalTransport } from "../../apps/client/gallery/rendering/morph-chart-normals";
import { sampleClipFace } from "../../apps/client/gallery/rendering/rig";
describe("UV chart normal transport", () => {
  it("preserves authored smooth normals on untouched triangles, rotates them on tilted triangles", () => {
    const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 2, 0, 0, 3, 0, 0, 2, 1, 0]);
    const normals = new Float32Array([
      0, 0.6, 0.8, 0, 0.6, 0.8, 0, 0.6, 0.8, 0, 0.6, 0.8, 0, 0.6, 0.8, 0, 0.6, 0.8,
    ]);
    const m: GalleryMesh = {
      part: "cheek",
      material: "skin",
      positions,
      normals,
      indices: new Uint16Array([0, 1, 2, 3, 4, 5]),
      color: [1, 1, 1],
    };
    const fn = chartNormalTransport(m)!;
    const posed = positions.slice(),
      out = normals.slice();
    posed[7] = 0;
    posed[8] = 1;
    fn(posed, out);
    expect(out[1]).toBeCloseTo(-0.8, 5);
    expect(out[2]).toBeCloseTo(0.6, 5);
    expect(out.slice(9)).toEqual(normals.slice(9));
  });
});
describe("UV split seam hard gate", () => {
  it("keeps authored continuous face vertices coincident in normal space while a real crease remains split", () => {
    // The split UV chart repeats (1,0,0) and (0,1,0). Deform only one of
    // its two triangles. Per-chart ComputeNormals gives a visible crease;
    // shared source normals must instead transport to exactly one common normal.
    const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]);
    const normals = new Float32Array(18);
    for (let i = 2; i < 18; i += 3) normals[i] = 1;
    const posed = positions.slice(),
      out = normals.slice();
    posed[14] = 0.36;
    const mesh: GalleryMesh = {
      part: "cheek",
      material: "skin",
      positions,
      normals,
      indices: new Uint16Array([0, 1, 2, 3, 4, 5]),
      color: [1, 1, 1],
    };
    const old = new Float32Array(18);
    VertexData.ComputeNormals(posed, mesh.indices, old, { useRightHandedSystem: true });
    expect(Math.hypot(old[3]! - old[9]!, old[4]! - old[10]!, old[5]! - old[11]!)).toBeGreaterThan(
      0.3,
    );
    chartNormalTransport(mesh)!(posed, out);
    expect([...out.slice(3, 6)]).toEqual([...out.slice(9, 12)]);
    expect([...out.slice(6, 9)]).toEqual([...out.slice(15, 18)]);
    const hard = normals.slice();
    hard.set([0, 1, 0], 9);
    chartNormalTransport({ ...mesh, normals: hard })!(posed, out);
    expect(Math.hypot(out[3]! - out[9]!, out[4]! - out[10]!, out[5]! - out[11]!)).toBeGreaterThan(
      0.8,
    );
  });
});
describe("source Ahsoka expression registration", () => {
  it("has functional deltas for every advertised action and none on the head tails, clothing or body", () => {
    const s = source,
      observed = new Set<string>();
    for (const row of s.stock) {
      for (const faces of row.sections) {
        const first = Math.min(...faces),
          m = facialMorphs(s, row, first, faces, 0.26);
        if (row.id !== "head_mouth_eyes" && !(row.id === "head" && first === 0))
          expect(m).toEqual([]);
        for (const target of m) {
          observed.add(target.channel);
          expect(target.vertices.length).toBeGreaterThan(0);
          expect(target.deltas.every((x) => Number.isFinite(x) && Math.abs(x) < 0.075)).toBe(true);
          expect(target.vertices[target.vertices.length - 1]).toBeLessThan(faces.length);
        }
      }
    }
    expect([...observed].sort()).toEqual([...channels].sort());
    expect(channels).toHaveLength(51);
    expect(channels as readonly string[]).not.toContain("tongueOut");
    for (const e of expressions)
      for (const k of Object.keys(e.values)) expect(observed.has(k)).toBe(true);
  });
  it("closes real eyelid edges and lips; unilateral blink does not move the other eye", () => {
    const s = source,
      head = s.stock.find((r) => r.id === "head")!,
      ids = Array.from({ length: head.positions.length }, (_, i) => i);
    const m = facialMorphs(s, head, 0, ids, 0.26);
    const pos = (i: number, weights: Record<string, number>) => {
      const out = head.positions[i]!.map((x) => x * 0.26);
      for (const t of m) {
        const w = (weights[t.channel] ?? 0) * (t.modulator ? (weights[t.modulator] ?? 0) : 1),
          j = t.vertices.indexOf(i);
        if (j < 0 || !w) continue;
        for (let k = 0; k < 3; k++) out[k] = out[k]! + w * t.deltas[j * 3 + k]!;
      }
      return out;
    };
    const max = (i: number, a: Record<string, number>, b: Record<string, number>) =>
      Math.hypot(...pos(i, a).map((x, k) => x - pos(i, b)[k]!));
    expect(max(309, {}, { eyeBlinkLeft: 1 })).toBeGreaterThan(0.007);
    expect(max(309, {}, { eyeBlinkRight: 1 })).toBe(0);
    const lid = (w: Record<string, number>) => pos(309, w)[1]! - pos(292, w)[1]!;
    expect(lid({})).toBeGreaterThan(0.009);
    expect(Math.abs(lid({ eyeBlinkLeft: 1 }))).toBeLessThan(0.003);
    const lip = (w: Record<string, number>) => Math.abs(pos(284, w)[1]! - pos(348, w)[1]!);
    expect(lip({ jawOpen: 1 })).toBeGreaterThan(0.025);
    expect(lip({ jawOpen: 1, mouthClose: 1 })).toBeLessThan(0.003);
    expect(max(146, {}, { mouthSmileLeft: 1 })).toBeGreaterThan(0.008);
  });
});

describe("timed Ahsoka speech", () => {
  const clip: MotionClip = {
    id: "speech",
    label: "Speech",
    duration: 2.8,
    tracks: [{ joint: 0, rotations: Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1) }],
    faceKeys: speechKeys,
  };
  const rig: AssetRig = {
    joints: [{ id: "root", parent: -1, at: [0, 0, 0] }],
    clips: [clip],
    channels,
    expressions,
    focus: { at: [0, 1.5, 0], radius: 0.25 },
  };
  it("plays five distinct poses, eases between keys, composes a manual expression and returns to neutral", () => {
    const at = (phase: number) => sampleClipFace(clip, phase, {});
    expect(at(0.1).mouthClose).toBe(1);
    expect(at(0.24).jawOpen).toBeCloseTo(0.8);
    expect(at(0.4).mouthStretchLeft).toBeCloseTo(0.39);
    expect(at(0.56).mouthFunnel).toBeCloseTo(0.74);
    expect(at(0.71).mouthPucker).toBeCloseTo(0.91);
    expect(at(0.17).jawOpen).toBeCloseTo(0.4);
    expect(sampleClipFace(clip, 0.24, { jawOpen: 0.5, eyeSquintLeft: 0.4 })).toMatchObject({
      jawOpen: 0.9,
      eyeSquintLeft: 0.4,
    });
    expect(Object.values(at(1)).every((x) => x === 0)).toBe(true);
    expect(sampleClipFace(undefined, 0.5, { mouthPucker: 0.8 })).toEqual({ mouthPucker: 0.8 });
  });
  it("rejects malformed, unordered and undeclared timed channel data", () => {
    const check = (faceKeys: NonNullable<MotionClip["faceKeys"]>) =>
      rigBuffers({ ...rig, clips: [{ ...clip, faceKeys }] }, [], 4096);
    expect(() => check(speechKeys)).not.toThrow();
    for (const bad of [
      [
        { phase: 0.2, values: {} },
        { phase: 1, values: {} },
      ],
      [
        { phase: 0, values: {} },
        { phase: 0, values: {} },
        { phase: 1, values: {} },
      ],
      [
        { phase: 0, values: {} },
        { phase: 1, values: { unknown: 1 } },
      ],
      [
        { phase: 0, values: {} },
        { phase: 1, values: { jawOpen: 1.01 } },
      ],
    ] as NonNullable<MotionClip["faceKeys"]>[])
      expect(() => check(bad)).toThrow();
  });
});
